import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { getSocket } from "../services/socket";
import { getIceServers, getWebRTCGlobals } from "../utils/webrtc";

/** Oda ici sesli sohbet - DM aramalariyla (useCallEngine.ts) AYNI kendi
 * WebRTC altyapimiz, LiveKit'in sunucusu KULLANILMIYOR.
 *
 * Sunucu (bkz. server/src/index.ts "voice:*") sadece odada sesli sohbete
 * kimin bagli oldugunu tutar ve cihazlarin birbirini bulmasi icin SDP/ICE
 * mesajlarini DOGRU KISIYE iletir - sesin kendisi HICBIR ZAMAN sunucudan
 * gecmez. Her katilimci sesli sohbetteki DIGER herkesle ayri bir
 * RTCPeerConnection kurar ("mesh"). Rol kurali (glare olmasin diye):
 * sesli sohbette ZATEN olan taraf YENI gelene teklif (offer) gonderir.
 *
 * Kimlik = socketId (ParticipantsModal/RoomScreen eskiden de socketId
 * kullaniyordu, arayuz ayni kaldi).
 *
 * Mikrofon kapaliyken baglanan (dinleyici) icin mikrofon izni hic
 * istenmez - baglantida ses "transceiver"i bos durur, mikrofon ilk kez
 * acilinca parca replaceTrack ile yerine konur (yeniden pazarlik gerekmez).
 *
 * Telefonda native WebRTC modulu Expo Go'da YOK - sadece development
 * build'de calisir; yoksa nativeModuleMissing + anlamli bir hata doner. */

type Signal = { fromSocketId: string; kind: "offer" | "answer" | "ice"; data: any };

const SPEAKING_THRESHOLD = 0.02;
const LEVEL_POLL_MS = 300;

export function useVoiceChat() {
  const [connected, setConnected] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nativeModuleMissing, setNativeModuleMissing] = useState(false);
  // Diger katilimcilarin mikrofonu ACIK mi (gri/beyaz mikrofon ikonu, bkz.
  // ParticipantsModal.tsx) - sunucunun "voice:micState" yayinindan gelir.
  const [remoteMicOn, setRemoteMicOn] = useState<Record<string, boolean>>({});
  // O an KONUSANLAR ve ses seviyeleri (0-1) - gelen/giden ses parcalarinin
  // WebRTC istatistiklerinden (audioLevel) okunur (bkz. pollLevels).
  const [speakingIds, setSpeakingIds] = useState<string[]>([]);
  const [speakingLevels, setSpeakingLevels] = useState<Record<string, number>>({});
  // Odadaki HERKES icin (biz sesli sohbete girmemis olsak bile): kimin
  // mikrofonu acik (sunucunun "voice:roomMics" yayini) ve kim hangi ses
  // seviyesinde konusuyor ("voice:level"). Ust cubuktaki profil resimleri
  // bunlardan beslenir (bkz. VoiceAvatarStack.tsx).
  const [roomMics, setRoomMics] = useState<Record<string, boolean>>({});
  const [roomLevels, setRoomLevels] = useState<Record<string, number>>({});
  const lastSentLevelRef = useRef(0);

  const connectedRef = useRef(false);
  const mutedRef = useRef(false);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, any>>(new Map());
  const remoteDescSetRef = useRef<Set<string>>(new Set());
  const pendingIceRef = useRef<Map<string, any[]>>(new Map());
  // socketId -> o kisinin uzak ses parcasi / (web) <audio> elementi
  const remoteTracksRef = useRef<Map<string, any>>(new Map());
  const audioElsRef = useRef<Map<string, any>>(new Map());
  // Ses seviyesi carpanlari: herkes icin (setRemoteVolume), kisi bazli
  // "Sessize Al" (setParticipantVolume) ve oda kurallarina gore yayin izni
  // olmayanlar (setBlockedPublishers) - ucunun carpimi uygulanir.
  const globalVolumeRef = useRef(1);
  const mutedIdentitiesRef = useRef<Set<string>>(new Set());
  const blockedRef = useRef<Set<string>>(new Set());
  const levelTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function effectiveVolume(id: string): number {
    if (mutedIdentitiesRef.current.has(id) || blockedRef.current.has(id)) return 0;
    return globalVolumeRef.current;
  }

  function applyVolume(id: string) {
    const v = effectiveVolume(id);
    const el = audioElsRef.current.get(id);
    if (el) el.volume = Math.max(0, Math.min(1, v));
    const track = remoteTracksRef.current.get(id);
    // react-native-webrtc'nin uzak ses parcalarinda _setVolume (0-10) var;
    // web'de <audio>.volume yeterli. Ikisi de yoksa en azindan sustur.
    if (track?._setVolume) track._setVolume(v * 1);
    else if (track && Platform.OS !== "web") track.enabled = v > 0;
  }

  function attachRemoteAudio(id: string, stream: MediaStream, track: any) {
    remoteTracksRef.current.set(id, track);
    if (Platform.OS === "web" && typeof document !== "undefined") {
      let el = audioElsRef.current.get(id);
      if (!el) {
        el = document.createElement("audio");
        el.autoplay = true;
        el.setAttribute("data-voice-peer", id);
        el.style.display = "none";
        document.body.appendChild(el);
        audioElsRef.current.set(id, el);
      }
      el.srcObject = stream;
      el.play?.().catch(() => {});
    }
    applyVolume(id);
  }

  // forget: kisi sesli sohbetten GERCEKTEN ciktiysa mikrofon/konusma
  // bilgisini de unut. Sadece baglantiyi yeniden kuruyorsak (yeni teklif)
  // sunucudan gelen "mikrofonu acik" bilgisi korunmali.
  function removePeer(id: string, forget = false) {
    const pc = peersRef.current.get(id);
    try {
      pc?.close?.();
    } catch {
      // zaten kapanmis olabilir
    }
    peersRef.current.delete(id);
    remoteDescSetRef.current.delete(id);
    pendingIceRef.current.delete(id);
    remoteTracksRef.current.delete(id);
    const el = audioElsRef.current.get(id);
    if (el) {
      el.srcObject = null;
      el.remove?.();
      audioElsRef.current.delete(id);
    }
    if (!forget) return;
    setRemoteMicOn((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setSpeakingIds((prev) => prev.filter((x) => x !== id));
    setSpeakingLevels((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  function cleanupAll() {
    Array.from(peersRef.current.keys()).forEach((id) => removePeer(id, true));
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    if (levelTimerRef.current) clearInterval(levelTimerRef.current);
    levelTimerRef.current = null;
    connectedRef.current = false;
    setConnected(false);
    setRemoteMicOn({});
    setSpeakingIds([]);
    setSpeakingLevels({});
    lastSentLevelRef.current = 0;
  }

  function localAudioTrack(): any {
    return localStreamRef.current?.getAudioTracks()[0] ?? null;
  }

  // Mikrofonu ILK kez gerektiginde acar (dinleyici olarak baglanan biri
  // icin izin ancak mikrofona bastiginda istenir) ve tum baglantilardaki
  // bos ses gondericisine yerlestirir.
  async function ensureMic(): Promise<any> {
    const existing = localAudioTrack();
    if (existing) return existing;
    const webrtc = getWebRTCGlobals();
    if (!webrtc) throw new Error("Bu cihazda sesli sohbet desteklenmiyor.");
    const stream: MediaStream = await webrtc.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false,
    });
    localStreamRef.current = stream;
    const track = stream.getAudioTracks()[0];
    await Promise.all(
      Array.from(peersRef.current.values()).map((pc) => audioSender(pc)?.replaceTrack?.(track).catch(() => {}))
    );
    return track;
  }

  function audioSender(pc: any): any {
    const tr = pc.getTransceivers?.().find((t: any) => t.receiver?.track?.kind === "audio" || t.sender?.track?.kind === "audio");
    return tr?.sender ?? pc.getSenders?.()[0];
  }

  function createPeer(id: string, isOfferer: boolean) {
    const webrtc = getWebRTCGlobals();
    if (!webrtc) throw new Error("Bu cihazda sesli sohbet desteklenmiyor.");
    const pc = new webrtc.RTCPeerConnection({ iceServers: getIceServers() });
    // Teklif eden taraf ses "kanalini" kendisi acar; cevap veren taraf
    // teklifle gelen kanali kullanir (bkz. onSignal - parca orada konur).
    if (isOfferer) {
      const tr = pc.addTransceiver("audio", { direction: "sendrecv" });
      const track = localAudioTrack();
      if (track) tr.sender.replaceTrack(track).catch(() => {});
    }
    pc.onicecandidate = (ev: any) => {
      if (!ev.candidate) return;
      const candidate = ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate;
      getSocket().emit("voice:signal", { toSocketId: id, kind: "ice", data: candidate });
    };
    pc.ontrack = (ev: any) => {
      const stream = ev.streams?.[0] ?? (() => {
        const webrtcG = globalThis as any;
        const s = webrtcG.MediaStream ? new webrtcG.MediaStream() : null;
        s?.addTrack?.(ev.track);
        return s;
      })();
      if (stream) attachRemoteAudio(id, stream, ev.track);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") removePeer(id, true);
    };
    peersRef.current.set(id, pc);
    return pc;
  }

  async function flushIce(id: string, pc: any) {
    const queued = pendingIceRef.current.get(id) || [];
    pendingIceRef.current.delete(id);
    for (const c of queued) {
      try {
        await pc.addIceCandidate(c);
      } catch {
        // eski/gecersiz aday
      }
    }
  }

  // Ses seviyesi: her baglantinin istatistiklerinden gelen sesin
  // audioLevel'i (konusan uzak kisiler) + giden sesin kaynak seviyesi
  // (kendimiz). Kendi kimligimiz socket.id.
  async function pollLevels() {
    const levels: Record<string, number> = {};
    const myId = getSocket().id;
    let myLevel = 0;
    await Promise.all(
      Array.from(peersRef.current.entries()).map(async ([id, pc]) => {
        try {
          const stats = await pc.getStats();
          stats.forEach((r: any) => {
            if (r.type === "inbound-rtp" && (r.kind === "audio" || r.mediaType === "audio") && typeof r.audioLevel === "number") {
              levels[id] = Math.max(levels[id] || 0, r.audioLevel);
            }
            if (r.type === "media-source" && r.kind === "audio" && typeof r.audioLevel === "number") {
              myLevel = Math.max(myLevel, r.audioLevel);
            }
          });
        } catch {
          // istatistik alinamadi - bu tur atla
        }
      })
    );
    if (myId && !mutedRef.current && myLevel > 0) levels[myId] = myLevel;
    // Kendi ses seviyemizi odaya bildir (0.05'lik adimlarla, sadece
    // degisince) - sesli sohbete girmemis olanlar da konustugumuzu gorsun.
    const outLevel = !mutedRef.current && myLevel >= SPEAKING_THRESHOLD ? Math.max(0.05, Math.round(myLevel * 20) / 20) : 0;
    if (outLevel !== lastSentLevelRef.current) {
      lastSentLevelRef.current = outLevel;
      getSocket().emit("voice:level", { level: outLevel });
    }
    const speaking = Object.entries(levels)
      .filter(([id, l]) => l >= SPEAKING_THRESHOLD && effectiveVolume(id) > 0)
      .map(([id]) => id);
    setSpeakingIds((prev) => (prev.length === speaking.length && prev.every((x, i) => x === speaking[i]) ? prev : speaking));
    setSpeakingLevels(Object.fromEntries(speaking.map((id) => [id, levels[id]])));
  }

  // Sinyal dinleyicileri - hook omru boyunca bir kez.
  useEffect(() => {
    const socket = getSocket();

    async function onPeerJoined({ socketId }: { socketId: string }) {
      if (!connectedRef.current || socketId === socket.id) return;
      try {
        removePeer(socketId);
        const pc = createPeer(socketId, true);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit("voice:signal", { toSocketId: socketId, kind: "offer", data: offer });
      } catch {
        // bu kisiyle baglanti kurulamadi - digerleri etkilenmez
      }
    }

    function onPeerLeft({ socketId }: { socketId: string }) {
      removePeer(socketId, true);
    }

    async function onSignal({ fromSocketId, kind, data }: Signal) {
      if (!connectedRef.current) return;
      try {
        if (kind === "offer") {
          removePeer(fromSocketId);
          const pc = createPeer(fromSocketId, false);
          await pc.setRemoteDescription(data);
          remoteDescSetRef.current.add(fromSocketId);
          const tr = pc.getTransceivers?.().find((t: any) => t.receiver?.track?.kind === "audio") ?? pc.getTransceivers?.()[0];
          if (tr) {
            try {
              tr.direction = "sendrecv";
            } catch {
              // bazi surumlerde salt okunur - varsayilan zaten sendrecv
            }
            const track = localAudioTrack();
            if (track) await tr.sender.replaceTrack(track).catch(() => {});
          }
          await flushIce(fromSocketId, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit("voice:signal", { toSocketId: fromSocketId, kind: "answer", data: answer });
        } else if (kind === "answer") {
          const pc = peersRef.current.get(fromSocketId);
          if (!pc) return;
          await pc.setRemoteDescription(data);
          remoteDescSetRef.current.add(fromSocketId);
          await flushIce(fromSocketId, pc);
        } else if (kind === "ice") {
          const pc = peersRef.current.get(fromSocketId);
          if (!pc || !remoteDescSetRef.current.has(fromSocketId)) {
            const q = pendingIceRef.current.get(fromSocketId) || [];
            q.push(data);
            pendingIceRef.current.set(fromSocketId, q);
            return;
          }
          await pc.addIceCandidate(data).catch(() => {});
        }
      } catch {
        // bozuk/eski sinyal - yoksay
      }
    }

    function onMicState({ socketId, on }: { socketId: string; on: boolean }) {
      if (socketId === socket.id) return;
      setRemoteMicOn((prev) => (prev[socketId] === on ? prev : { ...prev, [socketId]: on }));
    }

    // Sunucu (host susturdu / sesli sohbet kilitlendi) mikrofonumu kapatir.
    function onForceMute() {
      const track = localAudioTrack();
      if (track) track.enabled = false;
      mutedRef.current = true;
      setMuted(true);
    }

    // Baglanti koparsa sunucu bizi sesli sohbetten zaten cikardi (yeni
    // socket kimligi) - yerelde de temizle, kullanici tekrar katilir.
    function onDisconnect() {
      if (connectedRef.current) cleanupAll();
    }

    function onRoomMics({ mics }: { mics: Record<string, boolean> }) {
      const next = mics || {};
      setRoomMics(next);
      // Mikrofonu kapanan/ayrilan kisinin "konusuyor" bilgisi kalmasin.
      setRoomLevels((prev) => {
        const kept = Object.fromEntries(Object.entries(prev).filter(([id]) => next[id]));
        return Object.keys(kept).length === Object.keys(prev).length ? prev : kept;
      });
    }
    function onRoomLevel({ socketId, level }: { socketId: string; level: number }) {
      setRoomLevels((prev) => {
        if (level > 0) return prev[socketId] === level ? prev : { ...prev, [socketId]: level };
        if (!(socketId in prev)) return prev;
        const next = { ...prev };
        delete next[socketId];
        return next;
      });
    }
    function requestRoomMics() {
      socket.emit("voice:roomMics:get", (res: { ok?: boolean; mics?: Record<string, boolean> } | undefined) => {
        if (res?.mics) onRoomMics({ mics: res.mics });
      });
    }
    requestRoomMics();

    socket.on("voice:roomMics", onRoomMics);
    socket.on("voice:level", onRoomLevel);
    socket.on("voice:peer-joined", onPeerJoined);
    socket.on("voice:peer-left", onPeerLeft);
    socket.on("voice:signal", onSignal);
    socket.on("voice:micState", onMicState);
    socket.on("voice:forceMute", onForceMute);
    socket.on("disconnect", onDisconnect);
    return () => {
      socket.off("voice:roomMics", onRoomMics);
      socket.off("voice:level", onRoomLevel);
      socket.off("voice:peer-joined", onPeerJoined);
      socket.off("voice:peer-left", onPeerLeft);
      socket.off("voice:signal", onSignal);
      socket.off("voice:micState", onMicState);
      socket.off("voice:forceMute", onForceMute);
      socket.off("disconnect", onDisconnect);
      if (connectedRef.current) {
        socket.emit("voice:leave");
        cleanupAll();
      }
    };
  }, []);

  const join = useCallback(async (startMuted = false) => {
    setError(null);
    if (connectedRef.current) return;
    if (!getWebRTCGlobals()) {
      setNativeModuleMissing(true);
      setError(
        "Sesli sohbet bu ortamda calismiyor - WebRTC modulu Expo Go'da desteklenmiyor. " +
          "Uygulamanin development build surumunu (expo prebuild + expo run, ya da EAS Build) kullanman gerekiyor."
      );
      return;
    }
    try {
      // Mikrofon acik baslanacaksa izin ONCE istenir; reddedilirse
      // sohbete hic katilmayiz (eski davranisla ayni).
      if (!startMuted) await ensureMic();
      if (Platform.OS !== "web") {
        try {
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          const { setAudioModeAsync } = require("expo-audio");
          await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, shouldRouteThroughEarpiece: false });
        } catch {
          // expo-audio yuklenemedi - varsayilan ses yonlendirmesi kalir
        }
      }
      const socket = getSocket();
      const res: any = await new Promise((resolve) =>
        socket.timeout(8000).emit("voice:join", { micOn: !startMuted }, (err: any, r: any) => resolve(err ? { ok: false } : r))
      );
      if (!res?.ok) {
        localStreamRef.current?.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
        setError(res?.error || "Sesli sohbete baglanilamadi.");
        return;
      }
      const startOff = startMuted || res.canPublish === false;
      const track = localAudioTrack();
      if (track) track.enabled = !startOff;
      mutedRef.current = startOff;
      setMuted(startOff);
      setRemoteMicOn(Object.fromEntries((res.peers || []).map((p: { socketId: string; micOn: boolean }) => [p.socketId, !!p.micOn])));
      connectedRef.current = true;
      setConnected(true);
      if (levelTimerRef.current) clearInterval(levelTimerRef.current);
      levelTimerRef.current = setInterval(() => {
        pollLevels();
      }, LEVEL_POLL_MS);
      // Mevcut uyelere sunucu "voice:peer-joined" gonderir; onlar bize
      // teklif yollar (bkz. dosya basindaki rol kurali).
    } catch (err: any) {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      setError(err?.message || "Mikrofona erisilemedi.");
    }
  }, []);

  const leave = useCallback(async () => {
    if (!connectedRef.current) return;
    getSocket().emit("voice:leave");
    cleanupAll();
  }, []);

  const toggleMute = useCallback(async () => {
    if (!connectedRef.current) return;
    const next = !mutedRef.current;
    if (!next) {
      // Acilirken: izin/ilk mikrofon burada alinabilir; sunucu da onaylamali
      // (oda kilitliyse ya da host susturduysa reddeder).
      try {
        await ensureMic();
      } catch (err: any) {
        setError(err?.message || "Mikrofona erisilemedi.");
        return;
      }
    }
    const res: any = await new Promise((resolve) =>
      getSocket().timeout(5000).emit("voice:micState", { on: !next }, (err: any, r: any) => resolve(err ? { ok: false } : r))
    );
    if (!next && !res?.ok) return;
    const track = localAudioTrack();
    if (track) track.enabled = !next;
    mutedRef.current = next;
    setMuted(next);
  }, []);

  // Diger herkesin sesini (kendi mikrofonumu degil) kisar/acar.
  const setRemoteVolume = useCallback((volume: number) => {
    globalVolumeRef.current = volume;
    Array.from(new Set([...remoteTracksRef.current.keys(), ...audioElsRef.current.keys()])).forEach(applyVolume);
  }, []);

  // "Sessize Al" - sadece TEK bir katilimcinin sesini (benim icin) kisar/acar.
  const setParticipantVolume = useCallback((identity: string, volume: number) => {
    if (volume <= 0) mutedIdentitiesRef.current.add(identity);
    else mutedIdentitiesRef.current.delete(identity);
    applyVolume(identity);
  }, []);

  // Oda kurallarina gore SU AN yayin izni olmayanlar (host susturdu / sesli
  // sohbet host'a kilitli) - LiveKit eskiden bunu sunucuda engelliyordu;
  // artik ses dogrudan cihazlar arasi gittigi icin her dinleyici bu kisileri
  // KENDI tarafinda da susturur (degistirilmis bir uygulamayla bile
  // kurallar delinemesin diye).
  const setBlockedPublishers = useCallback((ids: string[]) => {
    const next = new Set(ids);
    const changed = new Set([...blockedRef.current, ...next]);
    blockedRef.current = next;
    changed.forEach(applyVolume);
  }, []);

  return {
    connected,
    muted,
    error,
    nativeModuleMissing,
    join,
    leave,
    toggleMute,
    setRemoteVolume,
    setParticipantVolume,
    setBlockedPublishers,
    remoteMicOn,
    speakingIds,
    speakingLevels,
    roomMics,
    roomLevels,
  };
}

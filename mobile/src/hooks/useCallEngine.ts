import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { getSocket } from "../services/socket";
import { showAlert } from "../components/CustomAlert";
import { onReconnected } from "../services/connection";
import i18n from "../i18n";
import { getIceServers, getWebRTCGlobals } from "../utils/webrtc";
import { GOOD_MS, MEDIUM_MS, type ConnectionQuality } from "./useConnectionQuality";
import {
  generateCallKeyPair,
  deriveSharedKey,
  attachSenderEncryption,
  attachReceiverDecryption,
  e2eeFrameLayerSupported,
  type CallKeyPair,
} from "../utils/callEncryption";

export type CallPhase = "idle" | "ringing-out" | "ringing-in" | "connecting" | "connected" | "ended";

export type CallOutcomeKind = "noAnswer" | "declined" | "busy";
export interface CallOutcome {
  kind: CallOutcomeKind;
  peerUserId: string;
  isVideo: boolean;
}

export interface ParticipantInfo {
  userId: string;
  name: string;
  avatarUrl: string | null;
}

export interface IncomingCallInfo {
  callId: string;
  fromUserId: string;
  fromName: string;
  fromAvatarUrl: string | null;
  // Arayanin kullanici adi (@...) - eski sunucu gondermez, o zaman bos kalir.
  fromHandle?: string | null;
  isVideo: boolean;
  // Bu arama zaten devam eden bir grup aramasiysa (bkz. "Arama Ekle"),
  // ARAYAN DISINDA aramada zaten kabul etmis olan diger herkes - kabul
  // edince katilimci listesini (isim/avatar) hemen gosterebilmek icin.
  existingMembers: ParticipantInfo[];
}

// ICE_SERVERS (STUN/TURN listesi) ve getWebRTCGlobals artik utils/webrtc.ts'te -
// oda sesli sohbeti (useVoiceChat.ts) da AYNI altyapiyi kullaniyor.

/** GERCEK (mockup DEGIL) coklu-kisi WebRTC arama motoru.
 *
 * Sunucu (bkz. server/src/calls.ts) sadece "kim kimle aramada" durumunu VE
 * WebRTC'nin kendi SDP teklif/cevap + ICE aday mesajlarini DOGRU KISIYE
 * ILETIR (relay) - ses/goruntu akisinin kendisi HICBIR ZAMAN sunucudan
 * GECMEZ. N kisilik bir aramada her katilimci DIGER N-1 katilimciyla AYRI
 * bir RTCPeerConnection kurar ("mesh" topolojisi - bkz. calls.ts basindaki
 * aciklama, neden boyle ve ne zaman yetersiz kalabilecegi).
 *
 * Rol kurali (glare'i onlemek icin): aramada ZATEN olan taraf, YENI katilan
 * birine HER ZAMAN teklif (offer) gonderir; yeni katilan taraf HER ZAMAN
 * sadece cevap (answer) uretir. Boylece kim kime teklif gonderecegi hicbir
 * zaman belirsiz olmaz.
 */
// Kopan baglantinin geri gelmesi icin en fazla bu kadar beklenir (sunucunun
// bekleme suresinden biraz uzun, bkz. server index.ts CALL_RECONNECT_GRACE_MS).
const RECONNECT_GIVE_UP_MS = 25_000;
// Cevrim disi birini aramayi bu kadar sure dener (zil suresiyle ayni).
const UNREACHED_GIVE_UP_MS = 30_000;

// Sunucunun "arama baslatilamadi" yanitini kullaniciya gosterilecek yaziya
// cevirir. Yeni sunucu "code" yollar; eski sunucu icin metne de bakilir.
function inviteErrorKey(res: any): string {
  const code: string = res?.code || "";
  const text: string = (res?.error || "").toLowerCase();
  if (code === "call_restricted") return "dm.callErrRestricted";
  if (code === "offline" || text.includes("cevrimdisi")) return "dm.callErrOffline";
  if (code === "busy" || text.includes("baska bir aramada")) return "dm.callErrBusy";
  if (code === "self_busy" || text.includes("zaten bir aramadasin")) return "dm.callErrSelfBusy";
  if (code === "rate" || text.includes("cok fazla")) return "dm.callErrRate";
  return "dm.callErrGeneric";
}

export function useCallEngine() {
  const [incomingCall, setIncomingCall] = useState<IncomingCallInfo | null>(null);
  const [phase, setPhase] = useState<CallPhase>("idle");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  // Benim DISIMDAKI katilimcilar (isim/avatar) - render icin.
  const [participants, setParticipants] = useState<ParticipantInfo[]>([]);
  // userId -> o kisiden gelen GERCEK uzak akis.
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [error, setError] = useState<string | null>(null);

  const [cameraEnabled, setCameraEnabledState] = useState(true);
  const [micEnabled, setMicEnabledState] = useState(true);
  const [cameraFacing, setCameraFacing] = useState<"user" | "environment">("user");
  const [isSharingScreen, setIsSharingScreen] = useState(false);
  // Aramadaki DIGER kisilerden kimler su an GERCEKTEN ekran paylasiyor -
  // sunucudan gelen "call:state" sinyaline (bkz. asagidaki dinleyici)
  // dayanir, kesinlikle simule/disaridan verilen bir deger DEGIL.
  const [screenSharingPeers, setScreenSharingPeers] = useState<Set<string>>(new Set());
  // Aramadaki diger kisilerin mikrofonu/kamerasi acik mi (karsi taraf
  // sessize alinca ya da kamerasini kapatinca "call:state" ile bildirir).
  const [peerMedia, setPeerMedia] = useState<Record<string, { micOn: boolean; cameraOn: boolean }>>({});
  // Web'de GERCEK ses cikisi (hoparlor/kulaklik/Bluetooth DAHIL) cihaz
  // listesi - navigator.mediaDevices.enumerateDevices() tarayicinin bildigi
  // TUM cikis cihazlarini (Bluetooth eslenmisse ONU DA) dondurur.
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputId, setAudioOutputIdState] = useState<string | null>(null);
  const [speakerOn, setSpeakerOnState] = useState(false);
  // GERCEK baglanti kalitesi - ping/sunucu RTT'si DEGIL, dogrudan aktif
  // RTCPeerConnection'lardan RTCPeerConnection.getStats() ile okunan
  // aday-cifti RTT'si ve ses paket kaybi (bkz. asagidaki
  // measureConnectionQuality/polling efekti).
  const [connectionQuality, setConnectionQuality] = useState<ConnectionQuality>("good");
  // GERCEK uygulama-katmani uctan uca sifreleme (bkz. utils/callEncryption.ts
  // basindaki aciklama) - e2eeSupported bu CIHAZDA/tarayicida Insertable
  // Streams olup olmadigini (SADECE web/Chromium) bir kere kontrol eder.
  const [e2eeSupported] = useState(() => e2eeFrameLayerSupported());
  // Arama GORUNTULU mu (banner/kucultme gibi EKRAN DEGISTIRSE bile dogru
  // ekrana donebilmek icin disariya acik tutulur - bkz. isVideoRef, bu SADECE
  // onun GORUNUR/public yansimasi, iceride hala isVideoRef kaynak alinir).
  // Isim "isVideo" degil "isVideoCall" - cok sayida fonksiyonda zaten "isVideo"
  // adinda bir PARAMETRE var, isim CAKISMASIN diye.
  const [isVideoCall, setIsVideoCallState] = useState(false);
  // Bu arama BASLANGICTA birden fazla kisiyi hedefliyor mu (bkz.
  // RootNavigator.tsx GroupChatRoute/useRealCallWiring'deki
  // additionalMemberIds) YA DA katildigimiz arama zaten bir grup aramasi mi
  // (bkz. acceptCall - existingMembers dolu) - "Cal catiktir katilimcilar
  // izgarasi (GroupCallGrid) HENUZ KIMSE KATILMAMISKEN bile (participants
  // bos dizi) gosterilsin, sadece 'Siz' kutusuyla" kararinin tek kaynagi.
  // Normal 1'e 1 aramalarda (DM) false kalir - "Arama Ekle" ile SONRADAN
  // buyuyen aramalar hala eski "participants.length > 1" kontrolune gore
  // izgaraya gecer, bu bayraktan ETKILENMEZ.
  const [isGroupCall, setIsGroupCallState] = useState(false);
  // Aramanin GERCEK suresi - ekranin kendi yerel sayacinin AKSINE burada
  // (motorun kendisinde) tutulur, boylece arama ekrani kucultulup (bkz.
  // RootNavigator.tsx onMinimize) baska bir ekrana gecilse/arama ekrani
  // UNMOUNT olsa bile sure SIFIRLANMAZ, dogru kaldigi yerden devam eder.
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const callIdRef = useRef<string | null>(null);
  // Her resetAll'da artar: bekleyen bir islem (davet yaniti, kamera izni)
  // geri dondugunde aramanin o arada bitip bitmedigini buradan anlar.
  const sessionGenRef = useRef(0);
  const mediaPromiseRef = useRef<Promise<MediaStream> | null>(null);
  // Hangi kisilere teklifi BEN kurdum (yolu yeniden kurmayi da ben baslatirim).
  const offererForRef = useRef<Set<string>>(new Set());
  // Karsi tarafin teklifiyle cakistigi icin ertelenen yeniden pazarliklar.
  const pendingRenegRef = useRef<Set<string>>(new Set());
  // Arama sirasinda ses cikisi (ahize/hoparlor) degistirildi mi - arama
  // bitince uygulamanin normal ses ayarina donmek icin.
  const audioModeTouchedRef = useRef(false);
  // Baglantisi kopmus, geri gelmesi beklenen kisiler ve zamanlayicilari.
  const lostPeersRef = useRef<Map<string, { giveUp: ReturnType<typeof setTimeout>; retry: ReturnType<typeof setInterval> }>>(new Map());
  const resetAllRef = useRef<() => void>(() => {});
  // Ekranda "Yeniden baglaniyor..." gosterilsin mi.
  const [reconnecting, setReconnecting] = useState(false);
  // Giden arama karsi tarafin cihazina ULASTI mi (ulasana kadar "Araniyor...",
  // ulasinca "Caliyor...").
  const [ringDelivered, setRingDelivered] = useState(false);
  // Giden 1'e 1 arama baglanamadan bittiyse (cevap yok / reddedildi /
  // mesgul) ekran hemen kapanmaz: arama ekraninda sonuc yazar ve "Tekrar
  // ara" sunulur (WhatsApp'taki gibi). O bilgi burada tutulur.
  const [outcome, setOutcome] = useState<CallOutcome | null>(null);
  const outgoingRef = useRef<{ toUserId: string; isVideo: boolean; isGroup: boolean } | null>(null);
  const isVideoRef = useRef(false);
  const localStreamRef = useRef<MediaStream | null>(null);
  // Ekran paylasimi baslamadan ONCEKI kamera video track'i - paylasim
  // bitince GERCEKTEN kameraya geri donebilmek icin saklanir (bkz.
  // stopScreenShare). Ekran paylasim track'i de ayri tutulur.
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const peersRef = useRef<Map<string, any>>(new Map());
  const remoteDescSetRef = useRef<Set<string>>(new Set());
  const pendingIceRef = useRef<Map<string, any[]>>(new Map());
  // RemoteCallVideo/RemoteAudioPlayer gibi bilesenlerin kendilerini
  // kaydettigi GERCEK <video>/<audio> DOM elementleri - ses cikisi
  // degistirilince (bkz. setAudioOutputId) HEPSINE setSinkId uygulanir.
  const mediaElementsRef = useRef<Set<any>>(new Set());
  // Bu arama icin TEK SEFERLIK (gecici) ECDH anahtar cifti - bkz.
  // utils/callEncryption.ts. peerKeysRef, her peer ile ECDH sonucu turetilen
  // PAYLASILAN simetrik anahtari tutar (agdan hic GECMEZ).
  const myKeyPairRef = useRef<CallKeyPair | null>(null);
  const peerKeysRef = useRef<Map<string, CryptoKey>>(new Map());

  const resetAll = useCallback(() => {
    peersRef.current.forEach((pc) => {
      try {
        pc.close?.();
      } catch {
        // baglanti zaten kapanmis olabilir
      }
    });
    peersRef.current.clear();
    remoteDescSetRef.current.clear();
    pendingIceRef.current.clear();
    callIdRef.current = null;
    outgoingRef.current = null;
    sessionGenRef.current += 1;
    mediaPromiseRef.current = null;
    offererForRef.current.clear();
    pendingRenegRef.current.clear();
    // Arama bitti: hoparlor tusu ve ses ayari eski haline doner. Yoksa
    // sonraki aramada tus onceki durumu gosterir, videolarin ve sesli
    // mesajlarin sesi de ahizeden gelmeye devam edebilirdi.
    setSpeakerOnState(false);
    if (audioModeTouchedRef.current) {
      audioModeTouchedRef.current = false;
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { setAudioModeAsync } = require("expo-audio");
        Promise.resolve(
          setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, interruptionMode: "mixWithOthers", shouldRouteThroughEarpiece: false })
        ).catch(() => {});
      } catch {
        // expo-audio yuklenemedi - yapacak bir sey yok
      }
    }
    lostPeersRef.current.forEach((entry) => {
      clearTimeout(entry.giveUp);
      clearInterval(entry.retry);
    });
    lostPeersRef.current.clear();
    setReconnecting(false);
    setRingDelivered(false);
    setOutcome(null);
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    screenTrackRef.current?.stop();
    screenTrackRef.current = null;
    cameraTrackRef.current = null;
    setLocalStream(null);
    setRemoteStreams({});
    setParticipants([]);
    setIncomingCall(null);
    setPhase("idle");
    setIsSharingScreen(false);
    setScreenSharingPeers(new Set());
    setPeerMedia({});
    setCameraEnabledState(true);
    setMicEnabledState(true);
    setConnectionQuality("good");
    myKeyPairRef.current = null;
    peerKeysRef.current.clear();
    setIsVideoCallState(false);
    setIsGroupCallState(false);
    setElapsedSeconds(0);
  }, []);
  resetAllRef.current = resetAll;

  // Giden 1'e 1 arama baglanamadan bitti: her sey temizlenir ama faz "idle"
  // yerine "ended" olur - arama ekrani acik kalir ve sonucu gosterir. Grup
  // aramasinda ya da giden arama degilse eskisi gibi dogrudan kapanir.
  const finishOutgoing = useCallback((kind: CallOutcomeKind): boolean => {
    const out = outgoingRef.current;
    resetAll();
    if (!out || out.isGroup) return false;
    setOutcome({ kind, peerUserId: out.toUserId, isVideo: out.isVideo });
    setPhase("ended");
    return true;
  }, [resetAll]);
  const finishOutgoingRef = useRef(finishOutgoing);
  finishOutgoingRef.current = finishOutgoing;

  const dismissOutcome = useCallback(() => {
    setOutcome(null);
    setPhase((p) => (p === "ended" ? "idle" : p));
  }, []);

  // Arama suresi - "connected" oldugu andan itibaren saniyede bir artar,
  // arama ekrani kucultulup (bkz. RootNavigator.tsx onMinimize) baska bir
  // ekrana gecilse/arama ekrani UNMOUNT olsa bile BU EFEKT CallEngineProvider
  // (uygulamanin KOKU) icinde calistigi icin kesintisiz devam eder.
  useEffect(() => {
    if (phase !== "connected") return;
    const id = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [phase]);

  // GERCEK baglanti kalitesi olcumu: ping tabanli sahte bir RTT DEGIL,
  // dogrudan aktif her RTCPeerConnection'in getStats() raporundan "nominated"
  // aday ciftinin GERCEK round-trip suresini ve ses inbound-rtp paket
  // kaybini okur - mesh'teki EN KOTU (en yuksek RTT/kayip) peer, gosterilen
  // genel kaliteyi belirler. useConnectionQuality.ts'teki eski ping tabanli
  // olcumle AYNI esikleri (GOOD_MS/MEDIUM_MS) kullanir, boylece iki farkli
  // "iyi/orta/kotu" tanimi olusmaz.
  const measureConnectionQuality = useCallback(async () => {
    const peers = peersRef.current;
    if (peers.size === 0) return;
    let worstRttMs = 0;
    let worstLossRatio = 0;
    for (const pc of peers.values()) {
      try {
        const stats = await pc.getStats();
        stats.forEach((report: any) => {
          if (report.type === "candidate-pair" && report.state === "succeeded" && report.nominated !== false) {
            if (typeof report.currentRoundTripTime === "number") {
              const rttMs = report.currentRoundTripTime * 1000;
              if (rttMs > worstRttMs) worstRttMs = rttMs;
            }
          }
          if (report.type === "inbound-rtp" && (report.kind === "audio" || report.mediaType === "audio")) {
            const lost = report.packetsLost ?? 0;
            const received = report.packetsReceived ?? 0;
            const total = lost + received;
            if (total > 0) {
              const ratio = lost / total;
              if (ratio > worstLossRatio) worstLossRatio = ratio;
            }
          }
        });
      } catch {
        // Bu peer icin istatistik alinamadi (ornegin tam o anda kapandi) -
        // digerleriyle devam, genel olcumu durdurmaya gerek yok.
      }
    }
    const quality: ConnectionQuality =
      worstLossRatio > 0.08 || worstRttMs > MEDIUM_MS
        ? "poor"
        : worstLossRatio > 0.02 || worstRttMs > GOOD_MS
          ? "medium"
          : "good";
    setConnectionQuality(quality);
  }, []);

  useEffect(() => {
    if (phase !== "connected") return;
    measureConnectionQuality();
    const id = setInterval(measureConnectionQuality, 4000);
    return () => clearInterval(id);
  }, [phase, measureConnectionQuality]);

  // Ayni anda iki yerden cagrilabilir (ornek: "kabul et" ile karsi tarafin
  // teklifi ayni anda gelir). Ikisi de AYNI istegi bekler - yoksa iki ayri
  // mikrofon/kamera acilir, biri hic kapatilmaz ve sessize alma yanlis
  // olana uygulanirdi.
  function ensureLocalMedia(isVideo: boolean): Promise<MediaStream> {
    if (localStreamRef.current) return Promise.resolve(localStreamRef.current);
    if (mediaPromiseRef.current) return mediaPromiseRef.current;
    const webrtc = getWebRTCGlobals();
    if (!webrtc) return Promise.reject(new Error("Bu cihazda gercek zamanli arama (WebRTC) su an desteklenmiyor."));
    const gen = sessionGenRef.current;
    const promise: Promise<MediaStream> = webrtc.mediaDevices
      .getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: isVideo ? { facingMode: cameraFacing } : false,
      })
      .then((stream: MediaStream) => {
        // Izin penceresi acikken arama bittiyse (resetAll) bu akis artik
        // sahipsiz - hemen kapat, kamera/mikrofon acik kalmasin.
        if (gen !== sessionGenRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          throw new Error("cancelled");
        }
        localStreamRef.current = stream;
        cameraTrackRef.current = stream.getVideoTracks()[0] || null;
        setLocalStream(stream);
        return stream;
      })
      .finally(() => {
        if (mediaPromiseRef.current === promise) mediaPromiseRef.current = null;
      });
    mediaPromiseRef.current = promise;
    return promise;
  }

  function getVideoSender(pc: any): any {
    return pc.getSenders?.().find((s: any) => s.track && s.track.kind === "video");
  }

  async function flushPendingIce(userId: string, pc: any) {
    const queued = pendingIceRef.current.get(userId) || [];
    pendingIceRef.current.delete(userId);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        // gecersiz/eski bir aday - gormezden gel
      }
    }
  }

  // Bu aramada DAHA ONCE olusturulmadiysa, TEK SEFERLIK ECDH anahtar ciftini
  // olusturur (bkz. utils/callEncryption.ts - forward secrecy icin her arama
  // KENDI anahtarini kullanir). e2eeSupported false ise (native/eski
  // tarayici) null doner - bu durumda ek kare sifrelemesi hic denenmez,
  // SADECE WebRTC'nin zaten var olan tasima sifrelemesi (DTLS-SRTP) gecerli
  // olur.
  async function ensureMyKeyPair(): Promise<CallKeyPair | null> {
    if (!e2eeSupported) return null;
    if (myKeyPairRef.current) return myKeyPairRef.current;
    const kp = await generateCallKeyPair();
    myKeyPairRef.current = kp;
    return kp;
  }

  // Karsi tarafin ACIK anahtarini alinca (offer VEYA answer icinde) PAYLASILAN
  // simetrik anahtari turetir - SADECE web'deki ek kare sifrelemesi
  // (Insertable Streams) icin kullanilir, bkz. dosya basindaki aciklama. Bu
  // islem TAMAMEN otomatik/sessizdir - kullanicidan hicbir dogrulama istemez.
  async function deriveAndStoreKey(peerId: string, remotePubKeyBase64: string, myKeyPair: CallKeyPair) {
    if (peerKeysRef.current.has(peerId)) return;
    try {
      const key = await deriveSharedKey(myKeyPair.keyPair.privateKey, remotePubKeyBase64);
      peerKeysRef.current.set(peerId, key);
    } catch {
      // Anahtar turetme basarisiz olursa bu peer icin ek kare sifrelemesi
      // devre disi kalir (getKey() hep null doner) - arama yine de GERCEK
      // WebRTC tasima sifrelemesiyle (DTLS-SRTP) devam eder.
    }
  }

  // ---- Kopan baglantiyi kurtarma ----
  // Teklifi (offer) ilk kuran taraf, yolu yeniden kurmayi da baslatir
  // ("ICE restart"); diger taraf sadece yanitlar - iki taraf ayni anda
  // teklif yollayip birbirini bozmasin diye.
  async function restartIceFor(userId: string) {
    const pc = peersRef.current.get(userId);
    const callId = callIdRef.current;
    if (!pc || !callId || !offererForRef.current.has(userId)) return;
    if (pc.connectionState === "connected") return;
    try {
      const offer = await pc.createOffer({ iceRestart: true });
      await pc.setLocalDescription(offer);
      getSocket().emit("call:webrtc-offer", { callId, toUserId: userId, sdp: offer });
    } catch {
      // bir sonraki denemede yeniden denenir
    }
  }

  function markPeerLost(userId: string, failed: boolean) {
    if (!peersRef.current.has(userId)) return;
    if (!lostPeersRef.current.has(userId)) {
      // Bu kadar surede geri gelmezse: bire bir arama biter, grup aramasinda
      // sadece o kisi cikarilir.
      const giveUp = setTimeout(() => {
        if (!lostPeersRef.current.has(userId)) return;
        clearLostPeer(userId);
        if (peersRef.current.size <= 1) {
          const callId = callIdRef.current;
          if (callId) getSocket().emit("call:end", { callId });
          resetAllRef.current();
          showAlert(i18n.t("dm.callLostTitle"), i18n.t("dm.callLostBody"));
        } else {
          removePeer(userId);
        }
      }, RECONNECT_GIVE_UP_MS);
      // Hemen ve sonra aralikli olarak yolu yeniden kurmayi dene.
      const retry = setInterval(() => restartIceFor(userId), 5000);
      lostPeersRef.current.set(userId, { giveUp, retry });
      setReconnecting(true);
    }
    // "disconnected" kendiliginden duzelebilir - kisa bir sure bekle;
    // "failed" ise hemen yeniden kur.
    setTimeout(() => restartIceFor(userId), failed ? 0 : 2500);
  }

  function clearLostPeer(userId: string) {
    const entry = lostPeersRef.current.get(userId);
    if (!entry) return;
    clearTimeout(entry.giveUp);
    clearInterval(entry.retry);
    lostPeersRef.current.delete(userId);
    if (lostPeersRef.current.size === 0) setReconnecting(false);
  }

  function markPeerBack(userId: string) {
    clearLostPeer(userId);
  }

  function createPeerForUser(userId: string, stream: MediaStream) {
    const webrtc = getWebRTCGlobals();
    if (!webrtc) throw new Error("Bu cihazda gercek zamanli arama (WebRTC) su an desteklenmiyor.");
    // encodedInsertableStreams: SADECE web'de (Chromium) anlamli olan eski
    // Insertable Streams bayragi - native'de bu alani hic GONDERMEYIZ (bkz.
    // utils/callEncryption.ts - react-native-webrtc'nin boyle bir API'si yok).
    const pc = new webrtc.RTCPeerConnection(
      e2eeSupported ? { iceServers: getIceServers(), encodedInsertableStreams: true } : { iceServers: getIceServers() }
    );
    stream.getTracks().forEach((track) => {
      const sender = pc.addTrack(track, stream);
      attachSenderEncryption(sender, () => peerKeysRef.current.get(userId) ?? null);
    });
    pc.onicecandidate = (ev: any) => {
      if (ev.candidate) {
        const candidate = ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate;
        getSocket().emit("call:webrtc-ice", { callId: callIdRef.current, toUserId: userId, candidate });
      }
    };
    pc.ontrack = (ev: any) => {
      const remote = ev.streams?.[0];
      if (remote) setRemoteStreams((prev) => ({ ...prev, [userId]: remote }));
      // Sesli aramada karsi taraf GORUNTU gonderdi: arama artik goruntulu.
      // Ekran goruntulu aramaya gecer (bkz. RootNavigator VoiceCallRoute);
      // kendi kameram, ben acana kadar KAPALI kalir.
      if (ev.track?.kind === "video" && !isVideoRef.current) {
        isVideoRef.current = true;
        setIsVideoCallState(true);
        setCameraEnabledState(false);
      }
      if (ev.receiver) attachReceiverDecryption(ev.receiver, () => peerKeysRef.current.get(userId) ?? null);
    };
    // Baglanti durumu: kurulunca "connected"; koparsa (ag degisti, sinyal
    // zayifladi) arama KAPATILMAZ - "yeniden baglaniyor" gosterilir ve ses/
    // goruntu yolu yeniden kurulmaya calisilir (bkz. markPeerLost).
    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === "connected") {
        setPhase("connected");
        outgoingRef.current = null;
        markPeerBack(userId);
      } else if (state === "disconnected" || state === "failed") {
        markPeerLost(userId, state === "failed");
      }
    };
    peersRef.current.set(userId, pc);
    return pc;
  }

  function removePeer(userId: string) {
    const pc = peersRef.current.get(userId);
    try {
      pc?.close?.();
    } catch {
      // baglanti zaten kapanmis olabilir
    }
    peersRef.current.delete(userId);
    remoteDescSetRef.current.delete(userId);
    pendingIceRef.current.delete(userId);
    peerKeysRef.current.delete(userId);
    offererForRef.current.delete(userId);
    clearLostPeer(userId);
    setRemoteStreams((prev) => {
      if (!(userId in prev)) return prev;
      const next = { ...prev };
      delete next[userId];
      return next;
    });
    setParticipants((prev) => prev.filter((p) => p.userId !== userId));
  }

  const startCall = useCallback(async (toUserId: string, isVideo: boolean, isGroupCall = false): Promise<boolean> => {
    setError(null);
    setOutcome(null);
    isVideoRef.current = isVideo;
    setIsVideoCallState(isVideo);
    setIsGroupCallState(isGroupCall);
    // "cameraEnabled" (showSelfCamera'nin kaynagi) ESKIDEN resetAll/acceptCall
    // disinda hic ayarlanmiyordu (hep true kalirdi) - bu simdiye kadar
    // sorun degildi cunku SADECE isVideo=true oldugunda (zaten VideoCallScreen/
    // GroupCallGrid) gosteriliyordu. Artik SESLI bir grup aramasi da
    // GroupCallGrid'i (avatar-kutucuk fallback'iyle) kullanabildigi icin
    // (bkz. isGroupCall) burada GERCEK niyeti (isVideo) yansitmasi sart -
    // yoksa sesli aramada kendi kamerasi hic istenmedigi halde "acik"
    // gorunup bos/siyah bir self-preview denemesine yol acardi.
    setCameraEnabledState(isVideo);
    // Faz hemen "caliyor" olur: hata olursa resetAll "idle"a cevirir ve
    // arama ekrani kendiliginden kapanir (bkz. RootNavigator useRealCallWiring).
    setPhase("ringing-out");
    // ONCE mikrofon/kamera: izin verilmezse karsi tarafin telefonu hic
    // calmaz (eskiden davet once gidiyordu; izin yoksa iki taraf da
    // "baglaniyor"da takili kaliyordu).
    const gen = sessionGenRef.current;
    outgoingRef.current = { toUserId, isVideo, isGroup: isGroupCall };
    try {
      await ensureLocalMedia(isVideo);
    } catch (err: any) {
      if (gen !== sessionGenRef.current) return false;
      setError(err?.message || "media");
      resetAll();
      showAlert(i18n.t("dm.callFailedTitle"), i18n.t("dm.callErrMedia"));
      return false;
    }
    const socket = getSocket();
    // Aranan kisi cevrim disiysa hemen vazgecilmez (WhatsApp'taki gibi):
    // ekranda "Araniyor..." yazar ve davet araliklarla yeniden denenir. Kisi
    // cevrim ici olup arama ona ulasinca "Caliyor..." olur. Sure dolana
    // kadar hic ulasmazsa "Cevap vermedi" denir ve sohbete cevapsiz arama
    // kaydi duser.
    const giveUpAt = Date.now() + UNREACHED_GIVE_UP_MS;
    let res: any = null;
    for (let attempt = 0; ; attempt++) {
      res = await new Promise((resolve) => socket.emit("call:invite", { toUserId, isVideo, retry: attempt > 0 }, resolve));
      // Yanit beklenirken kullanici "Kapat"a bastiysa: sunucuda acilmis
      // olan aramayi geri cek - yoksa ekrani olmayan gizli bir arama kalirdi.
      if (gen !== sessionGenRef.current) {
        if (res?.ok && res.callId) socket.emit("call:cancel", { callId: res.callId });
        return false;
      }
      if (res?.ok || inviteErrorKey(res) !== "dm.callErrOffline") break;
      if (Date.now() >= giveUpAt) {
        socket.emit("call:unreached", { toUserId, isVideo });
        if (!finishOutgoing("noAnswer")) showAlert(i18n.t("dm.callNoAnswerTitle"), i18n.t("dm.callNoAnswerBody"));
        return false;
      }
      await new Promise((resolve) => setTimeout(resolve, 3000));
      if (gen !== sessionGenRef.current) return false;
    }
    if (!res?.ok) {
      setError(res?.error || "Arama baslatilamadi.");
      // Karsi taraf baska bir aramadaysa uyari kutusu yerine arama
      // ekraninda "Baska bir aramada" yazar.
      if (inviteErrorKey(res) === "dm.callErrBusy" && finishOutgoing("busy")) return false;
      resetAll();
      showAlert(i18n.t("dm.callFailedTitle"), i18n.t(inviteErrorKey(res)));
      return false;
    }
    setRingDelivered(true);
    callIdRef.current = res.callId;
    return true;
  }, [resetAll, finishOutgoing]);

  // Gelen GORUNTULU aramada, cevaplamadan once kendi kamerani gorebilmen
  // icin kamera+mikrofonu acar. Karsi tarafa HICBIR SEY gitmez - baglanti
  // ancak "kabul et"ten sonra kurulur. Burada kamerayi kapatir / sessize
  // alirsan arama o sekilde baslar (bkz. acceptCall).
  const startIncomingPreview = useCallback(() => {
    ensureLocalMedia(true).catch(() => {
      // izin verilmedi - on izleme yok, profil fotografi gosterilir
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const acceptCall = useCallback(async () => {
    const call = incomingCall;
    if (!call) return;
    setIncomingCall(null);
    callIdRef.current = call.callId;
    isVideoRef.current = call.isVideo;
    setIsVideoCallState(call.isVideo);
    setPhase("connecting");
    const socket = getSocket();
    const gen = sessionGenRef.current;
    // ONCE mikrofon/kamera (on izlemede zaten acildiysa AYNISI kullanilir).
    // Kamera izni yoksa goruntulu arama yine de sadece sesle acilir;
    // mikrofon da yoksa arama reddedilir ve kullaniciya nedeni soylenir.
    let stream: MediaStream | null = null;
    try {
      stream = await ensureLocalMedia(call.isVideo);
    } catch {
      if (gen !== sessionGenRef.current) return;
      if (call.isVideo) {
        try {
          stream = await ensureLocalMedia(false);
        } catch {
          stream = null;
        }
      }
    }
    if (gen !== sessionGenRef.current) return;
    if (!stream) {
      socket.emit("call:decline", { callId: call.callId });
      resetAll();
      showAlert(i18n.t("dm.callFailedTitle"), i18n.t("dm.callErrMedia"));
      return;
    }
    const res: any = await new Promise((resolve) => socket.emit("call:accept", { callId: call.callId }, resolve));
    if (gen !== sessionGenRef.current) return;
    if (!res?.ok) {
      setError("Arama artik gecerli degil.");
      resetAll();
      showAlert(i18n.t("dm.callFailedTitle"), i18n.t("dm.callErrGone"));
      return;
    }
    const existing: ParticipantInfo[] = res.existingMembers || call.existingMembers || [];
    setParticipants(existing);
    // Grup aramasi mi: davet bir GRUP aramasina cagriyorsa (gelen davetteki
    // existingMembers dolu, bkz. CallEngineContext.tsx) ya da aramada
    // benden baska birden fazla kisi varsa. Sunucunun kabul yanitindaki
    // liste ARAYANI da icerdigi icin "> 0" her bire bir aramayi grup
    // aramasi sayiyordu (goruntulu aramayi acan taraf izgara goruyordu).
    setIsGroupCallState(call.existingMembers.length > 0 || existing.length > 1);
    // Kamera/mikrofonun GERCEK durumu: on izlemede kapatildiysa kapali baslar.
    const camTrack = cameraTrackRef.current;
    setCameraEnabledState(!!(res.isVideo ?? call.isVideo) && !!camTrack && camTrack.enabled);
    setMicEnabledState(stream.getAudioTracks().every((t) => t.enabled));
    // Simdi aramada zaten olan herkesin teklifini (offer) bekliyoruz - bkz.
    // asagidaki "call:webrtc-offer" dinleyicisi. Teklifi HER ZAMAN aramada
    // ONCE olan taraf gonderir (bkz. dosya basindaki rol aciklamasi).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingCall, resetAll]);

  // Reddedince motor TAMAMEN sifirlanir. Eskiden sadece gelen arama
  // kapatiliyor, faz "ringing-in"de kaliyordu - sonra kimse aranamiyordu.
  const declineCall = useCallback(() => {
    if (!incomingCall) return;
    getSocket().emit("call:decline", { callId: incomingCall.callId });
    resetAll();
  }, [incomingCall, resetAll]);

  const addToCall = useCallback(async (toUserId: string): Promise<boolean> => {
    const callId = callIdRef.current;
    if (!callId) return false;
    const res: any = await new Promise((resolve) => getSocket().emit("call:group-add", { callId, toUserId }, resolve));
    if (!res?.ok) setError(res?.error || "Kisi eklenemedi.");
    return !!res?.ok;
  }, []);

  // Sesli aramayi GERCEKTEN goruntulu aramaya yukseltir - yeni bir kamera
  // track'i alinip TUM aktif peer baglantilarina EKLENIR (addTrack, daha
  // once video YOKTU) ve HER biri icin manuel bir yeniden-teklif (offer)
  // gonderilir ("renegotiation" - karsi tarafin AYNI onOffer dinleyicisi
  // zaten var olan baglantiyi GUNCELLER, yeni bir baglanti ACMAZ).
  // Aramaya KAMERA ekler (sesli aramayi goruntuluye cevirir ya da karsi
  // taraf goruntuye gectikten sonra kendi kamerami acmami saglar): yeni
  // video track'i tum baglantilara eklenir ve yeniden pazarlik yapilir.
  // Karsi taraf goruntuyu alinca kendiliginden goruntulu ekrana gecer
  // (bkz. createPeerForUser ontrack).
  const upgradeToVideo = useCallback(async (): Promise<boolean> => {
    if (cameraTrackRef.current) {
      cameraTrackRef.current.enabled = true;
      setCameraEnabledState(true);
      return true;
    }
    const webrtc = getWebRTCGlobals();
    if (!webrtc || !localStreamRef.current) return false;
    const gen = sessionGenRef.current;
    try {
      const newStream: MediaStream = await webrtc.mediaDevices.getUserMedia({ video: { facingMode: cameraFacing } });
      const videoTrack = newStream.getVideoTracks()[0];
      if (!videoTrack) return false;
      // Izin penceresi acikken arama bittiyse kamerayi hemen birak.
      if (gen !== sessionGenRef.current || !localStreamRef.current) {
        videoTrack.stop();
        return false;
      }
      localStreamRef.current.addTrack(videoTrack);
      cameraTrackRef.current = videoTrack;
      isVideoRef.current = true;
      setIsVideoCallState(true);
      setCameraEnabledState(true);
      const socket = getSocket();
      for (const [userId, pc] of peersRef.current) {
        const sender = pc.addTrack(videoTrack, localStreamRef.current);
        // Bu peer ile anahtar degisimi zaten ses baglantisi kurulurken
        // (onPeerJoined/onOffer) tamamlanmisti - burada sadece YENI video
        // sender'ina AYNI (zaten var olan) anahtari uygulayan sifrelemeyi
        // bagliyoruz, yeniden anahtar degisimine gerek yok.
        attachSenderEncryption(sender, () => peerKeysRef.current.get(userId) ?? null);
        // Karsi taraf da AYNI anda teklif yolladiysa bekle: onun teklifi
        // yanitlaninca bu kisi icin yeniden teklif yollanir (bkz. onOffer).
        if (pc.signalingState !== "stable") {
          pendingRenegRef.current.add(userId);
          continue;
        }
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit("call:webrtc-offer", { callId: callIdRef.current, toUserId: userId, sdp: offer });
      }
      setLocalStream(localStreamRef.current);
      return true;
    } catch {
      if (gen === sessionGenRef.current) showAlert(i18n.t("dm.callFailedTitle"), i18n.t("dm.callErrMedia"));
      return false;
    }
  }, [cameraFacing]);
  const upgradeToVideoRef = useRef(upgradeToVideo);
  upgradeToVideoRef.current = upgradeToVideo;

  // Mikrofonu GERCEKTEN ac/kapat - track.enabled=false olunca karsi taraf
  // GERCEKTEN hicbir ses almaz (sadece ikon degismiyor).
  const setMicEnabled = useCallback((enabled: boolean) => {
    setMicEnabledState(enabled);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = enabled;
    });
  }, []);

  // Kamerayi GERCEKTEN ac/kapat - track.enabled=false olunca karsi taraf
  // GERCEKTEN siyah/durgun bir goruntu alir (kendi "Avatar" yedegimiz zaten
  // bunu dogru yansitir, bkz. VideoCallScreen.tsx renderSelfCameraFeed).
  const setCameraEnabled = useCallback((enabled: boolean) => {
    // Kamera hic acilmadiysa (sesli basladi, karsi taraf goruntuye gecti):
    // acmak icin once kamerayi aramaya EKLEMEK gerekir.
    if (enabled && !cameraTrackRef.current && localStreamRef.current) {
      upgradeToVideoRef.current();
      return;
    }
    setCameraEnabledState(enabled);
    if (cameraTrackRef.current) cameraTrackRef.current.enabled = enabled;
  }, []);

  // Gurultu azaltmayi GERCEK mikrofon track'ine uygular (applyConstraints) -
  // ayri/sahte bir ikinci getUserMedia cagrisi YOK, dogrudan karsi tarafa
  // giden SES bundan etkilenir.
  const setNoiseSuppression = useCallback(async (enabled: boolean) => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (!track?.applyConstraints) return;
    try {
      await track.applyConstraints({ noiseSuppression: enabled, echoCancellation: true, autoGainControl: true });
    } catch {
      // Cihaz/tarayici bu constraint'i desteklemiyor olabilir - sessizce yoksay.
    }
  }, []);

  // On/arka kamera GERCEKTEN degisir: yeni bir getUserMedia ile TAZE bir
  // video track alinip, aktif TUM peer baglantilarinda (ve kendi
  // localStream'imizde) replaceTrack ile degistirilir - yeniden
  // teklif/cevap (renegotiation) GEREKMEZ, ayni "kind" oldugu surece
  // replaceTrack bunu sessizce halleder.
  const flipCamera = useCallback(async () => {
    const webrtc = getWebRTCGlobals();
    if (!webrtc || !localStreamRef.current || isSharingScreen) return;
    const nextFacing = cameraFacing === "user" ? "environment" : "user";
    try {
      const newStream: MediaStream = await webrtc.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
        audio: false,
      });
      const newTrack = newStream.getVideoTracks()[0];
      if (!newTrack) return;
      newTrack.enabled = cameraEnabled;
      const oldTrack = cameraTrackRef.current;
      if (oldTrack) {
        localStreamRef.current.removeTrack(oldTrack);
        oldTrack.stop();
      }
      localStreamRef.current.addTrack(newTrack);
      cameraTrackRef.current = newTrack;
      setCameraFacing(nextFacing);
      peersRef.current.forEach((pc) => {
        const sender = getVideoSender(pc);
        sender?.replaceTrack?.(newTrack);
      });
      // localStream state'i AYNI obje referansi degistigi icin degil, yeni
      // bir render tetiklemek icin yeniden set ediliyor (tuketen taraflar
      // genelde track'leri degil stream'i prop olarak tutuyor).
      setLocalStream(localStreamRef.current);
    } catch {
      // Izin reddedildi/ikinci bir kamera yok - sessizce yoksay.
    }
  }, [cameraFacing, cameraEnabled, isSharingScreen]);

  // GERCEK ekran paylasimi: getDisplayMedia ile alinan video track, TUM
  // aktif peer baglantilarinda kameranin YERINE gecer (replaceTrack) - karsi
  // taraf GERCEKTEN ekranimi gorur. "call:state" ile herkese "ben ekran
  // paylasiyorum" sinyali de gonderilir (bkz. asagidaki call:state
  // dinleyicisi - karsi tarafta screenSharingPeers'i doldurur).
  const startScreenShare = useCallback(async (target: "screen" | "window" = "screen"): Promise<boolean> => {
    const webrtc = getWebRTCGlobals();
    const mediaDevices = (globalThis as any)?.navigator?.mediaDevices;
    if (Platform.OS !== "web" || !mediaDevices?.getDisplayMedia || !webrtc) {
      // Telefonda ekran paylasimi henuz yok: tus sessiz kalmasin, soylesin.
      setError("Ekran paylasimi bu cihazda desteklenmiyor.");
      showAlert(i18n.t("dm.callShareLabel"), i18n.t("dm.callShareUnsupported"));
      return false;
    }
    try {
      const screenStream: MediaStream = await mediaDevices.getDisplayMedia({
        video: { displaySurface: target === "screen" ? "monitor" : "window" },
        audio: false,
      });
      const screenTrack = screenStream.getVideoTracks()[0];
      if (!screenTrack) return false;
      screenTrack.addEventListener("ended", () => {
        // Kullanici tarayicinin KENDI "paylasimi durdur" dugmesine basti -
        // bizim stopScreenShare'imizi cagirip kameraya GERCEKTEN geri don.
        stopScreenShareRef.current?.();
      });
      const oldTrack = localStreamRef.current?.getVideoTracks()[0] || cameraTrackRef.current;
      if (localStreamRef.current && oldTrack) {
        localStreamRef.current.removeTrack(oldTrack);
      }
      localStreamRef.current?.addTrack(screenTrack);
      screenTrackRef.current = screenTrack;
      peersRef.current.forEach((pc) => {
        const sender = getVideoSender(pc);
        sender?.replaceTrack?.(screenTrack);
      });
      setIsSharingScreen(true);
      setLocalStream(localStreamRef.current);
      if (callIdRef.current) getSocket().emit("call:state", { callId: callIdRef.current, sharingScreen: true });
      return true;
    } catch {
      // Kullanici tarayicinin kendi secim penceresinden vazgecti/izin reddetti.
      return false;
    }
  }, []);

  const stopScreenShare = useCallback(() => {
    if (!screenTrackRef.current) return;
    localStreamRef.current?.removeTrack(screenTrackRef.current);
    screenTrackRef.current.stop();
    screenTrackRef.current = null;
    if (cameraTrackRef.current && localStreamRef.current) {
      localStreamRef.current.addTrack(cameraTrackRef.current);
      peersRef.current.forEach((pc) => {
        const sender = getVideoSender(pc);
        sender?.replaceTrack?.(cameraTrackRef.current);
      });
    }
    setIsSharingScreen(false);
    setLocalStream(localStreamRef.current);
    if (callIdRef.current) getSocket().emit("call:state", { callId: callIdRef.current, sharingScreen: false });
  }, []);
  const stopScreenShareRef = useRef(stopScreenShare);
  stopScreenShareRef.current = stopScreenShare;

  // Web: GERCEK ses cikisi cihaz listesi (Bluetooth DAHIL, varsa). Native'de
  // bu liste yok (bkz. setSpeakerRoute - orada basit hoparlor/kulaklik
  // anahtari kullanilir, native'de spesifik Bluetooth cihaz secimi icin
  // isletim sistemi zaten otomatik oncelik veriyor).
  const refreshAudioOutputs = useCallback(async (): Promise<MediaDeviceInfo[]> => {
    const md = (globalThis as any)?.navigator?.mediaDevices;
    if (Platform.OS !== "web" || !md?.enumerateDevices) return [];
    try {
      const devices: MediaDeviceInfo[] = await md.enumerateDevices();
      const outputs = devices.filter((d) => d.kind === "audiooutput");
      setAudioOutputs(outputs);
      return outputs;
    } catch {
      return [];
    }
  }, []);

  const registerMediaElement = useCallback(
    (el: any) => {
      if (!el) return;
      mediaElementsRef.current.add(el);
      if (audioOutputId && el.setSinkId) el.setSinkId(audioOutputId).catch(() => {});
    },
    [audioOutputId]
  );
  const unregisterMediaElement = useCallback((el: any) => {
    mediaElementsRef.current.delete(el);
  }, []);

  const setAudioOutputId = useCallback((id: string) => {
    setAudioOutputIdState(id);
    mediaElementsRef.current.forEach((el) => {
      el.setSinkId?.(id).catch(() => {});
    });
  }, []);

  // Native (telefon): hoparlor <-> kulaklik arasinda GERCEKTEN gecis -
  // expo-audio'nun setAudioModeAsync'i (zaten projede var olan resmi Expo
  // paketi, ekstra native kod GEREKMEZ). allowsRecording:true sart (bkz.
  // expo-audio Audio.types.d.ts shouldRouteThroughEarpiece aciklamasi) -
  // Bluetooth baglıysa isletim sistemi zaten onu ONCELIKLI olarak kullanir,
  // bu anahtar sadece hoparlor/kulaklik (dahili) arasinda secim yapar.
  const setSpeakerRoute = useCallback(async (onSpeaker: boolean) => {
    setSpeakerOnState(onSpeaker);
    if (Platform.OS === "web") return;
    audioModeTouchedRef.current = true;
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { setAudioModeAsync } = require("expo-audio");
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        interruptionMode: "doNotMix",
        shouldRouteThroughEarpiece: !onSpeaker,
      });
    } catch {
      // expo-audio native modulu yuklenemedi (orn. Expo Go) - sessizce yoksay.
    }
  }, []);

  // Kendi mikrofon/kamera durumumu aramadaki herkese bildir: baglaninca,
  // biri katilinca ve her degistiginde.
  useEffect(() => {
    if (phase !== "connected" || !callIdRef.current) return;
    getSocket().emit("call:state", {
      callId: callIdRef.current,
      sharingScreen: isSharingScreen,
      micOn: micEnabled,
      cameraOn: cameraEnabled,
    });
  }, [phase, micEnabled, cameraEnabled, isSharingScreen, participants.length]);

  const endCall = useCallback(() => {
    const callId = callIdRef.current;
    if (callId) {
      getSocket().emit(phase === "ringing-out" ? "call:cancel" : "call:end", { callId });
    }
    resetAll();
  }, [phase, resetAll]);

  useEffect(() => {
    const socket = getSocket();

    function onIncoming(data: IncomingCallInfo) {
      setOutcome(null);
      setIncomingCall(data);
      setPhase("ringing-in");
    }

    // Aramada ZATEN olan taraf olarak: yeni biri katildi - onlara BIZ teklif
    // (offer) gondeririz (bkz. dosya basindaki rol aciklamasi). Bu, orijinal
    // 1'e 1 aramada "karsi taraf kabul etti" anini da KAPSAR (arayan icin
    // callee de boylece "yeni katilan biri" sayilir, ayri bir "accepted"
    // event'ine gerek yok).
    async function onPeerJoined({ userId, name, avatarUrl }: { callId: string; userId: string; name: string; avatarUrl: string | null }) {
      if (!callIdRef.current) return;
      setParticipants((prev) => (prev.some((p) => p.userId === userId) ? prev : [...prev, { userId, name, avatarUrl }]));
      try {
        const stream = await ensureLocalMedia(isVideoRef.current);
        setPhase((p) => (p === "ringing-out" ? "connecting" : p));
        const myKeyPair = await ensureMyKeyPair();
        const pc = createPeerForUser(userId, stream);
        offererForRef.current.add(userId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit("call:webrtc-offer", {
          callId: callIdRef.current,
          toUserId: userId,
          sdp: offer,
          pubKey: myKeyPair?.publicKeyBase64,
        });
      } catch (err: any) {
        setError(err?.message || "Kameraya/mikrofona erisilemedi.");
      }
    }

    function onPeerLeft({ userId }: { callId: string; userId: string }) {
      removePeer(userId);
      setScreenSharingPeers((prev) => {
        if (!prev.has(userId)) return prev;
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
    }

    // Karsi taraf ekran paylasimini ac/kapatti - bkz. dosya basindaki
    // startScreenShare/stopScreenShare (server/src/index.ts call:state).
    function onCallState({
      userId,
      sharingScreen,
      micOn,
      cameraOn,
    }: {
      callId: string;
      userId: string;
      sharingScreen: boolean;
      micOn?: boolean;
      cameraOn?: boolean;
    }) {
      if (typeof micOn === "boolean" || typeof cameraOn === "boolean") {
        setPeerMedia((prev) => ({
          ...prev,
          [userId]: { micOn: micOn ?? prev[userId]?.micOn ?? true, cameraOn: cameraOn ?? prev[userId]?.cameraOn ?? true },
        }));
      }
      setScreenSharingPeers((prev) => {
        const next = new Set(prev);
        if (sharingScreen) next.add(userId);
        else next.delete(userId);
        return next;
      });
    }

    function onDeclined({ callId, userId, reason, ended }: { callId: string; userId?: string; reason?: string; ended?: boolean }) {
      // Baska (eski) bir aramaya ait gec gelen bildirim bu aramayi kapatmasin.
      if (callId && callId !== callIdRef.current) return;
      // Grup aramasinda "decline" SADECE o kisinin katilmadigi anlamina
      // gelir - geri kalan arama devam eder. Arama gercekten bitti mi,
      // sunucu "ended" ile soyler (eskiden "bagli kimse yoksa bitti"
      // saniliyordu: ilk davetli reddedince, digerleri hala calarken
      // aramayi baslatanin ekrani kapaniyordu). Eski sunucu "ended"
      // yollamaz; o zaman eski kural gecerli.
      const callContinues = ended === false || (ended === undefined && peersRef.current.size > 0);
      if (userId && callContinues) {
        removePeer(userId);
        return;
      }
      // Sunucu suresi icinde acilmayan aramayi kendisi bitirir (bkz.
      // server index.ts scheduleRingTimeout). Giden 1'e 1 aramada sonuc
      // arama ekraninda yazar; degilse (grup) eskisi gibi kapanir.
      const shown = finishOutgoingRef.current(reason === "timeout" ? "noAnswer" : "declined");
      if (!shown && reason === "timeout") showAlert(i18n.t("dm.callNoAnswerTitle"), i18n.t("dm.callNoAnswerBody"));
    }
    function onCancelled() {
      resetAll();
    }
    function onEnded() {
      resetAll();
    }

    async function onOffer({
      callId,
      fromUserId,
      sdp,
      pubKey,
    }: {
      callId: string;
      fromUserId: string;
      sdp: any;
      pubKey?: string;
    }) {
      if (callIdRef.current !== callId) return;
      try {
        const stream = await ensureLocalMedia(isVideoRef.current);
        const myKeyPair = await ensureMyKeyPair();
        if (pubKey && myKeyPair) await deriveAndStoreKey(fromUserId, pubKey, myKeyPair);
        let pc = peersRef.current.get(fromUserId);
        if (!pc) pc = createPeerForUser(fromUserId, stream);
        // Iki taraf AYNI anda teklif yolladiysa (ikisi de ayni anda
        // kamerayi acti): baglantiyi ilk kuran tarafin teklifi gecerli
        // sayilir. O taraf gelen teklifi yok sayar; diger taraf kendi
        // teklifini geri alir, gelene yanit verir ve sonra kendi
        // degisikligi icin yeniden teklif yollar.
        if (pc.signalingState === "have-local-offer") {
          if (offererForRef.current.has(fromUserId)) return;
          await pc.setLocalDescription({ type: "rollback" });
          pendingRenegRef.current.add(fromUserId);
        }
        await pc.setRemoteDescription(sdp);
        remoteDescSetRef.current.add(fromUserId);
        await flushPendingIce(fromUserId, pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("call:webrtc-answer", {
          callId,
          toUserId: fromUserId,
          sdp: answer,
          pubKey: myKeyPair?.publicKeyBase64,
        });
        setPhase((p) => (p === "connecting" || p === "ringing-in" ? "connecting" : p));
        // Ertelenmis bir degisikligim varsa (bkz. yukarisi) simdi yolla.
        if (pendingRenegRef.current.delete(fromUserId)) {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit("call:webrtc-offer", { callId, toUserId: fromUserId, sdp: offer });
        }
      } catch (err: any) {
        setError(err?.message || "Kameraya/mikrofona erisilemedi.");
      }
    }

    async function onAnswer({
      callId,
      fromUserId,
      sdp,
      pubKey,
    }: {
      callId: string;
      fromUserId: string;
      sdp: any;
      pubKey?: string;
    }) {
      if (callIdRef.current !== callId) return;
      const pc = peersRef.current.get(fromUserId);
      if (!pc) return;
      if (pubKey && myKeyPairRef.current) await deriveAndStoreKey(fromUserId, pubKey, myKeyPairRef.current);
      await pc.setRemoteDescription(sdp);
      remoteDescSetRef.current.add(fromUserId);
      await flushPendingIce(fromUserId, pc);
    }

    async function onIce({ callId, fromUserId, candidate }: { callId: string; fromUserId: string; candidate: any }) {
      if (callIdRef.current !== callId) return;
      const pc = peersRef.current.get(fromUserId);
      if (!pc || !remoteDescSetRef.current.has(fromUserId)) {
        const queue = pendingIceRef.current.get(fromUserId) || [];
        queue.push(candidate);
        pendingIceRef.current.set(fromUserId, queue);
        return;
      }
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        // gecersiz/eski bir aday - gormezden gel
      }
    }

    socket.on("call:incoming", onIncoming);
    socket.on("call:peer-joined", onPeerJoined);
    socket.on("call:peer-left", onPeerLeft);
    socket.on("call:declined", onDeclined);
    socket.on("call:cancelled", onCancelled);
    socket.on("call:ended", onEnded);
    socket.on("call:webrtc-offer", onOffer);
    socket.on("call:webrtc-answer", onAnswer);
    socket.on("call:webrtc-ice", onIce);
    socket.on("call:state", onCallState);
    // Karsi tarafin sunucu baglantisi koptu / geri geldi.
    function onPeerReconnecting({ userId }: { callId: string; userId: string }) {
      markPeerLost(userId, false);
    }
    function onPeerRejoined({ userId }: { callId: string; userId: string }) {
      // Sadece sunucu baglantisi kopup geldiyse ses/goruntu yolu hic
      // bozulmamis olabilir - o zaman "yeniden baglaniyor" hemen kalkar.
      if (peersRef.current.get(userId)?.connectionState === "connected") markPeerBack(userId);
      else restartIceFor(userId);
    }
    socket.on("call:peer-reconnecting", onPeerReconnecting);
    socket.on("call:peer-rejoined", onPeerRejoined);
    // KENDI sunucu baglantim kopup geri geldi (Wi-Fi <-> mobil veri gecisi
    // gibi): aramadaysam sunucuya "hala buradayim" de ve ses/goruntu
    // yollarini yeniden kur. Sunucu aramayi artik tanimiyorsa (cok gec
    // kalindi) arama kapatilir ve nedeni soylenir.
    const offReconnected = onReconnected(() => {
      const callId = callIdRef.current;
      if (!callId || peersRef.current.size === 0) return;
      const gen = sessionGenRef.current;
      socket.timeout(6000).emit("call:rejoin", { callId }, (err: unknown, res?: { ok?: boolean }) => {
        if (gen !== sessionGenRef.current) return;
        if (err || !res?.ok) {
          resetAll();
          showAlert(i18n.t("dm.callLostTitle"), i18n.t("dm.callLostBody"));
          return;
        }
        peersRef.current.forEach((_pc, userId) => restartIceFor(userId));
      });
    });
    return () => {
      offReconnected();
      socket.off("call:peer-reconnecting", onPeerReconnecting);
      socket.off("call:peer-rejoined", onPeerRejoined);
      socket.off("call:incoming", onIncoming);
      socket.off("call:peer-joined", onPeerJoined);
      socket.off("call:peer-left", onPeerLeft);
      socket.off("call:declined", onDeclined);
      socket.off("call:cancelled", onCancelled);
      socket.off("call:ended", onEnded);
      socket.off("call:webrtc-offer", onOffer);
      socket.off("call:webrtc-answer", onAnswer);
      socket.off("call:webrtc-ice", onIce);
      socket.off("call:state", onCallState);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetAll]);

  return {
    incomingCall,
    phase,
    isVideoCall,
    isGroupCall,
    elapsedSeconds,
    localStream,
    participants,
    remoteStreams,
    error,
    startCall,
    acceptCall,
    declineCall,
    startIncomingPreview,
    peerMedia,
    reconnecting,
    ringDelivered,
    outcome,
    dismissOutcome,
    addToCall,
    endCall,
    upgradeToVideo,
    connectionQuality,
    // GERCEK uctan uca sifreleme (bkz. utils/callEncryption.ts) - otomatik
    // calisir, kullaniciya dogrulatilacak bir kod GOSTERMEZ.
    e2eeSupported,
    // Gercek yerel kontroller:
    micEnabled,
    setMicEnabled,
    cameraEnabled,
    setCameraEnabled,
    cameraFacing,
    flipCamera,
    setNoiseSuppression,
    isSharingScreen,
    startScreenShare,
    stopScreenShare,
    screenSharingPeers,
    // Ses cikisi:
    audioOutputs,
    audioOutputId,
    refreshAudioOutputs,
    setAudioOutputId,
    speakerOn,
    setSpeakerRoute,
    registerMediaElement,
    unregisterMediaElement,
  };
}

// VideoCallScreen/VoiceCallScreen'in "realCall" prop'u icin ortak tip -
// RootNavigator.tsx engine'in TAMAMINI buraya verir, boylece her yeni
// kontrol eklendiginde prop arayuzunu tekrar tekrar genisletmek gerekmez.
export type CallEngineApi = ReturnType<typeof useCallEngine>;

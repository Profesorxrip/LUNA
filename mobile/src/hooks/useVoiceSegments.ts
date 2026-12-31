import { useRef, useState } from "react";
import { Platform } from "react-native";
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from "expo-audio";
import { File, Paths } from "expo-file-system";
import { mergeM4aBytes } from "../utils/m4aMerge";

/** Sesli mesaj kaydinda "duraklat -> dinle -> devam et" (kisi, grup ve oda
 * ekranlarinin ortak parcasi).
 *
 * Telefon, kayit SURERKEN ses dosyasini calamaz. Bu yuzden duraklatinca kayit
 * dosyasi KAPATILIR (bir "parca" olur), "devam et" yeni bir parcaya kaydeder.
 * Dinlerken ve gonderirken parcalar tek dosyada birlestirilir (bkz.
 * utils/m4aMerge.ts - ses yeniden kodlanmaz).
 *
 * Hic duraklatilmayan kayitta tek parca vardir ve dosyaya DOKUNULMAZ; yani
 * siradan sesli mesajin yolu eskisiyle aynidir. */

export interface VoicePart {
  uri: string;
  durationMs: number;
}

interface RecorderLike {
  uri: string | null;
  stop: () => Promise<void>;
  prepareToRecordAsync: () => Promise<void>;
  record: () => void;
}

function tempName(tag: string): string {
  return `luna-ses-${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}.m4a`;
}

/** Kaydedicinin dosyasini kendi gecici dosyamiza kopyalar: sonraki parca ayni
 * yola yazilsa bile onceki parca kaybolmaz. */
async function keepCopy(uri: string): Promise<string> {
  if (Platform.OS === "web") return uri;
  try {
    const dest = new File(Paths.cache, tempName("parca"));
    await new File(uri).copy(dest);
    return dest.uri;
  } catch {
    return uri;
  }
}

async function mergeParts(parts: VoicePart[]): Promise<string> {
  if (parts.length === 1) return parts[0].uri;
  if (Platform.OS === "web") throw new Error("web'de birlestirme yok");
  const bytes: Uint8Array[] = [];
  for (const p of parts) bytes.push(await new File(p.uri).bytes());
  const merged = mergeM4aBytes(bytes);
  const out = new File(Paths.cache, tempName("tam"));
  out.create({ overwrite: true });
  await out.write(merged);
  return out.uri;
}

export function useVoiceSegments(recorder: RecorderLike) {
  const partsRef = useRef<VoicePart[]>([]);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const [baseMs, setBaseMs] = useState(0);
  // "Devam et"ten hemen sonra kaydedicinin bildirdigi sure bir an ESKI parcanin
  // suresi olarak kalabilir; o an sayac ziplamasin diye yok sayilir.
  const staleRef = useRef<{ ms: number; until: number } | null>(null);
  const mergedRef = useRef<{ count: number; uri: string } | null>(null);
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [previewBusy, setPreviewBusy] = useState(false);

  function stopPreview() {
    try {
      if (player.playing) player.pause();
    } catch {}
  }

  async function closePart(liveMs: number) {
    try {
      await recorder.stop();
    } catch {}
    const uri = recorder.uri;
    if (!uri || liveMs <= 0) return;
    const kept = await keepCopy(uri);
    partsRef.current.push({ uri: kept, durationMs: liveMs });
    setBaseMs((v) => v + liveMs);
  }

  function clear() {
    partsRef.current = [];
    mergedRef.current = null;
    staleRef.current = null;
    pausedRef.current = false;
    setPaused(false);
    setBaseMs(0);
  }

  return {
    paused,
    /** Dinleme su an caliyor mu. */
    previewPlaying: status.playing,
    previewBusy,
    /** Tarayicida parcalar birlestirilemez; "Dinle" yalnizca telefonda. */
    canPreview: Platform.OS !== "web",

    /** Yeni bir kayit baslarken. */
    begin() {
      stopPreview();
      clear();
    },

    /** Ekranda gosterilecek toplam sure. */
    totalMs(liveMs: number): number {
      if (pausedRef.current) return baseMs;
      const stale = staleRef.current;
      if (stale) {
        if (liveMs >= stale.ms && Date.now() < stale.until) return baseMs;
        staleRef.current = null;
      }
      return baseMs + liveMs;
    },

    async pause(liveMs: number) {
      if (pausedRef.current) return;
      pausedRef.current = true;
      staleRef.current = { ms: liveMs, until: 0 };
      await closePart(liveMs);
      setPaused(true);
    },

    async resume() {
      if (!pausedRef.current) return;
      stopPreview();
      try {
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
      } catch {
        return; // kayit baslatilamadi: duraklatilmis halde kalir
      }
      if (staleRef.current) staleRef.current.until = Date.now() + 700;
      pausedRef.current = false;
      setPaused(false);
    },

    /** Duraklatilmisken o ana kadarki kaydi calar / durdurur. */
    async togglePreview() {
      if (!pausedRef.current || previewBusy) return;
      if (player.playing) return stopPreview();
      const parts = partsRef.current;
      if (parts.length === 0) return;
      setPreviewBusy(true);
      try {
        let uri = mergedRef.current && mergedRef.current.count === parts.length ? mergedRef.current.uri : null;
        if (!uri) {
          uri = await mergeParts(parts);
          mergedRef.current = { count: parts.length, uri };
          // Kayit kipinde ses kulaklik hoparlorune gidebilir; dinlerken normal kip.
          await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
          player.replace(uri);
        } else {
          await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
          await player.seekTo(0).catch(() => {});
        }
        player.play();
      } catch {
        // Birlestirilemedi: sessizce vazgec (kayit ve gonderme etkilenmez).
      } finally {
        setPreviewBusy(false);
      }
    },

    /** Kaydi bitirir ve gonderilecek dosya(lar)i verir. Normalde TEK dosya;
     * parcalar birlestirilemezse sirayla ayri ayri doner. */
    async finish(liveMs: number): Promise<VoicePart[]> {
      stopPreview();
      if (!pausedRef.current) await closePart(liveMs);
      const parts = partsRef.current;
      clear();
      if (parts.length <= 1) return parts;
      const total = parts.reduce((sum, p) => sum + p.durationMs, 0);
      try {
        return [{ uri: await mergeParts(parts), durationMs: total }];
      } catch {
        return parts;
      }
    },

    /** Kaydi tamamen siler. */
    async cancel() {
      stopPreview();
      if (!pausedRef.current) {
        try {
          await recorder.stop();
        } catch {}
      }
      clear();
    },
  };
}

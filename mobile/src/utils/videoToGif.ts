import { Platform } from "react-native";
import { supabase } from "../services/supabase";
import { SERVER_URL } from "../services/socket";

/** Video onizlemesindeki "GIF" dugmesi - videoyu GERCEK bir .gif dosyasina
 * cevirir. Telefonda video baytlarini isleyen bir kutuphane olmadigi icin
 * is ikiye bolunur: burada videodan kucuk kareler cikarilir (native:
 * expo-video-thumbnails + expo-image-manipulator, web: <video>+<canvas>),
 * sunucu bu karelerden .gif dosyasini uretip gonderenin chat-media
 * klasorune yukler ve adresini dondurur (bkz. server/src/gifEncoder.ts). */

const FRAME_STEP_MS = 125; // saniyede 8 kare
const MAX_FRAMES = 48; // en fazla 6 saniyelik bolum
const MAX_SIDE = 320;

/** Bir GIF'e sigan en uzun video bolumu (saniye) - arayuzde bilgi icin. */
export const GIF_MAX_SECONDS = (MAX_FRAMES * FRAME_STEP_MS) / 1000;

export interface VideoToGifOptions {
  trimStartMs: number;
  trimEndMs: number;
  speed: number;
  rotationDeg: number;
  cropRegion: { x: number; y: number; width: number; height: number } | null;
  /** Secili bolumun TAMAMI GIF olsun (emoji panelinden "GIF olustur"):
   * bolum 6 saniyeden uzunsa kareler seyreltilir (kesilip atilmaz). */
  wholeSelection?: boolean;
}

/** wholeSelection icin en fazla kare (sunucu siniri 64). */
const MAX_FRAMES_WHOLE = 60;

async function nativeFrames(uri: string, times: number[], onFrame: (done: number) => void): Promise<string[]> {
  const VideoThumbnails = await import("expo-video-thumbnails");
  const ImageManipulator = await import("expo-image-manipulator");
  const out: string[] = [];
  for (let i = 0; i < times.length; i++) {
    const thumb = await VideoThumbnails.getThumbnailAsync(uri, { time: times[i], quality: 0.7 });
    const landscape = thumb.width >= thumb.height;
    const needsResize = Math.max(thumb.width, thumb.height) > MAX_SIDE;
    const small = await ImageManipulator.manipulateAsync(
      thumb.uri,
      needsResize ? [{ resize: landscape ? { width: MAX_SIDE } : { height: MAX_SIDE } }] : [],
      { base64: true, compress: 0.6, format: ImageManipulator.SaveFormat.JPEG }
    );
    if (!small.base64) throw new Error("frame");
    out.push(small.base64);
    onFrame(i + 1);
  }
  return out;
}

function webFrames(uri: string, times: number[], onFrame: (done: number) => void): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.src = uri;
    video.muted = true;
    video.playsInline = true;
    const canvas = document.createElement("canvas");
    const out: string[] = [];
    let i = 0;
    const safety = setTimeout(() => reject(new Error("timeout")), 30000);
    const seekNext = () => {
      if (i >= times.length) {
        clearTimeout(safety);
        resolve(out);
        return;
      }
      video.currentTime = times[i] / 1000;
    };
    video.addEventListener("loadedmetadata", () => {
      const w = video.videoWidth || 320;
      const h = video.videoHeight || 180;
      const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
      canvas.width = Math.max(2, Math.round(w * scale));
      canvas.height = Math.max(2, Math.round(h * scale));
      seekNext();
    });
    video.addEventListener("seeked", () => {
      try {
        canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
        out.push(canvas.toDataURL("image/jpeg", 0.6));
      } catch (err) {
        clearTimeout(safety);
        reject(err);
        return;
      }
      i++;
      onFrame(i);
      seekNext();
    });
    video.addEventListener("error", () => {
      clearTimeout(safety);
      reject(new Error("video"));
    });
  });
}

/** Videonun secili bolumunu gercek bir GIF'e cevirir, yuklenen .gif
 * dosyasinin herkese acik adresini dondurur. onProgress 0-100. */
export async function videoToGif(uri: string, opts: VideoToGifOptions, onProgress: (pct: number) => void): Promise<string> {
  const start = Math.max(0, opts.trimStartMs);
  const end = Math.max(start + FRAME_STEP_MS, opts.trimEndMs);
  const maxFrames = opts.wholeSelection ? MAX_FRAMES_WHOLE : MAX_FRAMES;
  const count = Math.max(2, Math.min(maxFrames, Math.floor((end - start) / FRAME_STEP_MS) + 1));
  // Kareler arasi sure: normalde 125 ms; bolumun tamami isteniyor ve kare
  // siniri doluyorsa bolum kare sayisina esit bolunur.
  const stepMs = opts.wholeSelection ? Math.max(FRAME_STEP_MS, (end - start) / count) : FRAME_STEP_MS;
  const times: number[] = [];
  // Son kare videonun tam bitisine denk gelirse bazi cihazlar kare
  // veremiyor - bitisten biraz once durulur.
  for (let i = 0; i < count; i++) times.push(Math.round(Math.min(start + i * stepMs, Math.max(start, end - 40))));
  const onFrame = (done: number) => onProgress(Math.round((done / count) * 70));
  const frames = Platform.OS === "web" ? await webFrames(uri, times, onFrame) : await nativeFrames(uri, times, onFrame);

  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("no_session");
  onProgress(75);
  const res = await fetch(`${SERVER_URL}/gif/encode`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      frames,
      delayMs: Math.max(20, Math.round(stepMs / (opts.speed > 0 ? opts.speed : 1))),
      crop: opts.cropRegion,
      rotationDeg: ((Math.round(opts.rotationDeg / 90) * 90) % 360 + 360) % 360,
    }),
  });
  const json: any = await res.json().catch(() => null);
  if (!res.ok || !json?.ok || !json.url) throw new Error(json?.error || "gif");
  onProgress(100);
  return json.url as string;
}

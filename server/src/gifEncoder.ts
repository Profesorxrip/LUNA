import { Jimp } from "jimp";
// gifwrap, jimp'in KENDI GIF destegi icin kullandigi kutuphane (jimp ile
// birlikte gelir - ayrica bir paket eklenmedi).
import { GifFrame, GifUtil, GifCodec, BitmapImage } from "gifwrap";

/** Video onizlemesindeki "GIF" dugmesi - telefon videodan kareleri cikarip
 * (kucuk JPEG'ler) buraya yollar, burada GERCEK bir .gif dosyasi uretilir.
 * Telefonda video baytlarini isleyen bir kutuphane olmadigi icin gif'i
 * telefonun kendisi uretemiyor; kareleri cikarmak ise mumkun. */

export const GIF_MAX_FRAMES = 64;
const GIF_MAX_SIDE = 320;
const FRAME_MAX_BYTES = 400 * 1024;

export interface GifCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GifEncodeInput {
  /** JPEG/PNG kareler - base64 (basinda "data:...;base64," olabilir). */
  frames: string[];
  /** Iki kare arasi sure (ms) - hiz ayari telefonda bu sureye yansitilir. */
  delayMs: number;
  /** 0-1 arasi oranlarla kirpma (videonun DONDURULMEMIS haline gore). */
  crop?: GifCrop | null;
  /** Saat yonunde 0/90/180/270. */
  rotationDeg?: number;
}

function isUnit(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;
}

export function isValidGifInput(body: any): body is GifEncodeInput {
  if (!body || typeof body !== "object") return false;
  if (!Array.isArray(body.frames) || body.frames.length < 2 || body.frames.length > GIF_MAX_FRAMES) return false;
  for (const f of body.frames) {
    if (typeof f !== "string" || f.length < 100 || f.length > FRAME_MAX_BYTES * 1.4) return false;
  }
  if (typeof body.delayMs !== "number" || !Number.isFinite(body.delayMs) || body.delayMs < 20 || body.delayMs > 2000) return false;
  if (body.rotationDeg !== undefined && ![0, 90, 180, 270].includes(body.rotationDeg)) return false;
  if (body.crop !== undefined && body.crop !== null) {
    const c = body.crop;
    if (!c || !isUnit(c.x) || !isUnit(c.y) || !isUnit(c.width) || !isUnit(c.height)) return false;
    if (c.width < 0.02 || c.height < 0.02) return false;
  }
  return true;
}

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

/** Kareleri tek bir GIF dosyasina cevirir. Kareler arasinda siraya geri
 * doner (setImmediate) - boylece cevirme surerken oda/mesaj trafigi
 * tamamen durmaz. Bozuk kare gelirse hata firlatir. */
export async function encodeGif(input: GifEncodeInput): Promise<Buffer> {
  const delayCentisecs = Math.max(2, Math.round(input.delayMs / 10));
  const frames: GifFrame[] = [];
  let outW = 0;
  let outH = 0;
  for (const raw of input.frames) {
    const comma = raw.startsWith("data:") ? raw.indexOf(",") : -1;
    const buffer = Buffer.from(comma >= 0 ? raw.slice(comma + 1) : raw, "base64");
    if (buffer.length > FRAME_MAX_BYTES) throw new Error("frame_too_large");
    const image = await Jimp.read(buffer);
    if (input.crop) {
      const w = image.bitmap.width;
      const h = image.bitmap.height;
      const x = Math.min(w - 1, Math.max(0, Math.round(input.crop.x * w)));
      const y = Math.min(h - 1, Math.max(0, Math.round(input.crop.y * h)));
      const cw = Math.max(1, Math.min(w - x, Math.round(input.crop.width * w)));
      const ch = Math.max(1, Math.min(h - y, Math.round(input.crop.height * h)));
      image.crop({ x, y, w: cw, h: ch });
    }
    // jimp saat yonunun TERSINE dondurur, uygulamadaki dondurme saat yonunde.
    if (input.rotationDeg) image.rotate(-input.rotationDeg);
    if (!outW) {
      const scale = Math.min(1, GIF_MAX_SIDE / Math.max(image.bitmap.width, image.bitmap.height));
      outW = Math.max(2, Math.round(image.bitmap.width * scale));
      outH = Math.max(2, Math.round(image.bitmap.height * scale));
    }
    // Butun kareler AYNI boyutta olmali (gif tek bir tuval boyutu tasir).
    if (image.bitmap.width !== outW || image.bitmap.height !== outH) image.resize({ w: outW, h: outH });
    const frame = new GifFrame(new BitmapImage(image.bitmap as any), { delayCentisecs });
    // Gif en fazla 256 renk tasir - her kare kendi paletine indirgenir.
    GifUtil.quantizeDekker(frame, 256);
    frames.push(frame);
    await tick();
  }
  const gif = await new GifCodec().encodeGif(frames, { loops: 0 });
  return gif.buffer;
}

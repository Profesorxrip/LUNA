import type * as TF from "@tensorflow/tfjs";
import type * as NSFW from "nsfwjs";
import { Jimp } from "jimp";

// Model ve TensorFlow yuzlerce MB bellek ister. Kucuk bellekli sunucularda
// (orn. Render'in ucretsiz 512 MB'lik plani) sunucu daha acilirken "bellek
// doldu" hatasiyla cokuyordu. Bu yuzden:
//  - kutuphaneler ancak GERCEKTEN gerekince yuklenir (asagida require),
//  - NSFW_DETECTION=off ise, ya da Render'da calisiliyor ve NSFW_DETECTION=on
//    denmemisse otomatik tespit KAPALIDIR (fotograflar isaretlenmeden gider -
//    tespit hata verdiginde zaten olan davranis).
const NSFW_SETTING = (process.env.NSFW_DETECTION || "").toLowerCase();
export const NSFW_ENABLED = NSFW_SETTING === "on" || (NSFW_SETTING !== "off" && !process.env.RENDER);
let tf: typeof TF;

// Sohbette paylasilan fotograflarin "+18 icerik" isaretini artik kullanici
// MANUEL koymuyor - nsfwjs (MobileNetV2) ile OTOMATIK tespit ediliyor.
// Model agirliklari pakete GOMULU (base64) - calisma aninda INTERNETE
// IHTIYAC YOK, baska hicbir servise resim gonderilmiyor.
let modelPromise: Promise<NSFW.NSFWJS> | null = null;
function getModel(): Promise<NSFW.NSFWJS> {
  if (!modelPromise) {
    modelPromise = (async () => {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      tf = require("@tensorflow/tfjs");
      require("@tensorflow/tfjs-backend-cpu");
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const nsfwjs: typeof NSFW = require("nsfwjs");
      await tf.setBackend("cpu");
      await tf.ready();
      return nsfwjs.load();
    })();
  }
  return modelPromise;
}

// nsfwjs 5 sinif dondurur: Drawing, Hentai, Neutral, Porn, Sexy - sadece
// acik sekilde pornografik/hentai iceriği +18 sayiyoruz, "Sexy" (orn. mayo/
// ic camasiri) cok fazla YANLIS POZITIF uretiyor, bu yuzden dahil etmiyoruz.
const ADULT_CLASSES = new Set(["Porn", "Hentai"]);
const ADULT_THRESHOLD = 0.7;

// Sunucu baslarken modeli ONCEDEN yukler - ilk fotografi gonderen kisinin
// birkaç saniye beklemesini onlemek icin (bkz. index.ts baslangic).
export function warmUpNsfwModel(): void {
  if (!NSFW_ENABLED) {
    console.log("+18 otomatik tespiti KAPALI (kucuk bellekli sunucu). Acmak icin NSFW_DETECTION=on");
    return;
  }
  getModel().catch((err) => console.error("nsfw model yuklenemedi:", err));
}

// Verilen resim buffer'inin +18 icerik olup olmadigini dondurur. Herhangi
// bir hata durumunda (bozuk resim, model hatasi vb.) GUVENLI TARAFTA kalip
// false donuyoruz - yani otomatik tespit basarisiz olursa fotograf +18
// ISARETLENMEDEN gonderilir (eski manuel anahtarin varsayilani da buydu).
export async function isImageAdult(buffer: Buffer): Promise<boolean> {
  if (!NSFW_ENABLED) return false;
  try {
    // Model once yuklenir ki "tf" hazir olsun.
    const model = await getModel();
    const image = await Jimp.read(buffer);
    image.resize({ w: 224, h: 224 });
    const { data, width, height } = image.bitmap;
    const pixels = new Int32Array(width * height * 3);
    let j = 0;
    for (let i = 0; i < data.length; i += 4) {
      pixels[j++] = data[i];
      pixels[j++] = data[i + 1];
      pixels[j++] = data[i + 2];
    }
    const tensor = tf.tensor3d(pixels, [height, width, 3], "int32");
    try {
      const predictions = await model.classify(tensor);
      return predictions.some((p) => ADULT_CLASSES.has(p.className) && p.probability >= ADULT_THRESHOLD);
    } finally {
      tensor.dispose();
    }
  } catch (err) {
    console.error("nsfw tespiti basarisiz, +18 isaretlenmeden gonderiliyor:", err);
    return false;
  }
}

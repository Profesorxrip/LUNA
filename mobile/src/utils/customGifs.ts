import AsyncStorage from "@react-native-async-storage/async-storage";

export interface CustomGif {
  id: string;
  // customStickers.ts ile AYNI mantik: chat-media bucket'indan donen
  // GERCEK public URL (bkz. DMScreen createGif) - yerel degil, karsi taraf
  // da gorebilsin diye.
  url: string;
}

const STORAGE_KEY = "luna:customGifs";

/** "Kendi GIF'ini ekle" ile eklenen kisisel GIF'ler - customStickers.ts ile
 * AYNI AsyncStorage deseni, ama ayri bir anahtar/liste (cikartma ve gif
 * sekmelerinde ayri gosterilsinler diye). */
export async function getCustomGifs(): Promise<CustomGif[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as CustomGif[]) : [];
  } catch {
    return [];
  }
}

export async function addCustomGif(url: string): Promise<CustomGif[]> {
  const existing = await getCustomGifs();
  const next = [{ id: `custom-gif-${Date.now()}`, url }, ...existing];
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // yoksay - yerel onbellek, kritik degil
  }
  return next;
}

/** Videodan GIF olusturulurken izin verilen en uzun video (saniye). */
export const GIF_MAX_VIDEO_SECONDS = 15;

const GIF_VIDEO_EXTENSIONS = ["mp4", "mov", "m4v", "webm"];

function urlExtension(url: string): string {
  return url.split("?")[0].split("#")[0].split(".").pop()?.toLowerCase() ?? "";
}

/** Bu GIF adresi aslinda (videodan olusturulmus) kisa bir klip mi? */
export function isGifVideoUrl(url: string): boolean {
  return GIF_VIDEO_EXTENSIONS.includes(urlExtension(url));
}

/** Yuklenecek GIF dosyasinin uzantisi ve turu. Video ise uzanti HER ZAMAN
 * bir video uzantisi olur ki gosterirken (isGifVideoUrl) taninabilsin. */
export function gifUploadInfo(uri: string, isVideo: boolean): { ext: string; contentType: string } {
  const ext = urlExtension(uri);
  if (isVideo) {
    const videoExt = GIF_VIDEO_EXTENSIONS.includes(ext) ? ext : "mp4";
    return { ext: videoExt, contentType: videoExt === "mov" ? "video/quicktime" : videoExt === "webm" ? "video/webm" : "video/mp4" };
  }
  return { ext: /^[a-z0-9]{2,5}$/.test(ext) ? ext : "gif", contentType: "image/gif" };
}

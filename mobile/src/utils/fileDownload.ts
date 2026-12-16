import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

/** Dosya adini cihazda guvenle kullanilabilecek hale getirir. */
function safeName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim();
  return cleaned.slice(-80) || "dosya";
}

/** Dosyayi cihazin gecici klasorune indirir, ilerlemeyi (0-1) bildirir ve
 * indirilen dosyanin yerel adresini dondurur. Toplam boyut bilinmiyorsa
 * onProgress(null) cagrilir (gosterge "belirsiz" doner).
 *
 * Dosya KENDI adiyla kaydedilir - aksi halde acildigi uygulamada depodaki
 * rastgele ad gorunurdu. Web'de indirme tarayiciya birakilir (yerel adres
 * olarak dosyanin kendi adresi doner). */
export async function downloadFile(uri: string, fileName: string | null | undefined, onProgress?: (fraction: number | null) => void): Promise<string> {
  if (Platform.OS === "web") {
    onProgress?.(null);
    // Kisa bir bekleme: animasyon gorunsun, tarayici zaten kendi indirir.
    await new Promise((resolve) => setTimeout(resolve, 700));
    onProgress?.(1);
    return uri;
  }
  const urlName = decodeURIComponent(uri.split("?")[0].split("/").pop() || "");
  const name = safeName(fileName || urlName);
  onProgress?.(null);
  try {
    // Ilerleme bilgisi sadece eski (legacy) indirme yolunda var.
    const Legacy = await import("expo-file-system/legacy");
    const target = `${Legacy.cacheDirectory}${Date.now()}-${name}`;
    const task = Legacy.createDownloadResumable(uri, target, {}, (p) => {
      if (p.totalBytesExpectedToWrite > 0) onProgress?.(Math.min(1, p.totalBytesWritten / p.totalBytesExpectedToWrite));
    });
    const result = await task.downloadAsync();
    if (!result || (result.status && result.status >= 400)) throw new Error("download");
    onProgress?.(1);
    return result.uri;
  } catch {
    const downloaded = await File.downloadFileAsync(uri, Paths.cache);
    onProgress?.(1);
    return downloaded.uri;
  }
}

/** Indirilmis dosyayi, onu acabilecek/kaydedebilecek uygulamalarin
 * listesiyle (sistemin kendi "birlikte ac / paylas" sayfasi) acar. Web'de
 * yeni sekmede acar. */
export async function openDownloadedFile(localUri: string, mimeType?: string | null): Promise<void> {
  if (Platform.OS === "web") {
    window.open(localUri, "_blank");
    return;
  }
  if (Platform.OS === "android") {
    // Android: dogrudan "birlikte ac" listesi (dosyayi acabilen uygulamalar).
    // Acabilen uygulama yoksa asagidaki paylas sayfasina dusulur.
    try {
      const Legacy = await import("expo-file-system/legacy");
      const IntentLauncher = await import("expo-intent-launcher");
      const contentUri = await Legacy.getContentUriAsync(localUri);
      await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
        data: contentUri,
        type: mimeType || "*/*",
        flags: 1, // FLAG_GRANT_READ_URI_PERMISSION - acan uygulama dosyayi okuyabilsin
      });
      return;
    } catch {
      // yoksay - paylas sayfasi denenir
    }
  }
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(localUri, { mimeType: mimeType || undefined });
  }
}

/** Indir + ac, tek adimda (ilerleme gostermeyen yerler icin). */
export async function downloadOrShareFile(uri: string, mimeType?: string | null): Promise<void> {
  const local = await downloadFile(uri, null);
  await openDownloadedFile(local, mimeType);
}

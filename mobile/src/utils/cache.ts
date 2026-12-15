import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";

function sizeOf(item: Directory | File): number {
  try {
    if (item instanceof Directory) return item.list().reduce((sum, child) => sum + sizeOf(child), 0);
    return item.size ?? 0;
  } catch {
    return 0;
  }
}

/** Telefondaki GECICI dosyalarin (indirilen dosyalar, cekilen/kaydedilen
 * gecici foto-video-ses, disa aktarilan veri dosyasi) toplam boyutu - bayt.
 * Web'de uygulamanin kendi gecici klasoru yoktur, 0 doner. */
export function getCacheSizeBytes(): number {
  if (Platform.OS === "web") return 0;
  return sizeOf(Paths.cache);
}

/** Gecici klasordeki her seyi siler ve kac bayt bosaldigini doner. Hesap,
 * mesajlar, ayarlar ve sunucudaki dosyalar ETKILENMEZ - sadece telefondaki
 * gecici kopyalar gider (gerekirse tekrar indirilir). */
export function clearAppCache(): number {
  if (Platform.OS === "web") return 0;
  let freed = 0;
  let items: (Directory | File)[] = [];
  try {
    items = Paths.cache.list();
  } catch {
    return 0;
  }
  for (const item of items) {
    const size = sizeOf(item);
    try {
      item.delete();
      freed += size;
    } catch {
      // kullanimda olan dosya (ornegin o an oynayan video) - atla
    }
  }
  return freed;
}

/** 1536 -> "1,5 KB", 5242880 -> "5 MB" gibi kisa gosterim. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const rounded = value >= 10 ? Math.round(value).toString() : (Math.round(value * 10) / 10).toString().replace(".", ",");
  return `${rounded} ${units[unit]}`;
}

import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "data_saver";

let cached: boolean | null = null;

/** Ayarlar ekranindaki "Veri Tasarrufu" - cihaz bazli bir tercih oldugu
 * icin AsyncStorage'da tutuluyor (audioSettings.ts ile AYNI desen). Acikken
 * odadaki video dusuk kalitede (360p) baslar (bkz. RoomScreen.tsx
 * videoQuality) - kullanici Video Ayarlari'ndan o video icin yine
 * yukseltebilir. */
export const DATA_SAVER_QUALITY = "medium"; // YouTube "medium" = 360p (bkz. VideoSettingsSheet.tsx)

export async function isDataSaverEnabled(): Promise<boolean> {
  if (cached !== null) return cached;
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  cached = stored === "1";
  return cached;
}

export async function setDataSaverEnabled(enabled: boolean): Promise<void> {
  cached = enabled;
  await AsyncStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
}

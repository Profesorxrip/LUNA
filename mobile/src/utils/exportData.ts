import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { getSocket } from "../services/socket";

export interface ExportResult {
  ok: boolean;
  error?: string;
  // Web'de dosya dogrudan indirilir (paylasim sayfasi yok) - ekran bunu
  // "indirildi" diye bildirir. Telefonda paylasim/kaydet sayfasi acilir.
  savedOnWeb?: boolean;
}

/** "Verilerimi Indir" (KVKK/GDPR): sunucudan kullanicinin KENDI verilerini
 * (profil, gonderiler, gonderdigi mesajlar, arkadasliklar, gecmis...) tek
 * bir JSON olarak ister (bkz. server "account:exportData") ve dosya olarak
 * verir - telefonda Paylas/Kaydet sayfasi, web'de dogrudan indirme. */
export async function exportMyData(): Promise<ExportResult> {
  const socket = getSocket();
  const res: any = await new Promise((resolve) =>
    socket.timeout(30000).emit("account:exportData", {}, (err: any, r: any) => resolve(err ? { ok: false } : r))
  );
  if (!res?.ok || !res.data) return { ok: false, error: res?.error };

  const json = JSON.stringify(res.data, null, 2);
  const fileName = `luna-verilerim-${new Date().toISOString().slice(0, 10)}.json`;
  try {
    if (Platform.OS === "web") {
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      return { ok: true, savedOnWeb: true };
    }
    const file = new File(Paths.cache, fileName);
    if (file.exists) file.delete();
    file.create();
    await file.write(json);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, { mimeType: "application/json", UTI: "public.json" });
    }
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

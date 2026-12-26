// Sohbet fotografi yukleme - oda, grup ve ozel mesaj AYNI yolu kullanir.
import { Image, Platform } from "react-native";
import * as ImageManipulator from "expo-image-manipulator";
import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from "../services/supabase";
import { uriToArrayBuffer } from "./uriToArrayBuffer";
import { randomFileToken } from "./randomFileToken";
import { isUploadCancelled, setUploadAborter } from "./uploadProgress";

// Fotograf gondermeden once kucultulur: telefon kamerasinin fotografi
// 4-12 MB olabiliyor, oldugu gibi yuklemek cok uzun suruyordu. Uzun kenar
// en fazla 1600 px, JPEG %75. Kucultme basarisiz olursa asil dosya yuklenir.
export async function shrinkImageForUpload(uri: string): Promise<string> {
  if (Platform.OS === "web") return uri;
  try {
    const size = await new Promise<{ w: number; h: number }>((resolve, reject) =>
      Image.getSize(uri, (w, h) => resolve({ w, h }), reject)
    );
    const longEdge = Math.max(size.w, size.h);
    const actions = longEdge > 1600 ? [{ resize: size.w >= size.h ? { width: 1600 } : { height: 1600 } }] : [];
    const out = await ImageManipulator.manipulateAsync(uri, actions, { compress: 0.75, format: ImageManipulator.SaveFormat.JPEG });
    return out.uri;
  } catch {
    return uri;
  }
}

// Tek bir fotografi "chat-media" deposuna yukler ve herkese acik adresini
// dondurur. Internet anlik giderse kendiliginden 3 kez yeniden dener;
// baglanti takilirsa deneme 45 sn'de basarisiz sayilir.
export async function uploadChatImage(uri: string): Promise<string> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("not-signed-in");
      const small = await shrinkImageForUpload(uri);
      const arrayBuffer = await uriToArrayBuffer(small);
      const isPng = (small.split(".").pop()?.toLowerCase().split("?")[0] || "jpg") === "png";
      const path = `${userId}/${Date.now()}-${randomFileToken()}.${isPng ? "png" : "jpg"}`;
      const { error } = await Promise.race([
        supabase.storage.from("chat-media").upload(path, arrayBuffer, { contentType: isPng ? "image/png" : "image/jpeg" }),
        new Promise<{ error: Error }>((resolve) => setTimeout(() => resolve({ error: new Error("timeout") }), 45000)),
      ]);
      if (error) throw error;
      return supabase.storage.from("chat-media").getPublicUrl(path).data.publicUrl;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw lastErr;
}

// Video / dosya / muzik / sesli mesaj yukleme - fotografla AYNI kurallar:
// kendiliginden 3 kez dener. Buyuk dosyalar uzun surebilecegi icin sabit
// bir sure siniri yok; 45 sn boyunca HIC ilerleme olmazsa (baglanti
// takildi) deneme basarisiz sayilir ve yenisi baslar.
export async function uploadChatFile(uri: string, ext: string, contentType: string, onProgress?: (fraction: number) => void, cancelKey?: string): Promise<string> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData.session?.user?.id;
      const token = sessionData.session?.access_token;
      if (!userId || !token) throw new Error("not-signed-in");
      const arrayBuffer = await uriToArrayBuffer(uri);
      if (isUploadCancelled(cancelKey)) throw new Error("upload_cancelled");
      const path = `${userId}/${Date.now()}-${randomFileToken()}.${ext || "bin"}`;
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        let stall: ReturnType<typeof setTimeout> | null = null;
        const arm = () => {
          if (stall) clearTimeout(stall);
          stall = setTimeout(() => xhr.abort(), 45000);
        };
        const done = (fn: () => void) => {
          if (stall) clearTimeout(stall);
          fn();
        };
        xhr.open("POST", `${SUPABASE_URL}/storage/v1/object/chat-media/${path}`);
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);
        xhr.setRequestHeader("apikey", SUPABASE_ANON_KEY);
        xhr.setRequestHeader("Content-Type", contentType || "application/octet-stream");
        xhr.upload.onprogress = (e) => {
          arm();
          if (onProgress && e && e.lengthComputable && e.total > 0) onProgress(e.loaded / e.total);
        };
        xhr.onload = () => done(() => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`upload_failed_${xhr.status}`))));
        xhr.onerror = () => done(() => reject(new Error("upload_network_error")));
        xhr.onabort = () => done(() => reject(new Error("upload_stalled")));
        arm();
        // Kullanici iptal ederse yukleme hemen kesilir.
        if (cancelKey) setUploadAborter(cancelKey, () => xhr.abort());
        xhr.send(arrayBuffer);
      });
      if (cancelKey) setUploadAborter(cancelKey, null);
      return supabase.storage.from("chat-media").getPublicUrl(path).data.publicUrl;
    } catch (err) {
      lastErr = err;
      if (cancelKey) setUploadAborter(cancelKey, null);
      // Iptal edildiyse yeniden DENENMEZ.
      if (isUploadCancelled(cancelKey)) throw err;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw lastErr;
}

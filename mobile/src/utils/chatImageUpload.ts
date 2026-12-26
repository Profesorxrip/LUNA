// Sohbet fotografi yukleme - oda, grup ve ozel mesaj AYNI yolu kullanir.
import { Image, Platform } from "react-native";
import * as ImageManipulator from "expo-image-manipulator";
import { supabase } from "../services/supabase";
import { uriToArrayBuffer } from "./uriToArrayBuffer";
import { randomFileToken } from "./randomFileToken";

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

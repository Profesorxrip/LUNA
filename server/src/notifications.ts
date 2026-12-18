import { SupabaseClient } from "@supabase/supabase-js";
import { adminDb, clientOwner } from "./supabase";

export type PushPlatform = "ios" | "android" | "web";

export async function registerPushToken(db: SupabaseClient, userId: string, token: string, platform: PushPlatform): Promise<void> {
  await db.from("push_tokens").upsert({ user_id: userId, token, platform }, { onConflict: "user_id,token" });
}

export async function unregisterPushToken(db: SupabaseClient, token: string): Promise<void> {
  await db.from("push_tokens").delete().eq("token", token);
}

/** Bildirim turu - kullanicinin Ayarlar > Bildirimler'deki anahtarlarina
 * karsilik gelir (bkz. migration 0060). "dm" ayrica o sohbet sessize
 * alinmissa da bildirim gondermez. null = her zaman. */
export type NotifyCategory = "friendRequests" | "roomInvites" | "postActivity" | "announcements" | "calls" | "dm" | "group" | null;

/** Hedef kullanicinin push token'larini getirir - sadece cagiran ile
 * gercek bir iliskisi varsa (bkz. migration'daki get_push_tokens_for_user). */
async function tokensFor(db: SupabaseClient, targetUserId: string, category: NotifyCategory): Promise<string[]> {
  // Sunucunun gizli anahtari tanimliysa anahtarlar SADECE onunla okunur
  // (kullanicinin oturumu bu bilgiye hic dokunmaz - bkz. migration 0069).
  const admin = adminDb();
  const senderId = clientOwner(db);
  if (admin && senderId) {
    const adminRes = await admin.rpc("get_push_tokens_for_notification_admin", {
      p_sender: senderId,
      target: targetUserId,
      p_category: category,
    });
    if (!adminRes.error) return (adminRes.data as string[]) || [];
  }
  const res = await db.rpc("get_push_tokens_for_notification", { target: targetUserId, p_category: category });
  if (!res.error) return (res.data as string[]) || [];
  // Migration 0060 henuz uygulanmadiysa eski fonksiyona dus.
  const { data, error } = await db.rpc("get_push_tokens_for_user", { target: targetUserId });
  if (error || !data) return [];
  return data as string[];
}

/** Expo Push API'sine bildirim gonderir - roadmap AŞAMA 9. Bu sandbox'ta
 * exp.host'a agin acilamamasi nedeniyle canli test edilemedi (ayni
 * Supabase kisitlamasi); kod yolu dogru ama teslimat gercek bir ortamda
 * dogrulanmali. Hata durumunda sessizce basarisiz olur - bildirim
 * gonderilememesi hicbir zaman ana ozelligi (DM/arkadaslik) bozmamali. */
async function sendExpoPush(tokens: string[], title: string, body: string, data?: Record<string, unknown>): Promise<void> {
  if (tokens.length === 0) return;
  try {
    await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(tokens.map((to) => ({ to, title, body, data }))),
    });
  } catch (err) {
    console.warn("Push bildirimi gonderilemedi (agirlikli olarak yoksayildi):", (err as Error).message);
  }
}

/** Sadece ALICI o an cevrimdisiyse (aktif socket'i yoksa) push gonderir -
 * cevrimiciyse zaten gercek zamanli socket event'i yeterli. */
export async function notifyIfOffline(
  db: SupabaseClient,
  targetUserId: string,
  isOnline: boolean,
  title: string,
  body: string,
  category: NotifyCategory,
  data?: Record<string, unknown>
): Promise<void> {
  if (isOnline) return;
  const tokens = await tokensFor(db, targetUserId, category);
  await sendExpoPush(tokens, title, body, data);
}

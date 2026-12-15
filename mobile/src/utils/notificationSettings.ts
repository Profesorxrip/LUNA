import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../services/supabase";

export type NotificationCategory = "friendRequests" | "messages" | "calls" | "roomInvites" | "postActivity" | "announcements";

const STORAGE_PREFIX = "notif_pref_";

const cache: Partial<Record<NotificationCategory, boolean>> = {};

/** Bildirim kategorisi bazli tercihler. Asil kayit SUNUCUDA
 * (profiles.notification_prefs, bkz. migration 0060) - sunucu push
 * gondermeden once bu tercihe bakar, kapali kategoride bildirim GELMEZ.
 * Telefonda AsyncStorage'da da bir kopyasi tutulur ki ekran internet
 * beklemeden hemen acilsin. */
export async function isNotificationCategoryEnabled(category: NotificationCategory): Promise<boolean> {
  if (cache[category] !== undefined) return cache[category]!;
  const stored = await AsyncStorage.getItem(STORAGE_PREFIX + category);
  const enabled = stored !== "0";
  cache[category] = enabled;
  return enabled;
}

async function myUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

/** Sunucudaki tercihleri okur ve yerel kopyayi gunceller. Baska bir
 * telefonda degistirilen ayar da boylece dogru gorunur. */
export async function loadNotificationPrefsFromServer(): Promise<Partial<Record<NotificationCategory, boolean>> | null> {
  const uid = await myUserId();
  if (!uid) return null;
  const { data, error } = await supabase.from("profiles").select("notification_prefs").eq("id", uid).maybeSingle();
  if (error || !data) return null;
  const prefs = (data.notification_prefs || {}) as Record<string, unknown>;
  const result: Partial<Record<NotificationCategory, boolean>> = {};
  for (const key of ["friendRequests", "messages", "calls", "roomInvites", "postActivity", "announcements"] as NotificationCategory[]) {
    const enabled = prefs[key] !== false;
    result[key] = enabled;
    cache[key] = enabled;
    AsyncStorage.setItem(STORAGE_PREFIX + key, enabled ? "1" : "0").catch(() => {});
  }
  return result;
}

/** Tercihi hem telefona hem sunucuya yazar. Sunucuya yazilamazsa false
 * doner (ekran anahtari geri alip uyari gosterir). */
export async function setNotificationCategoryEnabled(category: NotificationCategory, enabled: boolean): Promise<boolean> {
  const uid = await myUserId();
  if (!uid) return false;
  const { data, error: readError } = await supabase.from("profiles").select("notification_prefs").eq("id", uid).maybeSingle();
  if (readError) return false;
  const prefs = { ...((data?.notification_prefs as Record<string, boolean>) || {}), [category]: enabled };
  const { error } = await supabase.from("profiles").update({ notification_prefs: prefs }).eq("id", uid);
  if (error) return false;
  cache[category] = enabled;
  await AsyncStorage.setItem(STORAGE_PREFIX + category, enabled ? "1" : "0");
  return true;
}

/** Rahatsiz etme saatleri (bkz. migration 0064): bu aralikta sunucu HICBIR
 * bildirim gondermez. Saatler "SS:DD", kullanicinin kendi saat dilimiyle. */
export interface QuietHours {
  enabled: boolean;
  start: string;
  end: string;
}

export const DEFAULT_QUIET_HOURS: QuietHours = { enabled: false, start: "23:00", end: "08:00" };

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function loadQuietHours(): Promise<QuietHours | null> {
  const uid = await myUserId();
  if (!uid) return null;
  const { data, error } = await supabase.from("profiles").select("notification_prefs").eq("id", uid).maybeSingle();
  if (error || !data) return null;
  const raw = ((data.notification_prefs || {}) as Record<string, any>).quietHours;
  if (!raw || typeof raw !== "object") return DEFAULT_QUIET_HOURS;
  return {
    enabled: raw.enabled === true,
    start: TIME_RE.test(raw.start) ? raw.start : DEFAULT_QUIET_HOURS.start,
    end: TIME_RE.test(raw.end) ? raw.end : DEFAULT_QUIET_HOURS.end,
  };
}

export async function saveQuietHours(next: QuietHours): Promise<boolean> {
  const uid = await myUserId();
  if (!uid) return false;
  const { data, error: readError } = await supabase.from("profiles").select("notification_prefs").eq("id", uid).maybeSingle();
  if (readError) return false;
  const prefs = { ...((data?.notification_prefs as Record<string, unknown>) || {}), quietHours: { ...next, tz: deviceTimeZone() } };
  const { error } = await supabase.from("profiles").update({ notification_prefs: prefs }).eq("id", uid);
  return !error;
}

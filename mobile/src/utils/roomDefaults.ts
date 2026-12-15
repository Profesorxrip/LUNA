import AsyncStorage from "@react-native-async-storage/async-storage";
import type { PrivacyLevel, PlaybackMode } from "../services/socket";
import { supabase } from "../services/supabase";

/** Ayarlar > Oda Ayarlari (bkz. RoomDefaultsScreen.tsx).
 *
 * Iki tur ayar var:
 *  - ODAYA ait olanlar (gizlilik, kontrol, sesli sohbet acik/kapali):
 *    sunucuda profiles.room_defaults'ta durur, SADECE kendi actigim odalarin
 *    baslangic degeri olur (bkz. server/src/index.ts room:create).
 *  - KISISEL olanlar (sesli sohbet sesi, video sesi): bu cihazda durur ve
 *    girdigim HER odada baslangic degeri olur (bkz. RoomScreen.tsx). */
export interface RoomDefaults {
  privacy: PrivacyLevel;
  playbackMode: PlaybackMode;
  micOpenToAll: boolean;
}

export const FALLBACK_ROOM_DEFAULTS: RoomDefaults = { privacy: "open", playbackMode: "leader", micOpenToAll: false };

const PRIVACY_VALUES: PrivacyLevel[] = ["open", "nearby", "friends", "invite"];
const PLAYBACK_VALUES: PlaybackMode[] = ["leader", "playOnly", "autoplay", "vote"];

export function parseRoomDefaults(raw: unknown): RoomDefaults {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    privacy: PRIVACY_VALUES.includes(obj.privacy as PrivacyLevel) ? (obj.privacy as PrivacyLevel) : FALLBACK_ROOM_DEFAULTS.privacy,
    playbackMode: PLAYBACK_VALUES.includes(obj.playbackMode as PlaybackMode)
      ? (obj.playbackMode as PlaybackMode)
      : FALLBACK_ROOM_DEFAULTS.playbackMode,
    micOpenToAll: obj.micOpenToAll === true,
  };
}

export async function saveRoomDefaults(userId: string, defaults: RoomDefaults): Promise<boolean> {
  const { error } = await supabase.from("profiles").update({ room_defaults: defaults }).eq("id", userId);
  return !error;
}

const VOICE_VOLUME_KEY = "luna:default_voice_volume";
const VIDEO_VOLUME_KEY = "luna:default_video_volume";

function parseVolume(stored: string | null): number {
  if (stored === null) return 1;
  const n = Number(stored);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 1;
}

export async function getDefaultVolumes(): Promise<{ voice: number; video: number }> {
  try {
    const [voice, video] = await Promise.all([AsyncStorage.getItem(VOICE_VOLUME_KEY), AsyncStorage.getItem(VIDEO_VOLUME_KEY)]);
    return { voice: parseVolume(voice), video: parseVolume(video) };
  } catch {
    return { voice: 1, video: 1 };
  }
}

export async function setDefaultVoiceVolume(v: number): Promise<void> {
  await AsyncStorage.setItem(VOICE_VOLUME_KEY, String(v)).catch(() => {});
}

export async function setDefaultVideoVolume(v: number): Promise<void> {
  await AsyncStorage.setItem(VIDEO_VOLUME_KEY, String(v)).catch(() => {});
}

import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../services/supabase";

/** Liste ekranlarinin (mesajlar, arkadaslar) telefonda saklanan son hali.
 * Kullanici: "her girdigimde yeniden yukleniyor, bir kere acildiktan sonra
 * kaydedilmis olsa". Ekran acilinca ONCE bu gosterilir, sunucudan gelen
 * guncel liste ustune yazilir.
 *
 * Kayit, o an giris yapmis hesabin kimligiyle birlikte tutulur: baska bir
 * hesapla girilirse onceki hesabin listesi ASLA gosterilmez. */
const PREFIX = "luna.listCache.v1.";

async function currentUserId(): Promise<string | null> {
  try {
    // getSession yereldir (aga cikmaz).
    const { data } = await supabase.auth.getSession();
    return data.session?.user?.id ?? null;
  } catch {
    return null;
  }
}

export async function readListCache<T>(name: string): Promise<T | null> {
  try {
    const userId = await currentUserId();
    if (!userId) return null;
    const raw = await AsyncStorage.getItem(PREFIX + name);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.userId !== userId) return null;
    return parsed.data as T;
  } catch {
    return null;
  }
}

export async function writeListCache(name: string, data: unknown): Promise<void> {
  try {
    const userId = await currentUserId();
    if (!userId) return;
    await AsyncStorage.setItem(PREFIX + name, JSON.stringify({ userId, data }));
  } catch {}
}

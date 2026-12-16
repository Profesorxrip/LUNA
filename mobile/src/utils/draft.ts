import { useEffect, useRef } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Yarim kalan mesajlar ("taslak") cihazda saklanir; sunucuya gitmez.
const PREFIX = "chat_draft_";

export function dmDraftKey(peerUserId: string) {
  return `${PREFIX}dm_${peerUserId}`;
}
export function groupDraftKey(groupId: string) {
  return `${PREFIX}group_${groupId}`;
}

/** Sohbet listesi icin: tum taslaklar { anahtar: yazi }. */
export async function loadAllDrafts(): Promise<Record<string, string>> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
    if (!keys.length) return {};
    const pairs = await AsyncStorage.multiGet(keys);
    const result: Record<string, string> = {};
    for (const [key, value] of pairs) if (value && value.trim()) result[key] = value;
    return result;
  } catch {
    return {};
  }
}

/** Yazma kutusundaki yaziyi sohbet bazinda saklar:
 *  - sohbet acilinca (kutu bossa) kayitli taslak geri yuklenir,
 *  - yazdikca kisa bir gecikmeyle kaydedilir, kutu bosalinca (mesaj
 *    gonderilince) taslak silinir,
 *  - ekrandan cikarken son hali hemen yazilir.
 * enabled=false iken (orn. bir mesaj DUZENLENIRKEN) hicbir sey kaydedilmez. */
export function useDraft(key: string, input: string, setInput: (text: string) => void, enabled: boolean) {
  const loadedRef = useRef(false);
  const latestRef = useRef({ key, input, enabled });
  latestRef.current = { key, input, enabled };

  useEffect(() => {
    loadedRef.current = false;
    let cancelled = false;
    AsyncStorage.getItem(key)
      .then((saved) => {
        if (cancelled) return;
        if (saved && !latestRef.current.input) setInput(saved);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) loadedRef.current = true;
      });
    return () => {
      cancelled = true;
      // Ekrandan cikis: bekleyen kayit varsa son hali hemen yaz.
      const latest = latestRef.current;
      if (loadedRef.current && latest.enabled && latest.key === key) persist(key, latest.input);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!enabled || !loadedRef.current) return;
    const timer = setTimeout(() => persist(key, input), 400);
    return () => clearTimeout(timer);
  }, [key, input, enabled]);
}

function persist(key: string, text: string) {
  if (text.trim()) AsyncStorage.setItem(key, text).catch(() => {});
  else AsyncStorage.removeItem(key).catch(() => {});
}

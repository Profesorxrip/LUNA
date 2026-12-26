import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Basili tutunca cikan hizli tepki kutusundaki emojiler. Kullanici bunlari
// emoji penceresinin ustundeki cerceveden degistirebilir; secim cihazda
// saklanir ve grup + ozel mesajda ayni liste kullanilir.
const KEY = "luna_quick_reactions_v1";
export const DEFAULT_QUICK_REACTIONS = ["😂", "❤️", "😮", "😢", "🙏", "👍", "🔥", "🥰", "👏", "😡", "🎉", "💯", "😍", "🤔", "😭", "👎"];

let cache: string[] = DEFAULT_QUICK_REACTIONS;
let loaded = false;
const listeners = new Set<(list: string[]) => void>();

function load() {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (!raw) return;
      const list = JSON.parse(raw);
      if (Array.isArray(list) && list.length === DEFAULT_QUICK_REACTIONS.length && list.every((e) => typeof e === "string" && e)) {
        cache = list;
        listeners.forEach((fn) => fn(cache));
      }
    })
    .catch(() => {});
}

export function setQuickReactions(list: string[]) {
  cache = list;
  listeners.forEach((fn) => fn(cache));
  AsyncStorage.setItem(KEY, JSON.stringify(list)).catch(() => {});
}

/** Kutudaki "index" siradaki emojiyi degistirir. Yeni emoji kutuda baska bir
 * yerde zaten varsa ikisi YER DEGISTIRIR (ayni emoji iki kez olmaz). */
export function replaceQuickReaction(index: number, emoji: string) {
  const next = [...cache];
  const existing = next.indexOf(emoji);
  if (existing !== -1 && existing !== index) next[existing] = next[index];
  next[index] = emoji;
  setQuickReactions(next);
}

export function useQuickReactions(): string[] {
  const [list, setList] = useState(cache);
  useEffect(() => {
    load();
    setList(cache);
    listeners.add(setList);
    return () => {
      listeners.delete(setList);
    };
  }, []);
  return list;
}

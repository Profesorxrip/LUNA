import { useSyncExternalStore } from "react";

// KISIYE OZEL oneriler: kullanicinin KENDI hesabiyla actigi platform
// sayfasinda gorunen diger icerikler (or. dizinin diger bolumleri).
// Sunucuya GONDERILMEZ - herkes kendi telefonunda kendi listesini gorur
// (kullanici karari). Platforma giris yapmamis kiside liste bos kalir ve
// oda onerileri (YouTube) gosterilir. Anahtar: odadaki kaynagin adresi.
export interface MyRelatedItem {
  url: string;
  label: string;
  coverUrl?: string;
}

const MAX_SOURCES = 30;
const store = new Map<string, MyRelatedItem[]>();
const listeners = new Set<() => void>();
const EMPTY: MyRelatedItem[] = [];

export function rememberMyRelated(sourceUrl: string | null | undefined, items: MyRelatedItem[] | undefined): void {
  if (!sourceUrl || !items) return;
  const base = sourceUrl.split("#")[0];
  const clean = items.filter((x) => x && /^https:\/\//.test(x.url) && x.url.split("#")[0] !== base && x.label).slice(0, 12);
  // Daha kisa bir liste, eldeki daha dolu listeyi EZMEZ (oynatma sayfasinda
  // kartlar az olabilir; secerken gorulen liste daha iyidir).
  const old = store.get(sourceUrl);
  if (clean.length < 2 || (old && old.length > clean.length)) return;
  store.delete(sourceUrl);
  store.set(sourceUrl, clean);
  while (store.size > MAX_SOURCES) {
    const first = store.keys().next().value;
    if (first === undefined) break;
    store.delete(first);
  }
  listeners.forEach((l) => l());
}

export function useMyRelated(sourceUrl: string | null | undefined): MyRelatedItem[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (sourceUrl ? store.get(sourceUrl) ?? EMPTY : EMPTY)
  );
}

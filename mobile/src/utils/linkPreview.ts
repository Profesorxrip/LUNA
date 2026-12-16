import { useEffect, useState } from "react";
import { getSocket } from "../services/socket";

export interface LinkPreview {
  url: string;
  title: string;
  description: string | null;
  image: string | null;
  siteName: string | null;
}

// Ayni baglanti icin sunucuya TEK istek gider; sonuc (bulunamadi dahil)
// uygulama acik kaldigi surece bellekte tutulur - listede kaydirirken
// kartlar yeniden istenmez.
const cache = new Map<string, LinkPreview | null>();
const inFlight = new Map<string, Promise<LinkPreview | null>>();

function fetchPreview(url: string): Promise<LinkPreview | null> {
  const existing = inFlight.get(url);
  if (existing) return existing;
  const promise = new Promise<LinkPreview | null>((resolve) => {
    const timer = setTimeout(() => resolve(null), 8000);
    getSocket().emit("link:preview", { url }, (res: any) => {
      clearTimeout(timer);
      // Sunucu cevap verdiyse (onizleme yok dahil) sonucu sakla; cevap
      // gelmediyse saklama ki sonra yeniden denenebilsin.
      if (res?.ok) cache.set(url, res.preview && res.preview.title ? (res.preview as LinkPreview) : null);
      resolve(cache.get(url) ?? null);
    });
  }).finally(() => inFlight.delete(url));
  inFlight.set(url, promise);
  return promise;
}

/** Mesajdaki baglantinin onizlemesi (bkz. server linkPreview.ts). Yoksa null. */
export function useLinkPreview(url: string | null | undefined): LinkPreview | null {
  const [preview, setPreview] = useState<LinkPreview | null>(url ? cache.get(url) ?? null : null);
  useEffect(() => {
    if (!url) {
      setPreview(null);
      return;
    }
    if (cache.has(url)) {
      setPreview(cache.get(url) ?? null);
      return;
    }
    let cancelled = false;
    fetchPreview(url).then((p) => {
      if (!cancelled) setPreview(p);
    });
    return () => {
      cancelled = true;
    };
  }, [url]);
  return preview;
}

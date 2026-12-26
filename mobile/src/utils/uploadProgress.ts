import { useEffect, useState } from "react";

// Gonderilmekte olan mesajlarin yukleme ilerlemesi (0-1). Mesaj listesinin
// tamami yeniden cizilmesin diye sohbet durumunda degil burada tutulur;
// yalnizca o mesajin halkasi (UploadIndicator) dinler.
const values = new Map<string, number>();
const listeners = new Map<string, Set<(v: number | null) => void>>();

export function setUploadProgress(id: string, value: number) {
  values.set(id, value);
  listeners.get(id)?.forEach((fn) => fn(value));
}

export function clearUploadProgress(id: string) {
  values.delete(id);
  listeners.get(id)?.forEach((fn) => fn(null));
}

/** null = ilerleme bilinmiyor (halka doner). */
export function useUploadProgress(id?: string | null): number | null {
  const [value, setValue] = useState<number | null>(id ? values.get(id) ?? null : null);
  useEffect(() => {
    if (!id) return;
    setValue(values.get(id) ?? null);
    let set = listeners.get(id);
    if (!set) listeners.set(id, (set = new Set()));
    set.add(setValue);
    return () => {
      set!.delete(setValue);
      if (set!.size === 0) listeners.delete(id);
    };
  }, [id]);
  return value;
}

// --- Iptal ------------------------------------------------------------
// Halkanin ortasindaki carpiya basilinca: suren yukleme kesilir (aborter),
// acik sohbet ekrani da balonu kaldirir (cancelListeners).
const cancelled = new Set<string>();
const aborters = new Map<string, () => void>();
const cancelListeners = new Set<(id: string) => void>();

export function isUploadCancelled(id?: string | null): boolean {
  return !!id && cancelled.has(id);
}

/** Suren yuklemeyi kesecek fonksiyonu kaydeder (bitince null ile silinir). */
export function setUploadAborter(id: string, abort: (() => void) | null) {
  if (abort) aborters.set(id, abort);
  else aborters.delete(id);
}

export function cancelUpload(id: string) {
  cancelled.add(id);
  aborters.get(id)?.();
  aborters.delete(id);
  clearUploadProgress(id);
  cancelListeners.forEach((fn) => fn(id));
}

export function subscribeUploadCancel(fn: (id: string) => void): () => void {
  cancelListeners.add(fn);
  return () => {
    cancelListeners.delete(fn);
  };
}

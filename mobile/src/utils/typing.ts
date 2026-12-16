import { useCallback, useEffect, useRef, useState } from "react";

/** "Yaziyor..." bildirimi - GONDEREN taraf (kisi mesaji ve grup ORTAK, oda
 * sohbetindeki chat:typing ile ayni kural): yazmaya baslayinca BIR KEZ
 * "basladi" yollanir, 3 sn hic tusa basilmazsa (ya da mesaj gonderilince /
 * kutu bosalinca / ekrandan cikilinca) "durdu" yollanir. */
export function useTypingEmitter(send: (isTyping: boolean) => void) {
  const sendRef = useRef(send);
  sendRef.current = send;
  const activeRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopTyping = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (activeRef.current) {
      activeRef.current = false;
      sendRef.current(false);
    }
  }, []);

  const notifyTyping = useCallback(
    (text: string) => {
      if (!text.trim()) return stopTyping();
      if (timerRef.current) clearTimeout(timerRef.current);
      if (!activeRef.current) {
        activeRef.current = true;
        sendRef.current(true);
      }
      timerRef.current = setTimeout(stopTyping, 3000);
    },
    [stopTyping]
  );

  useEffect(() => stopTyping, [stopTyping]);

  return { notifyTyping, stopTyping };
}

/** ALAN taraf: kimlerin yazdigini tutar. Gonderenin "durdu" sinyali
 * kaybolursa (baglanti koptu vb.) balon sonsuza kadar kalmasin diye her
 * "basladi" 6 sn sonra kendiliginden duser. Deger = gosterilecek isim. */
export function useTypingUsers(resetKey: string) {
  const [typing, setTyping] = useState<Record<string, string>>({});
  const timersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const clear = useCallback((id: string) => {
    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id]);
      delete timersRef.current[id];
    }
    setTyping((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const set = useCallback(
    (id: string, name: string, isTyping: boolean) => {
      if (!isTyping) return clear(id);
      if (timersRef.current[id]) clearTimeout(timersRef.current[id]);
      timersRef.current[id] = setTimeout(() => clear(id), 6000);
      setTyping((prev) => (prev[id] === name ? prev : { ...prev, [id]: name }));
    },
    [clear]
  );

  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach(clearTimeout);
      timersRef.current = {};
      setTyping({});
    };
  }, [resetKey]);

  return { typing, setTyping: set, clearTyping: clear };
}

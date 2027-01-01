import { useEffect, useState } from "react";
import { Keyboard } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { s as scalePx } from "../utils/screenScale";

/** Mesaj barinin ALT boslugu (kisi, grup ve oda ekraninda ayni).
 *
 * Kullanici: "altindaki padding de 10 olsun ... navigasyon cubugu
 * gizlenmesin, uygulamanin kendi arka planini paylassin ama gozuksun".
 * Uygulama ekranin en altina kadar cizildigi icin (telefonun geri / ana
 * ekran tuslarinin arkasi dahil) bar, tuslarin yuksekligi kadar yukari
 * alinir ve ustune 10 birakilir. Klavye ya da emoji paneli acikken bar
 * zaten onlarin ustunde durur; o zaman sadece 10. */
export function useMessageBarBottomPad(panelOpen = false): number {
  const insets = useSafeAreaInsets();
  const [keyboardShown, setKeyboardShown] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardShown(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardShown(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return scalePx(10) + (keyboardShown || panelOpen ? 0 : insets.bottom);
}

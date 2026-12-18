import { initialWindowMetrics } from "react-native-safe-area-context";

/** Ekranlarin ust bosluklari (paddingTop: 54 vb.) cihazin ust guvenli alani
 * 47 olan telefonlara (orn. iPhone 14) gore elle ayarlandi. Kamera adasi
 * (Dynamic Island) olan yeni telefonlarda bu alan daha yuksek (59-62);
 * sabit degerler yetmedigi icin baslik adanin/centigin altinda kaliyordu.
 *
 * EXTRA_TOP: cihazin guvenli alani 47'den NE KADAR fazlaysa o kadar. Daha
 * dusuk olan cihazlarda (eski iPhone'lar, cogu Android, web) 0 kalir, yani
 * onaylanmis mevcut gorunum DEGISMEZ. */
const BASELINE_TOP = 47;
export const EXTRA_TOP = Math.max(0, Math.round((initialWindowMetrics?.insets.top ?? 0) - BASELINE_TOP));

/** Sabit bir ust boslugu cihazin gercek guvenli alanina gore buyutur:
 * paddingTop: st(54). StyleSheet icinde dogrudan kullanilabilir. */
export function st(value: number): number {
  return value + EXTRA_TOP;
}

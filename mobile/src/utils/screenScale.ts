import { Dimensions, StyleSheet } from "react-native";

/** Ekran olcegi: uygulama 390 genislikteki "normal" telefona gore
 * tasarlandi. Baska genislikteki telefonlarda yazi, tus ve bosluklar ayni
 * ORANLA buyur/kuculur; boylece ekran her cihazda normal ekrandaki gibi
 * gorunur.
 *
 * Yuzlerce stil tek tek degistirilmez: StyleSheet.create BIR KEZ sarilir ve
 * boyut bildiren sayilar olusturulurken oranla carpilir. Bu dosya index.ts'te
 * App'ten ONCE yuklenmeli (stiller modul yuklenirken olusur).
 *
 * Tabletlerde her sey devlesmesin diye oran sinirlidir. */
const BASE_WIDTH = 390;
const MIN_SCALE = 0.8;
const MAX_SCALE = 1.3;

const win = Dimensions.get("window");
const shortSide = Math.min(win.width, win.height) || BASE_WIDTH;
export const SCREEN_SCALE = Math.min(MAX_SCALE, Math.max(MIN_SCALE, shortSide / BASE_WIDTH));

/** Kod icindeki sabit sayilar (stil disinda) icin: s(86) gibi. */
export function s(value: number): number {
  return SCREEN_SCALE === 1 ? value : Math.round(value * SCREEN_SCALE * 100) / 100;
}

/** StyleSheet.create ICINDE, ekrandan olculmus (zaten gercek) bir deger
 * kullanilacaksa: raw(SCREEN_WIDTH). Stil olusurken oranla carpilinca
 * yine gercek deger cikar. */
export function raw(value: number): number {
  return SCREEN_SCALE === 1 ? value : value / SCREEN_SCALE;
}

const SCALED_KEYS = new Set([
  "width", "height", "minWidth", "minHeight", "maxWidth", "maxHeight",
  "padding", "paddingHorizontal", "paddingVertical", "paddingTop", "paddingBottom", "paddingLeft", "paddingRight", "paddingStart", "paddingEnd",
  "margin", "marginHorizontal", "marginVertical", "marginTop", "marginBottom", "marginLeft", "marginRight", "marginStart", "marginEnd",
  "top", "bottom", "left", "right", "start", "end",
  "fontSize", "lineHeight", "letterSpacing",
  "borderRadius", "borderTopLeftRadius", "borderTopRightRadius", "borderBottomLeftRadius", "borderBottomRightRadius",
  "gap", "rowGap", "columnGap", "flexBasis", "shadowRadius",
]);

function scaleStyle(style: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(style)) {
    const value = style[key];
    // 1'den kucuk kalinliklar (ince cizgi) ve 0 oldugu gibi kalir.
    out[key] = SCALED_KEYS.has(key) && typeof value === "number" && Math.abs(value) >= 1 ? s(value) : value;
  }
  return out;
}

if (SCREEN_SCALE !== 1) {
  try {
    const original = StyleSheet.create;
    (StyleSheet as any).create = (styles: Record<string, Record<string, unknown>>) => {
      const scaled: Record<string, Record<string, unknown>> = {};
      for (const name of Object.keys(styles)) {
        const style = styles[name];
        scaled[name] = style && typeof style === "object" ? scaleStyle(style) : style;
      }
      return original(scaled as any);
    };
  } catch {
    // degistirilemiyorsa uygulama olceksiz, eskisi gibi calisir
  }
}

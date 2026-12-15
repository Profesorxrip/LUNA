import { useSyncExternalStore } from "react";
import { Text, TextInput, Modal, StyleSheet } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

/** Ayarlar > Gorunum: yazi buyuklugu ve "hareketi azalt".
 *
 * Uygulamada yuzlerce <Text> var ve hepsinin fontSize'i sabit sayi. Hepsini
 * tek tek degistirmek yerine React'in eleman olusturma fonksiyonlarini
 * (jsx / jsxs / jsxDEV / createElement) BIR KEZ sariyoruz: tip Text ya da
 * TextInput ise fontSize ve lineHeight secilen oranla carpilir; tip Modal
 * ise ve "hareketi azalt" aciksa acilis animasyonu kapatilir. Oran 1 ve
 * hareket azaltma kapaliyken hicbir sey degismez (ek is yapilmaz).
 *
 * Tercihler bu cihazda (AsyncStorage) durur. Degisince `version` artar;
 * RootNavigator bunu "key" olarak kullanip ekranlari bulundugu yerde
 * yeniden cizer (bkz. RootNavigator.tsx). */

export type TextSize = "small" | "normal" | "large" | "xlarge";
export const TEXT_SIZES: TextSize[] = ["small", "normal", "large", "xlarge"];
const SCALE: Record<TextSize, number> = { small: 0.92, normal: 1, large: 1.1, xlarge: 1.2 };

const TEXT_SIZE_KEY = "luna:text_size";
const REDUCE_MOTION_KEY = "luna:reduce_motion";

let textSize: TextSize = "normal";
let reduceMotion = false;
let version = 0;
const listeners = new Set<() => void>();

function bump() {
  version += 1;
  listeners.forEach((l) => l());
}

export function getTextSize(): TextSize {
  return textSize;
}
export function isReduceMotion(): boolean {
  return reduceMotion;
}

/** Sayfa gecis animasyonu: "hareketi azalt" aciksa animasyonsuz. */
export function navAnimation<T extends string>(animation: T): T | "none" {
  return reduceMotion ? "none" : animation;
}

export function useAppearanceVersion(): number {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => version,
    () => version
  );
}

export async function loadAppearance(): Promise<void> {
  try {
    const [size, motion] = await Promise.all([AsyncStorage.getItem(TEXT_SIZE_KEY), AsyncStorage.getItem(REDUCE_MOTION_KEY)]);
    const nextSize = TEXT_SIZES.includes(size as TextSize) ? (size as TextSize) : "normal";
    const nextMotion = motion === "1";
    if (nextSize !== textSize || nextMotion !== reduceMotion) {
      textSize = nextSize;
      reduceMotion = nextMotion;
      bump();
    }
  } catch {
    // okunamazsa varsayilanlarla devam
  }
}

export function setTextSize(next: TextSize) {
  if (next === textSize) return;
  textSize = next;
  AsyncStorage.setItem(TEXT_SIZE_KEY, next).catch(() => {});
  bump();
}

export function setReduceMotion(next: boolean) {
  if (next === reduceMotion) return;
  reduceMotion = next;
  AsyncStorage.setItem(REDUCE_MOTION_KEY, next ? "1" : "0").catch(() => {});
  bump();
}

function adjustProps(type: unknown, props: any): any {
  if (!props) return props;
  if (type === Modal) {
    if (reduceMotion && props.animationType && props.animationType !== "none") return { ...props, animationType: "none" };
    return props;
  }
  const scale = SCALE[textSize];
  if (scale === 1 || (type !== Text && type !== TextInput) || !props.style) return props;
  const flat = StyleSheet.flatten(props.style) as { fontSize?: unknown; lineHeight?: unknown } | undefined;
  if (!flat || (typeof flat.fontSize !== "number" && typeof flat.lineHeight !== "number")) return props;
  const extra: { fontSize?: number; lineHeight?: number } = {};
  if (typeof flat.fontSize === "number") extra.fontSize = Math.round(flat.fontSize * scale * 10) / 10;
  if (typeof flat.lineHeight === "number") extra.lineHeight = Math.round(flat.lineHeight * scale * 10) / 10;
  return { ...props, style: [props.style, extra] };
}

let installed = false;
/** Uygulama acilirken BIR KEZ cagrilir (bkz. index.ts). */
export function installAppearance() {
  if (installed) return;
  installed = true;
  const wrap = (mod: any, name: string) => {
    const original = mod?.[name];
    if (typeof original !== "function") return;
    try {
      mod[name] = function (type: unknown, props: unknown, ...rest: unknown[]) {
        return original.call(this, type, adjustProps(type, props), ...rest);
      };
    } catch {
      // degistirilemeyen bir modulse dokunma - uygulama normal calisir
    }
  };
  /* eslint-disable @typescript-eslint/no-require-imports */
  const runtime = require("react/jsx-runtime");
  wrap(runtime, "jsx");
  wrap(runtime, "jsxs");
  try {
    wrap(require("react/jsx-dev-runtime"), "jsxDEV");
  } catch {
    // yayin surumunde bu modul yok
  }
  wrap(require("react"), "createElement");
  /* eslint-enable @typescript-eslint/no-require-imports */
}

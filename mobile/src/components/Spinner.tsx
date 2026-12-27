import { useEffect, useRef } from "react";
import { s } from "../utils/screenScale";
import { Animated, Easing, Platform, StyleProp, View, ViewStyle } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { SPINNER_PLACES, SpinnerPlace, SpinnerVariant } from "./spinnerPlaces";

// Markanin degrade renkleri (arama cubugu / sekme cubugu cercevesiyle AYNI).
const BRAND_HEAD = "#FFFFFF";
const BRAND_TAIL = "#38BDF8";
const USE_NATIVE = Platform.OS !== "web";

interface Props {
  // Hangi yerde kullanildigi - hangi spinner'in (A/B/C) cikacagi
  // spinnerPlaces.ts'ten okunur.
  place: SpinnerPlace;
  // ActivityIndicator'daki gibi "small" (20) / "large" (36) ya da sayi.
  size?: number | "small" | "large";
  // Verilmezse marka degradesi (beyaz -> mavi). Acik renkli butonlarin
  // icinde koyu tek renk gerekiyorsa verilir.
  color?: string;
  style?: StyleProp<ViewStyle>;
}

/** LUNA'nin TEK yukleniyor gostergesi - uygulamadaki tum spinner'lar bunu
 * kullanir. Uc gorunumu var (A Yorunge, B Hilal, C Yildizlar); hangi yerde
 * hangisinin cikacagi spinnerPlaces.ts'ten ayarlanir. */
export default function Spinner({ place, size = "small", color, style }: Props) {
  const px = s(size === "small" ? 20 : size === "large" ? 36 : size);
  const variant = SPINNER_PLACES[place] as SpinnerVariant;
  return (
    <View style={[{ alignItems: "center", justifyContent: "center" }, style]} accessibilityRole="progressbar">
      {variant === "A" && <Orbit size={px} color={color} />}
      {variant === "B" && <Crescent size={px} color={color} />}
      {variant === "C" && <Stars size={px} color={color} />}
    </View>
  );
}

function useLoop(duration: number, easing: (t: number) => number = Easing.linear) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.loop(Animated.timing(v, { toValue: 1, duration, easing, useNativeDriver: USE_NATIVE }));
    anim.start();
    return () => anim.stop();
  }, [v, duration, easing]);
  return v;
}

function mix(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((x, i) => Math.round(x + (pb[i] - x) * t)).join(",")})`;
}

// A - Yorunge: kuyrugu seffaf mavi, basi beyaz ince bir halka doner. Tek
// bir SVG degrade bir yay boyunca donemedigi icin halka kucuk parcalara
// bolunup her parcaya kendi rengi/opakligi veriliyor.
function Orbit({ size, color }: { size: number; color?: string }) {
  const spin = useLoop(900);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const stroke = Math.max(2, size * 0.11);
  const r = (size - stroke) / 2;
  const c = size / 2;
  const SEGMENTS = 30;
  const SWEEP = 300;
  const segs = [];
  for (let i = 0; i < SEGMENTS; i++) {
    const a0 = ((i * SWEEP) / SEGMENTS - 90) * (Math.PI / 180);
    const a1 = (((i + 1) * SWEEP) / SEGMENTS + 1 - 90) * (Math.PI / 180);
    const t = (i + 1) / SEGMENTS;
    const segColor = color ?? (t < 0.75 ? BRAND_TAIL : mix(BRAND_TAIL, BRAND_HEAD, (t - 0.75) / 0.25));
    segs.push(
      <Path
        key={i}
        d={`M ${c + r * Math.cos(a0)} ${c + r * Math.sin(a0)} A ${r} ${r} 0 0 1 ${c + r * Math.cos(a1)} ${c + r * Math.sin(a1)}`}
        stroke={segColor}
        strokeOpacity={Math.min(1, t * 1.15)}
        strokeWidth={stroke}
        strokeLinecap={i === SEGMENTS - 1 ? "round" : "butt"}
        fill="none"
      />,
    );
  }
  return (
    <Animated.View style={{ width: size, height: size, transform: [{ rotate }] }}>
      <Svg width={size} height={size}>{segs}</Svg>
    </Animated.View>
  );
}

// B - Hilal: ince bir hilal kendi etrafinda (hafif hizlanip yavaslayarak)
// doner.
const crescentEasing = Easing.bezier(0.5, 0.1, 0.5, 0.9);
let crescentSeq = 0;
function Crescent({ size, color }: { size: number; color?: string }) {
  // Web'de SVG degrade kimlikleri sayfa geneli - farkli renkte iki hilal
  // ayni ekranda olursa birbirinin rengini almasin diye her biri ayri.
  const gradId = useRef(`lunaCrescent${++crescentSeq}`).current;
  const spin = useLoop(1100, crescentEasing);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <Animated.View style={{ width: size, height: size, transform: [{ rotate }] }}>
      <Svg width={size} height={size} viewBox="0 0 40 40">
        <Defs>
          <LinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={color ?? BRAND_HEAD} />
            <Stop offset="1" stopColor={color ?? BRAND_TAIL} />
          </LinearGradient>
        </Defs>
        <Path d="M20 2 A18 18 0 1 0 20 38 A12 18 0 1 1 20 2 Z" fill={`url(#${gradId})`} />
      </Svg>
    </Animated.View>
  );
}

// C - Yildizlar: LUNA logosundaki 3 yildiz sirayla buyuyup parlar. Her
// yildiz AYNI dongu degerini kendi faz farkiyla (0.2 sn arayla) okur, boylece
// tekrarlarda aralarindaki sira hic kaymaz.
const STAR_PATH = "M5 0 L6.2 3.8 L10 5 L6.2 6.2 L5 10 L3.8 6.2 L0 5 L3.8 3.8 Z";
const STAR_CYCLE = 1200;
const STEPS = 24;
function phaseCurve(phase: number, lo: number, hi: number) {
  const inputRange: number[] = [];
  const outputRange: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const x = i / STEPS;
    const k = 0.5 - 0.5 * Math.cos(2 * Math.PI * (x - phase));
    inputRange.push(x);
    outputRange.push(lo + (hi - lo) * k);
  }
  return { inputRange, outputRange };
}
function Stars({ size, color }: { size: number; color?: string }) {
  const t = useLoop(STAR_CYCLE);
  const star = size * 0.42;
  const gap = size * 0.12;
  return (
    <View style={{ height: size, flexDirection: "row", alignItems: "center", gap }}>
      {[0, 1, 2].map((i) => {
        const phase = (i * 200) / STAR_CYCLE;
        const opacity = t.interpolate(phaseCurve(phase, 0.25, 1));
        const scale = t.interpolate(phaseCurve(phase, 0.6, 1));
        return (
          <Animated.View key={i} style={{ width: star, height: star, opacity, transform: [{ scale }] }}>
            <Svg width={star} height={star} viewBox="0 0 10 10">
              <Path d={STAR_PATH} fill={color ?? BRAND_HEAD} />
            </Svg>
          </Animated.View>
        );
      })}
    </View>
  );
}

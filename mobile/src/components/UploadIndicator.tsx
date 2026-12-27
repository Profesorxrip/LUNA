import React, { useEffect, useRef } from "react";
import { s } from "../utils/screenScale";
import { Animated, Easing, Platform, View, StyleSheet, TouchableOpacity } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { X } from "lucide-react-native";
import { a11y } from "../utils/a11y";
import { useUploadProgress, cancelUpload } from "../utils/uploadProgress";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const USE_NATIVE = Platform.OS !== "web";

interface Props {
  /** Gonderilen mesajin yerel kimligi - ilerleme buradan okunur. */
  id?: string | null;
  size?: number;
  color?: string;
  /** Verilirse halkanin arkasina yuvarlak koyu zemin konur (foto/video ustu). */
  backdrop?: boolean;
}

/** Gonderilen medyanin yukleme gostergesi (indirmedeki DownloadIndicator'in
 * esi): halka GERCEK yukleme yuzdesini gosterir - saat 12'den baslar, yukleme
 * ilerledikce dolar (donmez). Ortasinda IPTAL carpisi var (WhatsApp'taki
 * gibi): dokununca yukleme kesilir ve mesaj sohbetten kalkar. Yalnizca
 * yukleme HENUZ baslamadiysa (hazirlaniyor) kisa bir yay doner. */
export default function UploadIndicator({ id, size: rawSize = 30, color = "#FFFFFF", backdrop }: Props) {
  // Ekran olcegi (bkz. utils/screenScale.ts)
  const size = s(rawSize);
  const progress = useUploadProgress(id);
  const spin = useRef(new Animated.Value(0)).current;
  const waiting = progress === null;
  const fill = useRef(new Animated.Value(progress ?? 0.12)).current;

  useEffect(() => {
    const spinLoop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: USE_NATIVE }));
    if (!waiting) {
      spin.setValue(0);
      return;
    }
    spinLoop.start();
    return () => spinLoop.stop();
  }, [spin, waiting]);

  // Halka sicramadan, akarak dolar.
  useEffect(() => {
    const target = progress === null ? 0.12 : Math.max(0.02, Math.min(1, progress));
    Animated.timing(fill, { toValue: target, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  }, [progress, fill]);

  const stroke = Math.max(2.5, size * 0.085);
  // Carpi halkanin TAM ortasinda: kutu ile ayni merkezde, tam piksele
  // oturan (boyut farki cift sayi) mutlak konumlu bir katmanda cizilir.
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  let iconSize = Math.round(size * 0.46);
  if ((size - iconSize) % 2 !== 0) iconSize += 1;
  const ring = (
    <View style={[styles.box, { width: size, height: size }]} accessibilityRole="progressbar">
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ["-90deg", "270deg"] }) }] }]}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeOpacity={0.25} strokeWidth={stroke} fill="none" />
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={fill.interpolate({ inputRange: [0, 1], outputRange: [circumference, 0] })}
          />
        </Svg>
      </Animated.View>
      <View style={[StyleSheet.absoluteFill, styles.box]} pointerEvents="none">
        <X size={iconSize} color={color} strokeWidth={2.6} />
      </View>
    </View>
  );
  const outer = size + 12;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={a11y("cancel")}
      activeOpacity={0.6}
      disabled={!id}
      hitSlop={12}
      onPress={() => id && cancelUpload(id)}
      style={backdrop ? [styles.box, styles.backdrop, { width: outer, height: outer, borderRadius: outer / 2 }] : undefined}
    >
      {ring}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center" },
  backdrop: { backgroundColor: "rgba(0,0,0,0.55)" },
});

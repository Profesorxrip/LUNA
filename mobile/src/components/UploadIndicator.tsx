import React, { useEffect, useRef } from "react";
import { Animated, Easing, Platform, View, StyleSheet } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { ArrowUp } from "lucide-react-native";
import { useUploadProgress } from "../utils/uploadProgress";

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
 * esi): yukleme ilerledikce DOLAN, yavasca donen bir halka ve ortasinda
 * yukari akan ok. Ilerleme bilinmiyorsa halkanin ceyregi doner. */
export default function UploadIndicator({ id, size = 30, color = "#FFFFFF", backdrop }: Props) {
  const progress = useUploadProgress(id);
  const spin = useRef(new Animated.Value(0)).current;
  const arrow = useRef(new Animated.Value(0)).current;
  const fill = useRef(new Animated.Value(progress ?? 0.25)).current;

  useEffect(() => {
    const spinLoop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: USE_NATIVE }));
    const arrowLoop = Animated.loop(Animated.timing(arrow, { toValue: 1, duration: 1000, easing: Easing.inOut(Easing.quad), useNativeDriver: USE_NATIVE }));
    spinLoop.start();
    arrowLoop.start();
    return () => {
      spinLoop.stop();
      arrowLoop.stop();
    };
  }, [spin, arrow]);

  // Halka sicramadan, akarak dolar.
  useEffect(() => {
    const target = progress === null ? 0.25 : Math.max(0.06, Math.min(1, progress));
    Animated.timing(fill, { toValue: target, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  }, [progress, fill]);

  const stroke = Math.max(2.5, size * 0.085);
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const iconSize = Math.round(size * 0.5);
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
      <View style={[styles.arrowClip, { width: iconSize, height: iconSize }]}>
        <Animated.View
          style={{
            opacity: arrow.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 1, 1, 0] }),
            transform: [{ translateY: arrow.interpolate({ inputRange: [0, 1], outputRange: [iconSize * 0.7, -iconSize * 0.7] }) }],
          }}
        >
          <ArrowUp size={iconSize} color={color} strokeWidth={2.6} />
        </Animated.View>
      </View>
    </View>
  );
  if (!backdrop) return ring;
  const outer = size + 12;
  return <View style={[styles.box, styles.backdrop, { width: outer, height: outer, borderRadius: outer / 2 }]}>{ring}</View>;
}

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center" },
  backdrop: { backgroundColor: "rgba(0,0,0,0.55)" },
  arrowClip: { overflow: "hidden", alignItems: "center", justifyContent: "center" },
});

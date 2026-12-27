import React, { useEffect, useRef } from "react";
import { s } from "../utils/screenScale";
import { Animated, Easing, View, StyleSheet } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { ArrowDown, Check, Download } from "lucide-react-native";

export type DownloadState = "idle" | "downloading" | "done";

interface Props {
  state: DownloadState;
  /** 0-1; null = toplam boyut bilinmiyor (halka doner). */
  progress: number | null;
  color: string;
  size?: number;
}

/** Dosya indirme gostergesi: beklerken "indir" ikonu; indirirken dolan bir
 * halka + asagi dogru akan ok; bitince "tamam" isareti hafifce buyuyerek
 * belirir. FileMessageBubble ve DmInfoScreen'deki dosya satiri kullanir. */
export default function DownloadIndicator({ state, progress, color, size: rawSize = 26 }: Props) {
  // Ekran olcegi (bkz. utils/screenScale.ts)
  const size = s(rawSize);
  const arrow = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (state !== "downloading") return;
    arrow.setValue(0);
    spin.setValue(0);
    const arrowLoop = Animated.loop(Animated.timing(arrow, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }));
    const spinLoop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true }));
    arrowLoop.start();
    spinLoop.start();
    return () => {
      arrowLoop.stop();
      spinLoop.stop();
    };
  }, [state, arrow, spin]);

  useEffect(() => {
    if (state !== "done") return;
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 140, useNativeDriver: true }).start();
  }, [state, pop]);

  const iconSize = Math.round(size * 0.55);
  if (state === "idle") {
    return (
      <View style={[styles.box, { width: size, height: size }]}>
        <Download size={Math.round(size * 0.7)} color={color} />
      </View>
    );
  }
  if (state === "done") {
    return (
      <Animated.View style={[styles.box, { width: size, height: size, borderRadius: size / 2, backgroundColor: color, transform: [{ scale: pop }] }]}>
        <Check size={iconSize} color="#141210" strokeWidth={3} />
      </Animated.View>
    );
  }

  const stroke = 2.5;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const indeterminate = progress === null;
  const shown = indeterminate ? 0.28 : Math.max(0.04, Math.min(1, progress));
  return (
    <View style={[styles.box, { width: size, height: size }]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          // Halka ustten (saat 12) baslasin; boyut bilinmiyorsa surekli doner.
          { transform: [{ rotate: indeterminate ? spin.interpolate({ inputRange: [0, 1], outputRange: ["-90deg", "270deg"] }) : "-90deg" }] },
        ]}
      >
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeOpacity={0.25} strokeWidth={stroke} fill="none" />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={circumference * (1 - shown)}
          />
        </Svg>
      </Animated.View>
      <View style={[styles.arrowClip, { width: iconSize, height: iconSize }]}>
        <Animated.View
          style={{
            opacity: arrow.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 1, 1, 0] }),
            transform: [{ translateY: arrow.interpolate({ inputRange: [0, 1], outputRange: [-iconSize * 0.7, iconSize * 0.7] }) }],
          }}
        >
          <ArrowDown size={iconSize} color={color} strokeWidth={2.6} />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center" },
  arrowClip: { overflow: "hidden", alignItems: "center", justifyContent: "center" },
});

import type { ViewInstance } from "react-native";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";

const HALF_MS = 260;

interface Props {
  /** Su an gosterilecek icerigin adi ("logo", "clock", "voice"...). Degisince
   * eski icerik devrilip kaybolur, yenisi donerek gelir. */
  swapKey: string;
  children: React.ReactNode;
}

/** Oda ust cubugunun ortasindaki yer: LUNA logosu ile onun yerine gecen
 * seyler (oylama geri sayimi, sesli sohbetteki profil resimleri) arasinda
 * takvim yapragi gibi devrilerek gecis yapar. Ayni swapKey icinde icerik
 * degisirse (ornegin yeni biri mikrofonu acti) gecis OYNAMAZ, icerik yerinde
 * guncellenir. */
export default function TopBarFlipSwap({ swapKey, children }: Props) {
  const [shownKey, setShownKey] = useState(swapKey);
  const [phase, setPhase] = useState<"in" | "out">("in");
  // Cikis animasyonu boyunca ESKI icerik ekranda kalsin diye saklanir.
  const nodeRef = useRef<React.ReactNode>(children);
  if (shownKey === swapKey) nodeRef.current = children;
  const anim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (swapKey === shownKey) {
      const back = Animated.timing(anim, { toValue: 1, duration: HALF_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true });
      back.start();
      return () => back.stop();
    }
    setPhase("out");
    const out = Animated.timing(anim, { toValue: 0, duration: HALF_MS, easing: Easing.in(Easing.cubic), useNativeDriver: true });
    out.start(({ finished }) => {
      if (!finished) return;
      setPhase("in");
      setShownKey(swapKey);
    });
    return () => out.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swapKey, shownKey]);

  // Web'de icerik yarim piksele denk gelirse geri sayimdaki donen yapraklarla
  // sabit yarilar arasinda kayma gorunuyor - icerigi tam piksele oturt.
  const wrapRef = useRef<ViewInstance>(null);
  const snapRef = useRef({ x: 0, y: 0 });
  const [snap, setSnap] = useState({ x: 0, y: 0 });
  const measure = () => {
    if (Platform.OS !== "web") return;
    wrapRef.current?.measureInWindow((x, y) => {
      const baseX = x - snapRef.current.x;
      const baseY = y - snapRef.current.y;
      const next = { x: Math.round(baseX) - baseX, y: Math.round(baseY) - baseY };
      if (Math.abs(next.x - snapRef.current.x) < 0.01 && Math.abs(next.y - snapRef.current.y) < 0.01) return;
      snapRef.current = next;
      setSnap(next);
    });
  };

  const animatedStyle = {
    opacity: anim.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 1] }),
    transform: [
      { perspective: 400 },
      { rotateX: anim.interpolate({ inputRange: [0, 1], outputRange: [phase === "out" ? "90deg" : "-90deg", "0deg"] }) },
      { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) },
    ],
  };

  return (
    <View ref={wrapRef} onLayout={measure} pointerEvents="none" style={[styles.wrap, { transform: [{ translateX: snap.x }, { translateY: snap.y }] }]}>
      <Animated.View style={animatedStyle}>{nodeRef.current}</Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center" },
});

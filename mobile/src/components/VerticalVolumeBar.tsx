import React, { useEffect, useRef } from "react";
import { Animated, View, PanResponder, StyleSheet, LayoutChangeEvent } from "react-native";
import Icon, { IconName } from "./Icon";

interface Props {
  value: number; // 0..1
  onValueChange: (value: number) => void;
  /** Suruklerken SIK SIK cagrilir: sesi aninda uygulamak icin. Ekrani
   *  yeniden cizdirecek bir sey YAPMAMALI (yoksa cubuk takilir). */
  onLiveChange?: (value: number) => void;
  icon: IconName;
  // Ses kapalıyken (deger esigin altindaysa) dolgu/ikon rengi acik/kapali
  // farkini HEMEN gosterebilsin diye ayri tutuluyor - sadece dolgu
  // yuksekligine bakarak "acik mi kapali mi" ayirt etmek zordu.
  muted: boolean;
  /** Cubugun yuksekligi (verilmezse 200). */
  height?: number;
}

// Deneme: "ses çubukları" - yatay kaydırıcı yerine dikey, hap (kapsül)
// şeklinde bir ses seviyesi göstergesi/kaydırıcısı.
export default function VerticalVolumeBar({ value, onValueChange, onLiveChange, icon, muted, height }: Props) {
  const heightRef = useRef(1);
  // Dolgunun yuksekligi (px). Suruklerken React'i HIC yeniden cizdirmeden
  // dogrudan bu deger guncellenir - cubuk parmagi akici takip eder.
  const fillAnim = useRef(new Animated.Value(0)).current;
  const draggingRef = useRef(false);
  const valueRef = useRef(value);
  valueRef.current = value;

  // En altta birkac piksellik iz kalmasin diye deger neredeyse sifirsa
  // dolgu tamamen kaldirilir.
  function fillFor(v: number) {
    return v <= 0.02 ? 0 : heightRef.current * v;
  }

  function handleLayout(e: LayoutChangeEvent) {
    heightRef.current = e.nativeEvent.layout.height;
    if (!draggingRef.current) fillAnim.setValue(fillFor(valueRef.current));
  }

  // Disaridan gelen deger (ornegin baska yerden ses degisti) cubuga yansir;
  // suruklerken parmak onceliklidir.
  useEffect(() => {
    if (!draggingRef.current) fillAnim.setValue(fillFor(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // Disariya (oda ekrani - agir bir yeniden cizim) parmak HAREKET EDERKEN
  // haber verilmez: her haber butun oda ekranini yeniden cizdiriyor, cubuk
  // takilarak ilerliyordu (kullanici: "akıcı değil sürüklerken"). Parmak
  // kisa bir an durunca ve birakinca haber verilir - ses yine surukleme
  // sirasinda degisir, ama akicilik bozulmaz.
  const onChangeRef = useRef(onValueChange);
  onChangeRef.current = onValueChange;
  const latestRef = useRef(value);
  const onLiveRef = useRef(onLiveChange);
  onLiveRef.current = onLiveChange;
  const lastLiveAtRef = useRef(0);
  const startYRef = useRef(0);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
  }, []);

  function updateFromY(y: number) {
    const clamped = Math.max(0, Math.min(heightRef.current, y));
    const v = 1 - clamped / heightRef.current;
    latestRef.current = v;
    fillAnim.setValue(fillFor(v));
    // Ses parmakla BIRLIKTE degisir (saniyede en cok ~16 kez).
    const now = Date.now();
    if (now - lastLiveAtRef.current >= 60) {
      lastLiveAtRef.current = now;
      onLiveRef.current?.(v);
    }
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => onChangeRef.current(latestRef.current), 140);
  }
  function endDrag() {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = null;
    draggingRef.current = false;
    onChangeRef.current(latestRef.current);
  }

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // Icinde durdugu kaydirilabilir liste parmagi CALMASIN (yoksa cubuk
      // suruklenirken yarida kesiliyordu).
      onPanResponderTerminationRequest: () => false,
      // Dokunulan nokta bir kez (basista) cubugun icindeki konumdan alinir;
      // suruklerken parmagin NE KADAR oynadigi (dy) eklenir. "locationY"
      // telefonda parmak cubugun disina cikinca ziplar.
      onPanResponderGrant: (evt) => {
        draggingRef.current = true;
        startYRef.current = evt.nativeEvent.locationY;
        updateFromY(startYRef.current);
      },
      onPanResponderMove: (_evt, g) => updateFromY(startYRef.current + g.dy),
      onPanResponderRelease: endDrag,
      onPanResponderTerminate: endDrag,
    })
  ).current;

  // Dolgunun ust koseleri: dolgu alcakken yarim daire, yukseldikce 28'de sabit.
  const capRadius = fillAnim.interpolate({ inputRange: [0, 56], outputRange: [0, 28], extrapolate: "clamp" });

  return (
    <View style={[styles.wrap, height != null && { height }]} onLayout={handleLayout} {...panResponder.panHandlers}>
      <Animated.View
        pointerEvents="none"
        style={[styles.filled, { height: fillAnim, borderTopLeftRadius: capRadius, borderTopRightRadius: capRadius }]}
      />
      <View style={styles.iconWrap} pointerEvents="none">
        <Icon name={icon} size={20} color={muted ? "#6B7686" : "#FFFFFF"} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: 56,
    height: 200,
    borderRadius: 28,
    backgroundColor: "#0B1526",
    overflow: "hidden",
    justifyContent: "flex-end",
  },
  filled: {
    width: "100%",
    backgroundColor: "#2A3F5F",
  },
  iconWrap: {
    position: "absolute",
    bottom: 14,
    left: 0,
    right: 0,
    alignItems: "center",
  },
});

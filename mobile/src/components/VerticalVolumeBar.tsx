import React, { useRef, useState } from "react";
import { View, PanResponder, StyleSheet, LayoutChangeEvent } from "react-native";
import Icon, { IconName } from "./Icon";

interface Props {
  value: number; // 0..1
  onValueChange: (value: number) => void;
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
export default function VerticalVolumeBar({ value, onValueChange, icon, muted, height }: Props) {
  const heightRef = useRef(1);
  const [trackHeight, setTrackHeight] = useState(1);

  function handleLayout(e: LayoutChangeEvent) {
    heightRef.current = e.nativeEvent.layout.height;
    setTrackHeight(e.nativeEvent.layout.height);
  }

  // Suruklerken cubuk KENDI icinde aninda guncellenir; disariya (oda ekrani
  // - agir bir yeniden cizim) en fazla ~120 ms'de bir ve birakinca haber
  // verilir. Eskiden her parmak hareketinde tum oda ekrani yeniden
  // ciziliyor, cubuk takilarak ilerliyordu.
  const [dragValue, setDragValue] = useState<number | null>(null);
  const onChangeRef = useRef(onValueChange);
  onChangeRef.current = onValueChange;
  const lastSentAtRef = useRef(0);
  const latestRef = useRef(value);
  const startYRef = useRef(0);

  function updateFromY(y: number) {
    const clamped = Math.max(0, Math.min(heightRef.current, y));
    const v = 1 - clamped / heightRef.current;
    latestRef.current = v;
    setDragValue(v);
    const now = Date.now();
    if (now - lastSentAtRef.current >= 120) {
      lastSentAtRef.current = now;
      onChangeRef.current(v);
    }
  }
  function endDrag() {
    onChangeRef.current(latestRef.current);
    setDragValue(null);
  }

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // Icinde durdugu kaydirilabilir liste parmagi CALMASIN (yoksa cubuk
      // suruklenirken yarida kesiliyordu).
      onPanResponderTerminationRequest: () => false,
      // Dokunulan nokta bir kez (basista) cubugun icindeki konumdan alinir;
      // suruklerken parmagin NE KADAR oynadigi (dy) eklenir. Eskiden her
      // harekette "locationY" okunuyordu: bu deger telefonda parmak cubugun
      // disina cikinca / baska bir ogenin ustunden gecince ziplar, cubuk
      // parmagi takip etmez, yalnizca dokunulan yere atlardi.
      onPanResponderGrant: (evt) => {
        startYRef.current = evt.nativeEvent.locationY;
        updateFromY(startYRef.current);
      },
      onPanResponderMove: (_evt, g) => updateFromY(startYRef.current + g.dy),
      onPanResponderRelease: endDrag,
      onPanResponderTerminate: endDrag,
    })
  ).current;

  // En altta birkaç pikselik mavi iz kalmasin diye deger neredeyse sifirsa
  // (ornegin tam dibe degmeyen bir surukleme/tiklama ile) dolguyu tamamen
  // kaldiriyoruz - cubuk o zaman komple ust yarinin (bos) rengine donuyor.
  const shown = dragValue ?? value;
  const filledHeight = shown <= 0.02 ? 0 : trackHeight * shown;
  const capRadius = Math.min(28, filledHeight / 2);

  return (
    <View style={[styles.wrap, height != null && { height }]} onLayout={handleLayout} {...panResponder.panHandlers}>
      <View
        pointerEvents="none"
        style={[
          styles.filled,
          { height: filledHeight, borderTopLeftRadius: capRadius, borderTopRightRadius: capRadius },
        ]}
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

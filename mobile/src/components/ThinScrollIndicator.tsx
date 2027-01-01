import React, { useRef, useState } from "react";
import { Animated, LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, StyleSheet } from "react-native";

/** Listenin kenarindaki kaydirma cubugunun INCE hali.
 *
 * Telefonun kendi cubugunun kalinligi uygulamadan degistirilemiyor; bu
 * yuzden o gizlenir ve yerine 2 px'lik, yalnizca kaydirirken gorunup sonra
 * solan bu cubuk cizilir (kullanici: "biraz daha inceltebiliriz, boyle cok
 * goze batmaz").
 *
 * Kullanim: const thin = useThinScrollIndicator(); listeye {...thin.listProps}
 * verilir (kendi onContentSizeChange'in varsa icinden thin.onContentSizeChange
 * cagrilir), listenin HEMEN ardina {thin.indicator} konur. */
export function useThinScrollIndicator() {
  const layoutH = useRef(0);
  const contentH = useRef(0);
  const offsetY = useRef(0);
  const [thumbH, setThumbH] = useState(0);
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function measure(): number {
    const view = layoutH.current;
    const content = contentH.current;
    if (view <= 0 || content <= view + 1) {
      if (thumbH !== 0) setThumbH(0);
      return 0;
    }
    const h = Math.max(24, Math.round((view * view) / content));
    if (h !== thumbH) setThumbH(h);
    const ratio = Math.max(0, Math.min(1, offsetY.current / (content - view)));
    translateY.setValue(ratio * (view - h));
    return h;
  }

  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const n = e.nativeEvent;
    offsetY.current = n.contentOffset.y;
    layoutH.current = n.layoutMeasurement.height;
    contentH.current = n.contentSize.height;
    if (measure() === 0) return;
    opacity.stopAnimation();
    opacity.setValue(1);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: true }).start();
    }, 700);
  }

  return {
    listProps: {
      showsVerticalScrollIndicator: false,
      scrollEventThrottle: 16,
      onScroll,
      onLayout: (e: LayoutChangeEvent) => {
        layoutH.current = e.nativeEvent.layout.height;
        measure();
      },
    },
    onContentSizeChange: (_w: number, h: number) => {
      contentH.current = h;
      measure();
    },
    indicator:
      thumbH > 0 ? <Animated.View pointerEvents="none" style={[styles.thumb, { height: thumbH, opacity, transform: [{ translateY }] }]} /> : null,
  };
}

// Duz StyleSheet (olcek sarmalayicisindan bagimsiz ince deger icin stil burada).
const styles = StyleSheet.create({
  thumb: { position: "absolute", top: 0, right: 2, width: 2, borderRadius: 1, backgroundColor: "rgba(255,255,255,0.35)" },
});

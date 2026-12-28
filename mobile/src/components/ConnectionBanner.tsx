import React, { useEffect, useRef, useState } from "react";
import { s as scalePx } from "../utils/screenScale";
import { Animated, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Spinner from "./Spinner";
import { isConnected, onConnectionStatus } from "../services/connection";

// Sunucu baglantisi yokken ekranin ustunde cikan kucuk uyari seridi.
// Anlik kopmalarda yanip sonmesin diye baglanti SHOW_DELAY_MS boyunca
// gelmezse gosterilir; baglanti gelince kaybolur.
const SHOW_DELAY_MS = 2000;
// Serit ekranin ALTINDA, mesaj yazma kutusunun hemen ustunde durur (ust
// cubugun ustune binmesin diye). Sohbet olmayan ekranlarda da ayni yerde,
// alt sekmelerin ustunde kalir.
const BOTTOM_OFFSET = scalePx(86);

export default function ConnectionBanner() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const apply = (connected: boolean) => {
      if (timer) clearTimeout(timer);
      timer = null;
      if (connected) setVisible(false);
      else timer = setTimeout(() => setVisible(true), SHOW_DELAY_MS);
    };
    apply(isConnected());
    const off = onConnectionStatus(apply);
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    Animated.timing(opacity, { toValue: visible ? 1 : 0, duration: 220, useNativeDriver: true }).start();
  }, [visible, opacity]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.wrap, { bottom: insets.bottom + BOTTOM_OFFSET, opacity }]}
      accessibilityLiveRegion="polite"
    >
      {visible && (
        <View style={styles.pill} accessibilityRole="alert">
          <Spinner place="baglantiTesti" color="#FFFFFF" />
          <Text style={styles.text} numberOfLines={1}>
            {t("common.connectionLost")}
          </Text>
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, alignItems: "center", zIndex: 9999, elevation: 9999 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    maxWidth: "88%",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: "rgba(185,28,28,0.95)",
  },
  text: { color: "#FFFFFF", fontSize: 13, fontWeight: "600", flexShrink: 1 },
});

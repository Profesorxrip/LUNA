import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, StyleProp, Text, TextStyle, View, ViewStyle } from "react-native";

interface Props {
  // Duz yazi ya da (simge + yazilardan olusan) bir satir icerigi.
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  // Kayma hizi (piksel/saniye).
  speed?: number;
  // Basta ve sonda bekleme suresi (ms).
  pauseMs?: number;
}

const USE_NATIVE = Platform.OS !== "web";

/** Tek satirlik yazi/satir - kutuya SIGIYORSA normal durur; SIGMIYORSA kisa bir
 * beklemeden sonra sola kayip yazinin sonunu gosterir, bekler, basa geri
 * kayar ve bunu tekrarlar. Boylece cok uzun bir oda adi da kesilmeden
 * tamamen okunabilir. */
export default function MarqueeText({ children, style, containerStyle, speed = 35, pauseMs = 1500 }: Props) {
  const [boxW, setBoxW] = useState(0);
  const [textW, setTextW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const overflow = boxW > 0 && textW > boxW + 1 ? textW - boxW : 0;

  // Icerik her saniye degisebilir (orn. oda onizlemesindeki "12:37/1:00:00"
  // sayaci) - kayma her degisiklikte BASTAN baslamasin diye animasyon
  // sadece "sigiyor/sigmiyor" degisince yeniden kurulur, her turda ise
  // GUNCEL tasma miktari bu ref'ten okunur.
  const overflowRef = useRef(overflow);
  overflowRef.current = overflow;
  const textKey = typeof children === "string" ? children : null;
  const overflows = overflow > 0;

  useEffect(() => {
    x.setValue(0);
    if (!overflows) return;
    let stopped = false;
    let current: Animated.CompositeAnimation | null = null;
    const run = (to: "end" | "start") => {
      if (stopped) return;
      const dist = overflowRef.current;
      current = Animated.sequence([
        Animated.delay(pauseMs),
        Animated.timing(x, {
          toValue: to === "end" ? -dist : 0,
          duration: (dist / speed) * 1000,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: USE_NATIVE,
        }),
      ]);
      current.start(({ finished }) => finished && run(to === "end" ? "start" : "end"));
    };
    run("end");
    return () => {
      stopped = true;
      current?.stop();
    };
  }, [overflows, speed, pauseMs, x, textKey]);

  return (
    <View style={[{ overflow: "hidden" }, containerStyle]} onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}>
      {/* Genis bir satir - yazi kutuya gore SARILMADAN/kesilmeden kendi
          dogal genisliginde olculsun diye. */}
      <Animated.View style={{ flexDirection: "row", width: 10000, transform: [{ translateX: x }] }}>
        {typeof children === "string" ? (
          <Text style={[style, { flexShrink: 0 }]} numberOfLines={1} onLayout={(e) => setTextW(e.nativeEvent.layout.width)}>
            {children}
          </Text>
        ) : (
          <View style={[{ flexDirection: "row", alignItems: "center", flexShrink: 0 }, style as StyleProp<ViewStyle>]} onLayout={(e) => setTextW(e.nativeEvent.layout.width)}>
            {children}
          </View>
        )}
      </Animated.View>
    </View>
  );
}

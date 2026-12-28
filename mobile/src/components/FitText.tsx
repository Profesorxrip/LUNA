import React, { useState } from "react";
import { s as scalePx } from "../utils/screenScale";
import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from "react-native";

interface Props {
  // Duz yazi YA DA verilen yazi boyutuna gore cizilen bir satir (simgeler
  // dahil) - ikincisinde satirin tamami ayni oranda kuculur.
  children: string | ((fontSize: number) => React.ReactNode);
  // Yazinin NORMAL (en buyuk) stili - fontSize/lineHeight buradan okunur.
  style?: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  // Yazinin hemen sagina konacak ek (orn. Premium rozeti).
  trailing?: React.ReactNode;
  gap?: number;
  // Yazi en fazla bu orana kadar kuculur.
  minScale?: number;
}

/** Tek satirlik yazi - kutuya SIGIYORSA normal boyutunda durur; SIGMIYORSA
 * kesilmeden / ikinci satira gecmeden sigacagi boyuta KUCULUR. Yazinin dogal
 * genisligi gorunmez bir kopyayla olculur, kutu genisligiyle oranlanir. */
export default function FitText({ children, style, containerStyle, trailing, gap = 6, minScale = 0.5 }: Props) {
  const [boxW, setBoxW] = useState(0);
  const [naturalW, setNaturalW] = useState(0);
  const [trailingW, setTrailingW] = useState(0);

  const flat = StyleSheet.flatten(style) || {};
  const baseSize = flat.fontSize ?? 16;
  const avail = boxW - (trailing ? trailingW + gap : 0) - 2;
  let scale = 1;
  if (boxW > 0 && naturalW > 0 && naturalW > avail) scale = Math.max(minScale, avail / naturalW);
  const fontSize = Math.floor(baseSize * scale * 2) / 2;
  const sized: TextStyle = {
    fontSize,
    ...(flat.lineHeight ? { lineHeight: Math.round(flat.lineHeight * (fontSize / baseSize)) } : null),
    ...(flat.letterSpacing ? { letterSpacing: flat.letterSpacing * (fontSize / baseSize) } : null),
  };

  return (
    <View
      style={[{ flexDirection: "row", alignItems: "center", alignSelf: "stretch", minWidth: 0, overflow: "hidden" }, containerStyle]}
      onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}
    >
      {/* Olcum kopyasi - genis bir satirda, sarilmadan dogal genisligiyle. */}
      <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: scalePx(10000), flexDirection: "row", opacity: 0 }}>
        {typeof children === "string" ? (
          <Text style={[style, { flexShrink: 0 }]} numberOfLines={1} onLayout={(e) => setNaturalW(e.nativeEvent.layout.width)}>
            {children}
          </Text>
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", flexShrink: 0 }} onLayout={(e) => setNaturalW(e.nativeEvent.layout.width)}>
            {children(baseSize)}
          </View>
        )}
      </View>
      {typeof children === "string" ? (
        <Text style={[style, sized, { flexShrink: 1 }]} numberOfLines={1}>
          {children}
        </Text>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", flexShrink: 1, minWidth: 0 }}>{children(fontSize)}</View>
      )}
      {!!trailing && (
        <View style={{ marginLeft: gap }} onLayout={(e) => setTrailingW(e.nativeEvent.layout.width)}>
          {trailing}
        </View>
      )}
    </View>
  );
}

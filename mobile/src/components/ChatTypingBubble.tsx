import { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import Avatar from "./Avatar";

/** "Yaziyor..." balonu - oda sohbetindeki TypingBubble (RoomScreen.tsx) ile
 * AYNI gorunum: karsi tarafin mesaj balonu (ayni renk, kuyruk, kose) ve
 * icinde ziplayan 3 nokta. Kisi mesaji ve grup sohbetinde listenin hemen
 * altinda, bir sonraki mesajin dusecegi yerde CANLI/gecici gosterilir.
 * Grupta yazanin avatari da gorunur (avatarName verilirse). */
const BUBBLE_COLOR = "#1E293B";
const DOT_COLOR = "#F5F0E6";

function TypingDots() {
  const dots = useRef([new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)]).current;
  useEffect(() => {
    const loops = dots.map((val, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 150),
          Animated.timing(val, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(val, { toValue: 0, duration: 300, useNativeDriver: true }),
          Animated.delay((2 - i) * 150),
        ])
      )
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [dots]);
  return (
    <View style={styles.dotsRow}>
      {dots.map((val, i) => (
        <Animated.View
          key={i}
          style={[
            styles.dot,
            {
              opacity: val.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
              transform: [{ translateY: val.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }],
            },
          ]}
        />
      ))}
    </View>
  );
}

export default function ChatTypingBubble({ avatarName, avatarUrl, shiftLeft }: { avatarName?: string; avatarUrl?: string | null; shiftLeft?: number }) {
  return (
    <View style={[styles.row, shiftLeft ? { marginLeft: shiftLeft } : null]}>
      {!!avatarName && <Avatar name={avatarName} avatarUrl={avatarUrl ?? undefined} size={28} isFriend />}
      <View style={styles.bubble}>
        <Svg width={7} height={12} viewBox="0 0 7 12" style={styles.tail}>
          <Path d="M7,0 L1.8,0 Q0,0 0.907,1.556 L6.395,10.963 Q7,12 7,10.8 L7,0 Z" fill={BUBBLE_COLOR} />
        </Svg>
        <TypingDots />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 8, marginBottom: 4 },
  bubble: { backgroundColor: BUBBLE_COLOR, borderRadius: 8, borderTopLeftRadius: 0, paddingHorizontal: 12, paddingVertical: 13, position: "relative" },
  tail: { position: "absolute", top: 0, left: -6 },
  dotsRow: { flexDirection: "row", gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: DOT_COLOR },
});

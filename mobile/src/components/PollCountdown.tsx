import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";

interface Props {
  /** Oylamanin bitecegi an (sunucudan gelir). */
  deadlineMs: number;
  /** Sure dolunca cagrilir - ust cubuk tekrar logoya doner. */
  onDone?: () => void;
}

const TILE_W = 24;
const TILE_H = 32;
const HALF = TILE_H / 2;
const FLIP_MS = 480;

/** Kutunun ust ya da alt yarisi: icinde rakamin sadece o yarisi gorunur. */
function Half({ digit, color, bottom }: { digit: string; color: string; bottom?: boolean }) {
  return (
    <View style={[styles.half, bottom ? styles.halfBottom : styles.halfTop]}>
      <Text style={[styles.digit, { color }, bottom && { marginTop: -HALF }]}>{digit}</Text>
    </View>
  );
}

/** Tek bir rakam kutusu. Rakam degisince takvim yapragi gibi doner: eski
 * rakamin ust yarisi asagi dogru katlanir, ardindan yeni rakamin alt yarisi
 * yerine iner. */
function FlipDigit({ digit, color }: { digit: string; color: string }) {
  // shown: donme bitene kadar ekranda kalan ESKI rakam.
  const [shown, setShown] = useState(digit);
  const anim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (digit === shown) return;
    anim.setValue(0);
    const animation = Animated.timing(anim, {
      toValue: 1,
      duration: FLIP_MS,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    animation.start(() => setShown(digit));
    return () => animation.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digit]);

  const flipping = digit !== shown;
  const topRotate = anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["0deg", "-90deg", "-90deg"] });
  const topOpacity = anim.interpolate({ inputRange: [0, 0.5, 0.501, 1], outputRange: [1, 1, 0, 0] });
  const bottomRotate = anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["90deg", "90deg", "0deg"] });
  const bottomOpacity = anim.interpolate({ inputRange: [0, 0.499, 0.5, 1], outputRange: [0, 0, 1, 1] });

  return (
    <View style={styles.tile}>
      {/* Sabit katman: ustte YENI rakam, altta ESKI rakam. */}
      <Half digit={digit} color={color} />
      <Half digit={shown} color={color} bottom />
      {/* Donen yapraklar - SADECE donme sirasinda agacta. Dururken iki yari
          da ayni katmanda cizilir; boylece ust ve alt yari arasinda piksel
          kaymasi olmaz. */}
      {flipping && (
        <>
          <Animated.View
            style={[styles.flap, { top: 0, opacity: topOpacity, transformOrigin: "bottom", transform: [{ perspective: 220 }, { rotateX: topRotate }] }]}
          >
            <Half digit={shown} color={color} />
          </Animated.View>
          <Animated.View
            style={[styles.flap, { top: HALF, opacity: bottomOpacity, transformOrigin: "top", transform: [{ perspective: 220 }, { rotateX: bottomRotate }] }]}
          >
            <Half digit={digit} color={color} bottom />
          </Animated.View>
        </>
      )}
    </View>
  );
}

/** Oda ust cubugunda, oylama surerken LUNA logosunun YERINE gecen geri sayim
 * saati: takvim/"flip" saat gibi, kalan saniyenin her rakami ayri bir kutuda
 * (0 | 9) ve rakam degisince yaprak gibi doner. Rakamlar hep beyaz kalir
 * (kullanici istegi). Sure bitince kendini gizler (onDone) ve logo geri gelir. */
export default function PollCountdown({ deadlineMs, onDone }: Props) {
  const [now, setNow] = useState(() => Date.now());
  const doneRef = useRef(false);

  useEffect(() => {
    doneRef.current = false;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, [deadlineMs]);

  const remainingMs = Math.max(0, deadlineMs - now);
  useEffect(() => {
    if (remainingMs <= 0 && !doneRef.current) {
      doneRef.current = true;
      onDone?.();
    }
  }, [remainingMs, onDone]);

  const seconds = Math.ceil(remainingMs / 1000);
  const digits = String(seconds).padStart(2, "0").split("");
  const color = "#FFFFFF";

  return (
    <View style={styles.row} accessibilityRole="timer" accessibilityLabel={String(seconds)}>
      {digits.map((d, i) => (
        <FlipDigit key={i} digit={d} color={color} />
      ))}
    </View>
  );
}

const TILE_BG = "#1E2A3F";
const TILE_BORDER = "rgba(255,255,255,0.18)";

const styles = StyleSheet.create({
  swap: { alignItems: "center", justifyContent: "center" },
  swapClock: { position: "absolute", width: TILE_W * 2 + 4, height: TILE_H },
  row: { flexDirection: "row", gap: 4 },
  tile: { width: TILE_W, height: TILE_H },
  half: {
    width: TILE_W,
    height: HALF,
    overflow: "hidden",
    backgroundColor: TILE_BG,
    borderColor: TILE_BORDER,
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
  halfTop: { borderTopWidth: 1, borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  halfBottom: { borderBottomWidth: 1, borderBottomLeftRadius: 6, borderBottomRightRadius: 6 },
  flap: { position: "absolute", left: 0, width: TILE_W, height: HALF },
  digit: {
    width: TILE_W - 2,
    height: TILE_H,
    lineHeight: TILE_H,
    marginTop: -1,
    textAlign: "center",
    fontSize: 20,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    includeFontPadding: false,
  },
});

const SWAP_MS = 520;

/** Oda ust cubugunda logo <-> geri sayim gecisi. Oylama baslayinca logo
 * takvim yapragi gibi one dogru devrilip kaybolur, saat arkadan donerek
 * gelir; sure bitince ayni hareket tersine oynar ve logo geri gelir.
 * children = logo. deadlineMs null ya da gecmisse logo gorunur. */
export function LogoCountdownSwap({ deadlineMs, children }: { deadlineMs: number | null; children: React.ReactNode }) {
  const [active, setActive] = useState(() => deadlineMs != null && deadlineMs > Date.now());
  // Cikis animasyonu boyunca saati ekranda tutabilmek icin son sureyi sakla.
  const lastDeadlineRef = useRef<number | null>(deadlineMs);
  if (deadlineMs != null) lastDeadlineRef.current = deadlineMs;
  const anim = useRef(new Animated.Value(active ? 1 : 0)).current;
  // Saat, cikis animasyonu bitene kadar agacta kalir.
  const [mounted, setMounted] = useState(active);

  useEffect(() => {
    if (deadlineMs == null) {
      setActive(false);
      return;
    }
    const left = deadlineMs - Date.now();
    if (left <= 0) {
      setActive(false);
      return;
    }
    setActive(true);
    const timer = setTimeout(() => setActive(false), left);
    return () => clearTimeout(timer);
  }, [deadlineMs]);

  useEffect(() => {
    if (active) setMounted(true);
    const animation = Animated.timing(anim, {
      toValue: active ? 1 : 0,
      duration: SWAP_MS,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !active) setMounted(false);
    });
    return () => animation.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // Saati ekranda TAM piksele oturt: yarim piksele denk gelirse donen
  // yapraklarla sabit yarilar arasinda kayma gorunuyor.
  const wrapRef = useRef<View>(null);
  const [clockPos, setClockPos] = useState<{ left: number; top: number } | null>(null);
  const measure = () => {
    wrapRef.current?.measureInWindow((x, y, w, h) => {
      if (!w || !h) return;
      const clockW = TILE_W * 2 + 4;
      const left = Math.round(x + (w - clockW) / 2) - x;
      const top = Math.round(y + (h - TILE_H) / 2) - y;
      setClockPos((prev) => (prev && Math.abs(prev.left - left) < 0.01 && Math.abs(prev.top - top) < 0.01 ? prev : { left, top }));
    });
  };

  const logoStyle = {
    opacity: anim.interpolate({ inputRange: [0, 0.45, 0.5, 1], outputRange: [1, 1, 0, 0] }),
    transform: [
      { perspective: 400 },
      { rotateX: anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["0deg", "90deg", "90deg"] }) },
      { scale: anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.85, 0.85] }) },
    ],
  };
  const clockStyle = {
    opacity: anim.interpolate({ inputRange: [0, 0.5, 0.55, 1], outputRange: [0, 0, 1, 1] }),
    transform: [
      { perspective: 400 },
      { rotateX: anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["-90deg", "-90deg", "0deg"] }) },
      { scale: anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.85, 0.85, 1] }) },
    ],
  };

  return (
    <View ref={wrapRef} style={styles.swap} pointerEvents="none" onLayout={measure}>
      <Animated.View style={logoStyle}>{children}</Animated.View>
      {mounted && clockPos && lastDeadlineRef.current != null && (
        <Animated.View style={[styles.swapClock, clockPos, clockStyle]}>
          <PollCountdown deadlineMs={lastDeadlineRef.current} />
        </Animated.View>
      )}
    </View>
  );
}

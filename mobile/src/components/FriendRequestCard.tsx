import React, { useEffect, useRef, useState } from "react";
import { Animated, PanResponder, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import FriendRequestStrip from "./FriendRequestStrip";
import { subscribeCurrentRouteName } from "../navigation/RootNavigator";
import { getSocket } from "../services/socket";

/** Arkadaslik istegi gelince ekranin USTUNDE cikan ince serit. Kendi profil
 * sekmesi DISINDAKI her ekranda gorunur (profilde istek, tuslarin altinda
 * kalici olarak durur - bkz. UserProfileScreen). SHOW_MS sonra kendiliginden
 * kapanir; saga kaydirarak ya da saat tusuyla da kapatilir. Kapatilan istek
 * silinmez: Arkadaslar sayfasinda ve profilde durmaya devam eder. */
const SHOW_MS = 5000;

interface Incoming {
  userId: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
}

export default function FriendRequestCard() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [queue, setQueue] = useState<Incoming[]>([]);
  const current = queue[0] ?? null;
  const slide = useRef(new Animated.Value(0)).current;
  const dragX = useRef(new Animated.Value(0)).current;
  const routeRef = useRef<string | undefined>(undefined);
  const currentIdRef = useRef<string | null>(null);

  useEffect(
    () =>
      subscribeCurrentRouteName((name) => {
        routeRef.current = name;
        // Kendi profilime gectiysem istek orada gorunuyor; ustteki kart kalkar.
        if (name === "Profile") setQueue([]);
      }),
    []
  );

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => g.dx > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_e, g) => dragX.setValue(Math.max(0, g.dx)),
      onPanResponderRelease: (_e, g) => {
        if (g.dx > 80 || g.vx > 0.8) {
          const id = currentIdRef.current;
          Animated.timing(dragX, { toValue: 500, duration: 160, useNativeDriver: true }).start(() => {
            if (id) setQueue((prev) => prev.filter((q) => q.userId !== id));
          });
        } else Animated.spring(dragX, { toValue: 0, useNativeDriver: true }).start();
      },
      onPanResponderTerminate: () => Animated.spring(dragX, { toValue: 0, useNativeDriver: true }).start(),
    })
  ).current;

  useEffect(() => {
    const socket = getSocket();
    function onIncoming({ fromUserId, fromName }: { fromUserId: string; fromName: string }) {
      if (!fromUserId || routeRef.current === "Profile") return;
      setQueue((prev) => (prev.some((q) => q.userId === fromUserId) ? prev : [...prev, { userId: fromUserId, name: fromName || "", handle: null, avatarUrl: null }]));
      // Fotograf ve kullanici adi ayrica getirilir; gelmezse kart isimle gorunur.
      socket.emit("user:profile", { userId: fromUserId }, (res: any) => {
        if (!res?.ok || !res.profile) return;
        setQueue((prev) =>
          prev.map((q) =>
            q.userId === fromUserId
              ? { ...q, name: res.profile.name || q.name, handle: res.profile.handle || null, avatarUrl: res.profile.avatarUrl || null }
              : q
          )
        );
      });
    }
    // Istek geri cekilirse ya da baska yerden yanitlanirsa kart kalkar.
    function onGone({ byUserId }: { byUserId: string }) {
      setQueue((prev) => prev.filter((q) => q.userId !== byUserId));
    }
    socket.on("friend:incoming", onIncoming);
    socket.on("friend:cancelled", onGone);
    socket.on("friend:accepted", onGone);
    return () => {
      socket.off("friend:incoming", onIncoming);
      socket.off("friend:cancelled", onGone);
      socket.off("friend:accepted", onGone);
    };
  }, []);

  const currentId = current?.userId ?? null;
  useEffect(() => {
    currentIdRef.current = currentId;
    if (!currentId) return;
    slide.setValue(0);
    dragX.setValue(0);
    Animated.timing(slide, { toValue: 1, duration: 240, useNativeDriver: true }).start();
    const timer = setTimeout(() => dismiss(currentId), SHOW_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId]);

  function dismiss(userId: string) {
    Animated.timing(slide, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => {
      setQueue((prev) => prev.filter((q) => q.userId !== userId));
    });
  }

  function respond(accept: boolean) {
    if (!current) return;
    const userId = current.userId;
    getSocket().emit("friend:respond", { fromUserId: userId, accept }, () => {});
    dismiss(userId);
  }

  if (!current) return null;
  return (
    <Animated.View
      style={[
        styles.wrap,
        { top: insets.top + 8, opacity: slide, transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [-40, 0] }) }, { translateX: dragX }] },
      ]}
      accessibilityLiveRegion="polite"
      {...pan.panHandlers}
    >
      <FriendRequestStrip
        style={styles.card}
        name={current.name}
        avatarUrl={current.avatarUrl}
        onAccept={() => respond(true)}
        onDecline={() => respond(false)}
        onLater={() => dismiss(current.userId)}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, alignItems: "center", paddingHorizontal: 12, zIndex: 50 },
  card: {
    width: "100%",
    maxWidth: 456,
    shadowColor: "#000000",
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
});

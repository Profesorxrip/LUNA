import React, { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, X } from "lucide-react-native";
import Avatar from "./Avatar";
import { s as scalePx } from "../utils/screenScale";
import { getSocket } from "../services/socket";

/** Arkadaslik istegi gelince ekranin USTUNDE cikan kart: profil fotografi,
 * isim ve iki yuvarlak tus (reddet / onayla) olan ince bir serit. Uygulamanin her ekraninda
 * gorunur (bkz. App.tsx). Dokunulmazsa SHOW_MS sonra kendiliginden kapanir;
 * istek Arkadaslar sayfasindaki listede ve kisinin profilinde durmaya devam
 * eder. Arka arkaya gelen istekler sirayla gosterilir. */
const SHOW_MS = 10000;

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

  useEffect(() => {
    const socket = getSocket();
    function onIncoming({ fromUserId, fromName }: { fromUserId: string; fromName: string }) {
      if (!fromUserId) return;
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
    if (!currentId) return;
    slide.setValue(0);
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
        { top: insets.top + 8, opacity: slide, transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [-40, 0] }) }] },
      ]}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.card} accessibilityRole="alert">
        <Avatar name={current.name || "?"} size={38} avatarUrl={current.avatarUrl} />
        <View style={styles.texts}>
          <Text style={styles.name} numberOfLines={1}>
            {current.name}
          </Text>
          <Text style={styles.body} numberOfLines={1}>
            {t("friends.incomingCardShort")}
          </Text>
        </View>
        <TouchableOpacity style={styles.decline} onPress={() => respond(false)} accessibilityRole="button" accessibilityLabel={t("friends.declineRequest")} hitSlop={6}>
          <X size={s20} color="#F5F0E6" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.accept} onPress={() => respond(true)} accessibilityRole="button" accessibilityLabel={t("friends.acceptRequest")} hitSlop={6}>
          <Check size={s20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

const s20 = scalePx(20);

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, alignItems: "center", paddingHorizontal: 12, zIndex: 50 },
  card: {
    width: "100%",
    maxWidth: 456,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 32,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: "#122238",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    shadowColor: "#000000",
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
  texts: { flex: 1 },
  name: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  body: { color: "#8FA3BD", fontSize: 13, marginTop: 1 },
  accept: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "#0EA5E9" },
  decline: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.10)" },
});

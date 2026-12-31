import React, { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Avatar from "./Avatar";
import { getSocket } from "../services/socket";
import { upper } from "../utils/upper";

/** Arkadaslik istegi gelince ekranin USTUNDE cikan kart: profil fotografi,
 * isim, kullanici adi ve Onayla / Reddet tuslari. Uygulamanin her ekraninda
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
        <View style={styles.topRow}>
          <Avatar name={current.name || "?"} size={46} avatarUrl={current.avatarUrl} />
          <View style={styles.texts}>
            <Text style={styles.name} numberOfLines={1}>
              {current.name}
            </Text>
            {!!current.handle && (
              <Text style={styles.handle} numberOfLines={1}>
                @{current.handle}
              </Text>
            )}
            <Text style={styles.body} numberOfLines={1}>
              {t("friends.incomingCardShort")}
            </Text>
          </View>
        </View>
        <View style={styles.buttons}>
          <TouchableOpacity style={styles.accept} onPress={() => respond(true)} accessibilityRole="button">
            <Text style={styles.acceptText}>{upper(t("friends.acceptRequest"))}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.decline} onPress={() => respond(false)} accessibilityRole="button">
            <Text style={styles.declineText}>{upper(t("friends.declineRequest"))}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, alignItems: "center", paddingHorizontal: 12, zIndex: 50 },
  card: {
    width: "100%",
    maxWidth: 456,
    borderRadius: 20,
    padding: 14,
    backgroundColor: "#122238",
    borderWidth: 1,
    borderColor: "rgba(14,165,233,0.45)",
    shadowColor: "#000000",
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
  topRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  texts: { flex: 1 },
  name: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  handle: { color: "#8FA3BD", fontSize: 13, marginTop: 1 },
  body: { color: "#C9D6E6", fontSize: 13, marginTop: 3 },
  buttons: { flexDirection: "row", gap: 10, marginTop: 12 },
  accept: { flex: 1, borderRadius: 22, paddingVertical: 10, alignItems: "center", backgroundColor: "#0EA5E9" },
  acceptText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800", letterSpacing: 0.4 },
  decline: { flex: 1, borderRadius: 22, paddingVertical: 10, alignItems: "center", borderWidth: 1.5, borderColor: "rgba(245,240,230,0.35)" },
  declineText: { color: "#F5F0E6", fontSize: 13, fontWeight: "800", letterSpacing: 0.4 },
});

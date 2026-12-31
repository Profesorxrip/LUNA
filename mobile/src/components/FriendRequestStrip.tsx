import React from "react";
import { StyleProp, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";
import { useTranslation } from "react-i18next";
import { Check, Clock, X } from "lucide-react-native";
import Avatar from "./Avatar";
import { s as scalePx } from "../utils/screenScale";

/** Arkadaslik istegi seridi: profil fotografi, isim ve yuvarlak tuslar
 * (istege bagli saat = "daha sonra", reddet, onayla). Hem her ekranin ustunde
 * cikan kartta (FriendRequestCard) hem de profilde (UserProfileScreen)
 * AYNI gorunum kullanilir. */
interface Props {
  name: string;
  avatarUrl?: string | null;
  onAccept: () => void;
  onDecline: () => void;
  /** Verilirse saat tusu gorunur: istegi yanitlamadan sonraya birakir. */
  onLater?: () => void;
  onPressProfile?: () => void;
  style?: StyleProp<ViewStyle>;
}

const ICON = scalePx(20);

export default function FriendRequestStrip({ name, avatarUrl, onAccept, onDecline, onLater, onPressProfile, style }: Props) {
  const { t } = useTranslation();
  return (
    <View style={[styles.card, style]}>
      <TouchableOpacity style={styles.who} onPress={onPressProfile} disabled={!onPressProfile} activeOpacity={0.7}>
        <Avatar name={name || "?"} size={38} avatarUrl={avatarUrl} />
        <View style={styles.texts}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.body} numberOfLines={1}>
            {t("friends.incomingCardShort")}
          </Text>
        </View>
      </TouchableOpacity>
      {onLater && (
        <TouchableOpacity style={styles.round} onPress={onLater} accessibilityRole="button" accessibilityLabel={t("friends.laterRequest")} hitSlop={4}>
          <Clock size={ICON} color="#F5F0E6" />
        </TouchableOpacity>
      )}
      <TouchableOpacity style={styles.round} onPress={onDecline} accessibilityRole="button" accessibilityLabel={t("friends.declineRequest")} hitSlop={4}>
        <X size={ICON} color="#F5F0E6" />
      </TouchableOpacity>
      <TouchableOpacity style={[styles.round, styles.accept]} onPress={onAccept} accessibilityRole="button" accessibilityLabel={t("friends.acceptRequest")} hitSlop={4}>
        <Check size={ICON} color="#FFFFFF" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 32,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: "#122238",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
  },
  who: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  texts: { flex: 1 },
  name: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  body: { color: "#8FA3BD", fontSize: 13, marginTop: 1 },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.10)" },
  accept: { backgroundColor: "#0EA5E9" },
});

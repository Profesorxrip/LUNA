import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { X, MessageCircle, Phone } from "../scaled/lucide";
import { VideoLineIcon } from "../components/CustomIcons";
import { theme } from "../theme";
import Avatar from "../components/Avatar";
import AppBackground from "../components/AppBackground";
import { useAndroidBack } from "../utils/androidBack";
import type { DMPeer } from "./DMScreen";
import type { CallOutcomeKind } from "../hooks/useCallEngine";

interface Props {
  peer: DMPeer;
  peerAvatarUrl: string | null;
  kind: CallOutcomeKind;
  isVideo: boolean;
  onCancel: () => void;
  onMessage: () => void;
  onCallAgain: () => void;
}

const LABEL_KEY: Record<CallOutcomeKind, string> = {
  noAnswer: "dm.callOutcomeNoAnswer",
  declined: "dm.callOutcomeDeclined",
  busy: "dm.callOutcomeBusy",
};

/** Giden arama baglanamadan bittiginde (cevap yok / reddedildi / mesgul)
 * gosterilen ekran. Uyari kutusu cikarip ekrani kapatmak yerine arama
 * ekraninin yerinde durur: ne oldugu yazar, altta Iptal / Mesaj / Tekrar
 * ara tuslari bulunur (WhatsApp'taki "Cevap yok" ekrani gibi). */
export default function CallEndedScreen({ peer, peerAvatarUrl, kind, isVideo, onCancel, onMessage, onCallAgain }: Props) {
  const { t } = useTranslation();
  useAndroidBack(true, onCancel);
  return (
    <View style={styles.screen}>
      <AppBackground />
      <Text style={styles.statusTop}>{t(LABEL_KEY[kind])}</Text>
      <View style={styles.center}>
        <Text style={styles.name}>{peer.name}</Text>
        {!!peer.handle && <Text style={styles.handle}>@{peer.handle}</Text>}
        <View style={styles.avatarWrap}>
          <Avatar name={peer.name} avatarUrl={peerAvatarUrl} size={128} ring={false} />
        </View>
      </View>
      <View style={styles.row}>
        <View style={styles.item}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("dm.callOutcomeCancel")} style={styles.button} onPress={onCancel}>
            <X size={30} color="#FFFFFF" strokeWidth={2} />
          </TouchableOpacity>
          <Text style={styles.label}>{t("dm.callOutcomeCancel")}</Text>
        </View>
        <View style={styles.item}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("dm.callSendMessage")} style={styles.button} onPress={onMessage}>
            <MessageCircle size={28} color="#FFFFFF" strokeWidth={2} />
          </TouchableOpacity>
          <Text style={styles.label}>{t("dm.callSendMessage")}</Text>
        </View>
        <View style={styles.item}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("dm.callAgain")} style={[styles.button, styles.buttonCall]} onPress={onCallAgain}>
            {isVideo ? <VideoLineIcon size={26} color="#FFFFFF" strokeWidth={2.5} /> : <Phone size={27} color="#FFFFFF" />}
          </TouchableOpacity>
          <Text style={styles.label}>{t("dm.callAgain")}</Text>
        </View>
      </View>
    </View>
  );
}

// Olculer VoiceCallScreen ile ayni: isim, fotograf ve ust yazi ayni yerde
// durur, boylece arama ekranindan bu ekrana gecerken hicbir sey ziplamaz.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "transparent" },
  statusTop: { color: theme.textMuted, fontSize: 15, textAlign: "center", paddingTop: 60 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6 },
  name: { color: theme.text, fontSize: 35, fontWeight: "700", marginBottom: 16, transform: [{ translateY: -50 }] },
  handle: { color: theme.textMuted, fontSize: 14, transform: [{ translateY: -50 }] },
  avatarWrap: { transform: [{ translateY: -10 }] },
  row: { flexDirection: "row", justifyContent: "center", gap: 40, paddingBottom: 61 },
  item: { alignItems: "center", gap: 8 },
  button: { width: 70, height: 70, borderRadius: 35, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center" },
  buttonCall: { backgroundColor: "#22C55E" },
  label: { color: theme.textMuted, fontSize: 12, fontWeight: "600" },
});

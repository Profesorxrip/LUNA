import { a11y } from "../utils/a11y";
import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Image, ScrollView } from "react-native";
import * as Clipboard from "expo-clipboard";
import { LinearGradient } from "expo-linear-gradient";
import { Check, Copy, Send } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import FitText from "./FitText";
import ShareAppsRow from "./ShareAppsRow";
import { colorForName } from "./Avatar";
import { getSocket } from "../services/socket";
import { profileShareLink } from "../utils/profileLink";
import { upper } from "../utils/upper";

const ACCENT = "#0EA5E9";
const TEXT = "#F5F0E6";
const MUTED = "#9A8F80";

export interface ShareFriend {
  userId: string;
  name: string;
  avatarUrl: string;
}

interface Props {
  name: string;
  handle: string;
  friends: ShareFriend[];
}

/** Profil "Paylas" kutusunun icerigi (UserProfileScreen'deki alt sayfada):
 * kopyalanabilir profil linki (herkeste acilan https linki - bkz.
 * utils/profileLink.ts; uygulamada RootNavigator.tsx profili acar), LUNA'daki
 * arkadaslara DM olarak gonderme ve diger uygulamalar (ShareAppsRow). */
export default function ShareProfileContent({ name, handle, friends }: Props) {
  const { t } = useTranslation();
  const link = profileShareLink(handle);
  const shareText = t("shareProfile.inviteText", { name, handle, link });
  const [copied, setCopied] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [sentCount, setSentCount] = useState(0);

  async function copyLink() {
    await Clipboard.setStringAsync(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function toggleFriend(userId: string) {
    setSentCount(0);
    setSelected((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]));
  }

  async function sendToSelected() {
    if (selected.length === 0 || sending) return;
    setSending(true);
    const socket = getSocket();
    const results = await Promise.all(
      selected.map(
        (toUserId) =>
          new Promise<boolean>((resolve) => {
            socket.emit("dm:send", { toUserId, text: shareText }, (res: any) => resolve(!!res?.ok));
            setTimeout(() => resolve(false), 8000);
          })
      )
    );
    setSending(false);
    const ok = results.filter(Boolean).length;
    setSentCount(ok);
    setSelected((prev) => prev.filter((_, i) => !results[i]));
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{upper(t("shareProfile.title"))}</Text>

      {/* Profil linki + kopyala */}
      <View style={styles.linkBox}>
        <View style={styles.linkTextWrap}>
          <Text style={styles.linkLabel}>{t("shareProfile.linkLabel")}</Text>
          <FitText style={styles.linkValue} minScale={0.6}>
            {link}
          </FitText>
        </View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("copyLink")} style={[styles.copyButton, copied && styles.copyButtonDone]} onPress={copyLink} hitSlop={8}>
          {copied ? <Check size={18} color="#FFFFFF" strokeWidth={2.5} /> : <Copy size={18} color={TEXT} strokeWidth={2} />}
        </TouchableOpacity>
      </View>

      {/* LUNA'daki arkadaslara DM olarak gonder */}
      <Text style={styles.sectionLabel}>{t("shareProfile.sendInApp")}</Text>
      {friends.length === 0 ? (
        <Text style={styles.emptyText}>{t("shareProfile.noFriends")}</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.friendsRow}>
          {friends.map((f) => {
            const isSel = selected.includes(f.userId);
            return (
              <TouchableOpacity key={f.userId} style={styles.friendItem} activeOpacity={0.8} onPress={() => toggleFriend(f.userId)}>
                <View style={[styles.friendRing, isSel && styles.friendRingSelected]}>
                  <View style={[styles.friendAvatar, !f.avatarUrl && { backgroundColor: colorForName(f.name) }]}>
                    {f.avatarUrl ? (
                      <Image source={{ uri: f.avatarUrl }} style={styles.friendAvatarImage} />
                    ) : (
                      <Text style={styles.friendInitial}>{upper(f.name.charAt(0))}</Text>
                    )}
                  </View>
                  {isSel && (
                    <View style={styles.friendCheck}>
                      <Check size={11} color="#FFFFFF" strokeWidth={3.5} />
                    </View>
                  )}
                </View>
                <FitText style={[styles.friendName, isSel && { color: "#FFFFFF" }]} containerStyle={{ justifyContent: "center" }} minScale={0.65}>
                  {f.name.split(" ")[0]}
                </FitText>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}
      {(selected.length > 0 || sentCount > 0) && (
        <TouchableOpacity
          style={styles.sendButton}
          activeOpacity={0.85}
          disabled={selected.length === 0 || sending}
          onPress={sendToSelected}
        >
          <LinearGradient colors={[ACCENT, "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.sendBorder}>
            <View style={styles.sendInner}>
              {selected.length === 0 ? (
                <>
                  <Send size={15} color="#FFFFFF" strokeWidth={2.2} />
                  <Text style={styles.sendText}>{upper(t("shareProfile.sent", { count: sentCount }))}</Text>
                </>
              ) : (
                <>
                  <Send size={15} color="#FFFFFF" strokeWidth={2.2} />
                  <Text style={styles.sendText}>
                    {upper(sending ? t("shareProfile.sending") : t("shareProfile.sendCount", { count: selected.length }))}
                  </Text>
                </>
              )}
            </View>
          </LinearGradient>
        </TouchableOpacity>
      )}

      <Text style={styles.sectionLabel}>{t("shareRoom.shareWithApp")}</Text>
      <ShareAppsRow
        text={shareText}
        link={link}
        caption={t("shareProfile.inviteCaption", { name, handle })}
        instagramCopiedBody={t("shareProfile.instagramCopiedBody")}
        tiktokCopiedBody={t("shareProfile.tiktokCopiedBody")}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%", paddingHorizontal: 18, paddingTop: 2 },
  title: { color: TEXT, fontSize: 16, fontWeight: "800", letterSpacing: 0.6, textAlign: "center", marginBottom: 16 },
  linkBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#0B1220",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    paddingLeft: 16,
    paddingRight: 10,
    paddingVertical: 10,
    gap: 12,
    marginTop: 0,
  },
  linkTextWrap: { flex: 1, minWidth: 0 },
  linkLabel: { color: MUTED, fontSize: 11, fontWeight: "700", letterSpacing: 0.4 },
  linkValue: { color: TEXT, fontSize: 15, fontWeight: "700", marginTop: 2 },
  copyButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#26262B", alignItems: "center", justifyContent: "center" },
  copyButtonDone: { backgroundColor: ACCENT },
  sectionLabel: { color: MUTED, fontSize: 12, fontWeight: "700", letterSpacing: 0.4, marginTop: 22, marginBottom: 12 },
  emptyText: { color: MUTED, fontSize: 13 },
  friendsRow: { gap: 14, paddingRight: 6 },
  friendItem: { width: 60, alignItems: "center", gap: 6 },
  friendRing: { width: 58, height: 58, borderRadius: 29, borderWidth: 2, borderColor: "transparent", alignItems: "center", justifyContent: "center" },
  friendRingSelected: { borderColor: ACCENT },
  friendAvatar: { width: 50, height: 50, borderRadius: 25, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  friendAvatarImage: { width: "100%", height: "100%" },
  friendInitial: { color: "#FFFFFF", fontWeight: "800", fontSize: 18 },
  friendCheck: {
    position: "absolute",
    right: -1,
    bottom: -1,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: ACCENT,
    borderWidth: 2,
    borderColor: "#15202B",
    alignItems: "center",
    justifyContent: "center",
  },
  friendName: { color: MUTED, fontSize: 12, fontWeight: "600" },
  sendButton: { marginTop: 14 },
  sendBorder: { borderRadius: 999, padding: 1.5 },
  sendInner: {
    borderRadius: 999,
    backgroundColor: "#000000",
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  sendText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800", letterSpacing: 0.4 },
});

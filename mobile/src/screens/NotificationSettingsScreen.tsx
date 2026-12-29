import { st } from "../utils/safeTop";
import BackIcon from "../components/BackIcon";
import React, { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Modal } from "react-native";
import { useTranslation } from "react-i18next";
import { useFonts, BebasNeue_400Regular } from "@expo-google-fonts/bebas-neue";
import { UserPlus, MessageCircle, Phone, DoorOpen, Heart, Megaphone, Moon } from "../scaled/lucide";
import Icon from "../components/Icon";
import { triggerHaptic } from "../utils/haptics";
import { upper } from "../utils/upper";
import {
  NotificationCategory,
  isNotificationCategoryEnabled,
  loadNotificationPrefsFromServer,
  setNotificationCategoryEnabled,
  QuietHours,
  DEFAULT_QUIET_HOURS,
  loadQuietHours,
  saveQuietHours,
} from "../utils/notificationSettings";
import { showAlert } from "../components/CustomAlert";

const ROW_ICON_COLOR = "#FFFFFF";
const PILL_TRACK_ON = "#38BDF8";

interface Props {
  onBack: () => void;
}

// 00:00, 00:30, ... 23:30
const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

const CATEGORIES: { key: NotificationCategory; icon: React.ReactNode; titleKey: string; noteKey: string }[] = [
  { key: "friendRequests", icon: <UserPlus size={26} color={ROW_ICON_COLOR} strokeWidth={2} />, titleKey: "notifications.friendRequests", noteKey: "notifications.friendRequestsNote" },
  { key: "messages", icon: <MessageCircle size={26} color={ROW_ICON_COLOR} strokeWidth={2} />, titleKey: "notifications.messages", noteKey: "notifications.messagesNote" },
  { key: "calls", icon: <Phone size={26} color={ROW_ICON_COLOR} strokeWidth={2} />, titleKey: "notifications.calls", noteKey: "notifications.callsNote" },
  { key: "roomInvites", icon: <DoorOpen size={26} color={ROW_ICON_COLOR} strokeWidth={2} />, titleKey: "notifications.roomInvites", noteKey: "notifications.roomInvitesNote" },
  { key: "postActivity", icon: <Heart size={26} color={ROW_ICON_COLOR} strokeWidth={2} />, titleKey: "notifications.postActivity", noteKey: "notifications.postActivityNote" },
  { key: "announcements", icon: <Megaphone size={26} color={ROW_ICON_COLOR} strokeWidth={2} />, titleKey: "notifications.announcements", noteKey: "notifications.announcementsNote" },
];

/** Bildirim kategorisi bazli acik/kapali ayarlar - ProfileScreen.tsx'teki
 * SwitchRow (duz mavi "hap" anahtar) ile AYNI gorsel dil. Tercihler
 * sunucuda tutulur (bkz. notificationSettings.ts, migration 0060). */
export default function NotificationSettingsScreen({ onBack }: Props) {
  const { t } = useTranslation();
  const [fontsLoaded] = useFonts({ BebasNeue_400Regular });
  const [values, setValues] = useState<Partial<Record<NotificationCategory, boolean>>>({});

  useEffect(() => {
    (async () => {
      const entries = await Promise.all(CATEGORIES.map(async (c) => [c.key, await isNotificationCategoryEnabled(c.key)] as const));
      setValues(Object.fromEntries(entries));
      // Asil kayit sunucuda - baska telefonda degistirildiyse onu goster.
      const server = await loadNotificationPrefsFromServer();
      if (server) setValues(server);
    })();
  }, []);

  // Rahatsiz etme saatleri: bu aralikta hicbir bildirim gelmez (sunucu
  // gondermez, bkz. migration 0064). Saat secimi yarim saatlik liste.
  const [quiet, setQuiet] = useState<QuietHours>(DEFAULT_QUIET_HOURS);
  const quietRef = useRef<QuietHours>(DEFAULT_QUIET_HOURS);
  const [pickerFor, setPickerFor] = useState<"start" | "end" | null>(null);

  useEffect(() => {
    loadQuietHours().then((q) => {
      if (!q) return;
      quietRef.current = q;
      setQuiet(q);
    });
  }, []);

  function applyQuiet(patch: Partial<QuietHours>) {
    triggerHaptic();
    const previous = quietRef.current;
    const next = { ...previous, ...patch };
    quietRef.current = next;
    setQuiet(next);
    saveQuietHours(next).then((ok) => {
      if (ok) return;
      quietRef.current = previous;
      setQuiet(previous);
      showAlert(t("userProfile.historySaveFailed"));
    });
  }

  function toggle(category: NotificationCategory) {
    triggerHaptic();
    const next = !values[category];
    setValues((prev) => ({ ...prev, [category]: next }));
    setNotificationCategoryEnabled(category, next).then((ok) => {
      if (ok) return;
      setValues((prev) => ({ ...prev, [category]: !next }));
      showAlert(t("userProfile.historySaveFailed"));
    });
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.back")} onPress={onBack} hitSlop={10} style={styles.backTouch}>
          <BackIcon color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={[styles.title, fontsLoaded && styles.titleFontLoaded]}>{upper(t("notifications.title"))}</Text>
        <View style={styles.headerSpacer} />
      </View>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {CATEGORIES.map((c) => {
          const value = values[c.key] ?? true;
          return (
            <TouchableOpacity key={c.key} style={styles.row} activeOpacity={0.8} onPress={() => toggle(c.key)}>
              <View style={styles.rowIcon}>{c.icon}</View>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{t(c.titleKey)}</Text>
                <Text style={styles.rowNote}>{t(c.noteKey)}</Text>
              </View>
              <View style={[styles.pillTrack, value && styles.pillTrackOn]}>
                <View style={[styles.pillThumb, value ? styles.pillThumbOn : styles.pillThumbOff]} />
              </View>
            </TouchableOpacity>
          );
        })}
        <View style={styles.divider} />
        <TouchableOpacity style={styles.row} activeOpacity={0.8} onPress={() => applyQuiet({ enabled: !quiet.enabled })}>
          <View style={styles.rowIcon}>
            <Moon size={26} color={ROW_ICON_COLOR} strokeWidth={2} />
          </View>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>{t("notifications.quietHours")}</Text>
            <Text style={styles.rowNote}>{t("notifications.quietHoursNote")}</Text>
          </View>
          <View style={[styles.pillTrack, quiet.enabled && styles.pillTrackOn]}>
            <View style={[styles.pillThumb, quiet.enabled ? styles.pillThumbOn : styles.pillThumbOff]} />
          </View>
        </TouchableOpacity>
        {quiet.enabled && (
          <View style={styles.timeRow}>
            <TouchableOpacity style={styles.timeBox} activeOpacity={0.8} onPress={() => setPickerFor("start")}>
              <Text style={styles.timeLabel}>{t("notifications.quietStart")}</Text>
              <Text style={styles.timeValue}>{quiet.start}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.timeBox} activeOpacity={0.8} onPress={() => setPickerFor("end")}>
              <Text style={styles.timeLabel}>{t("notifications.quietEnd")}</Text>
              <Text style={styles.timeValue}>{quiet.end}</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
      <Modal visible={pickerFor !== null} transparent animationType="fade" onRequestClose={() => setPickerFor(null)}>
        <TouchableOpacity style={styles.pickerBackdrop} activeOpacity={1} onPress={() => setPickerFor(null)}>
          <TouchableOpacity style={styles.pickerCard} activeOpacity={1} onPress={() => {}}>
            <Text style={styles.pickerTitle}>{pickerFor === "end" ? t("notifications.quietEnd") : t("notifications.quietStart")}</Text>
            <ScrollView style={styles.pickerList} showsVerticalScrollIndicator={false}>
              {TIME_OPTIONS.map((time) => {
                const selected = pickerFor !== null && quiet[pickerFor] === time;
                return (
                  <TouchableOpacity
                    key={time}
                    style={[styles.pickerItem, selected && styles.pickerItemSelected]}
                    onPress={() => {
                      const field = pickerFor;
                      setPickerFor(null);
                      if (field) applyQuiet({ [field]: time });
                    }}
                  >
                    <Text style={[styles.pickerItemText, selected && styles.pickerItemTextSelected]}>{time}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "transparent" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingTop: st(54),
    paddingBottom: 14,
  },
  backTouch: { width: 36, height: 36, alignItems: "flex-start", justifyContent: "center" },
  headerSpacer: { width: 36 },
  scrollContent: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 48 },
  title: { color: "#FFFFFF", fontSize: 16, fontWeight: "800", letterSpacing: 0.3 },
  titleFontLoaded: { fontFamily: "BebasNeue_400Regular", fontWeight: "400", fontSize: 22, letterSpacing: 1.4 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14 },
  rowIcon: { width: 32, alignItems: "center", justifyContent: "center" },
  rowText: { flex: 1 },
  rowTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  rowNote: { color: "rgba(255,255,255,0.6)", fontSize: 12.5, fontWeight: "500", marginTop: 3, lineHeight: 16 },
  pillTrack: { width: 46, height: 26, borderRadius: 13, backgroundColor: "rgba(255,255,255,0.15)", justifyContent: "center" },
  pillTrackOn: { backgroundColor: PILL_TRACK_ON },
  pillThumb: { position: "absolute", width: 20, height: 20, borderRadius: 10, backgroundColor: "#FFFFFF" },
  pillThumbOff: { left: 3 },
  pillThumbOn: { right: 3 },
  divider: { height: 1, backgroundColor: "rgba(255,255,255,0.12)", marginVertical: 10 },
  timeRow: { flexDirection: "row", gap: 12, marginLeft: 46, marginTop: 4 },
  timeBox: { flex: 1, backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 },
  timeLabel: { color: "rgba(255,255,255,0.6)", fontSize: 12, fontWeight: "600" },
  timeValue: { color: "#FFFFFF", fontSize: 22, fontWeight: "800", marginTop: 2 },
  pickerBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
  pickerCard: { width: 240, maxHeight: 420, backgroundColor: "#122238", borderRadius: 20, paddingVertical: 16 },
  pickerTitle: { color: "#FFFFFF", fontSize: 15, fontWeight: "800", textAlign: "center", marginBottom: 8 },
  pickerList: { flexGrow: 0 },
  pickerItem: { paddingVertical: 11, alignItems: "center" },
  pickerItemSelected: { backgroundColor: "rgba(56,189,248,0.18)" },
  pickerItemText: { color: "rgba(255,255,255,0.75)", fontSize: 17, fontWeight: "600" },
  pickerItemTextSelected: { color: "#38BDF8", fontWeight: "800" },
});

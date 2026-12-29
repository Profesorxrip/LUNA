import { st } from "../utils/safeTop";
import BackIcon from "../components/BackIcon";
import { s as scalePx } from "../utils/screenScale";
import React, { useCallback, useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, FlatList, TextInput, Image } from "react-native";
import { useTranslation } from "react-i18next";
import { useFonts, BebasNeue_400Regular } from "@expo-google-fonts/bebas-neue";
import { supabase } from "../services/supabase";
import Avatar from "../components/Avatar";
import Icon from "../components/Icon";
import LoadingView from "../components/LoadingView";
import { showAlert } from "../components/CustomAlert";
import { upper } from "../utils/upper";

interface Props {
  onBack: () => void;
}

type Status = "new" | "reviewing" | "closed";

interface ReportRow {
  id: string;
  created_at: string;
  status: Status;
  category: string;
  details: string | null;
  context_type: string | null;
  context_id: string | null;
  evidence: Record<string, any> | null;
  resolution_note: string | null;
  reporter_id: string | null;
  reporter_name: string | null;
  reporter_handle: string | null;
  target_id: string | null;
  target_name: string | null;
  target_handle: string | null;
  target_avatar_url: string | null;
  target_banned: boolean;
  target_report_count: number;
}

const MUTED = "rgba(255,255,255,0.6)";
const CARD = "#15202B";
const DANGER = "#EF4444";

const CATEGORY_LABEL: Record<string, string> = {
  harassment: "report.catHarassment",
  spam: "report.catSpam",
  inappropriate: "report.catInappropriate",
  fakeAccount: "report.catFakeAccount",
  other: "report.catOther",
};
const KNOWN_CONTEXTS = ["dm", "group", "room", "room_message", "dm_message", "group_message", "profile", "post"];

/** Ayarlar > "Sikayet Yonetimi" - SADECE yonetici hesabi (profiles.is_admin)
 * gorebilir; yetki veritabaninda denetlenir (admin_* fonksiyonlari, bkz.
 * migration 0072). Sikayetleri duruma gore listeler; incelemeye alma,
 * kapatma, yeniden acma ve hesabi uzaklastirma / uzaklastirmayi kaldirma. */
export default function AdminReportsScreen({ onBack }: Props) {
  const { t, i18n } = useTranslation();
  const [fontsLoaded] = useFonts({ BebasNeue_400Regular });
  const [status, setStatus] = useState<Status>("new");
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (which: Status) => {
    setLoading(true);
    const { data, error } = await supabase.rpc("admin_list_reports", { p_status: which, p_limit: 100 });
    setLoading(false);
    if (error) {
      setDenied(true);
      setRows([]);
      return;
    }
    setDenied(false);
    setRows((data as ReportRow[]) || []);
  }, []);

  useEffect(() => {
    load(status);
  }, [status, load]);

  async function changeStatus(row: ReportRow, next: Status) {
    setBusyId(row.id);
    const { error } = await supabase.rpc("admin_set_report_status", {
      p_id: row.id,
      p_status: next,
      p_note: (notes[row.id] || "").trim() || null,
    });
    setBusyId(null);
    if (error) return showAlert(t("admin.actionFailed"));
    setRows((prev) => prev.filter((r) => r.id !== row.id));
  }

  function toggleBan(row: ReportRow) {
    if (!row.target_id) return;
    const run = async () => {
      setBusyId(row.id);
      const { error } = await supabase.rpc("admin_set_user_banned", {
        p_user: row.target_id,
        p_banned: !row.target_banned,
        p_reason: (notes[row.id] || "").trim() || t(CATEGORY_LABEL[row.category] || "report.catOther"),
      });
      setBusyId(null);
      if (error) return showAlert(t("admin.actionFailed"));
      setRows((prev) => prev.map((r) => (r.target_id === row.target_id ? { ...r, target_banned: !row.target_banned } : r)));
    };
    if (row.target_banned) return void run();
    showAlert(t("admin.banConfirmTitle"), t("admin.banConfirmBody", { name: row.target_name || t("admin.unknownUser") }), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("admin.ban"), style: "destructive", onPress: run },
    ]);
  }

  function contextLabel(row: ReportRow): string {
    const key = row.context_type && KNOWN_CONTEXTS.includes(row.context_type) ? row.context_type : "other";
    const label = t(`admin.ctx_${key}`);
    const roomTitle = row.evidence?.roomTitle;
    if (roomTitle) return `${label} · ${roomTitle}`;
    if ((key === "room" || key === "room_message") && row.context_id) return `${label} · ${row.context_id}`;
    return label;
  }

  function renderRow({ item }: { item: ReportRow }) {
    const busy = busyId === item.id;
    const evidenceImages: string[] = Array.isArray(item.evidence?.imageUrls) ? item.evidence!.imageUrls.filter((u: unknown) => typeof u === "string").slice(0, 4) : [];
    const evidenceText: string | null =
      item.evidence?.text || (item.evidence?.mediaUrl ? item.evidence.mediaUrl : null) || (evidenceImages.length > 0 ? t("admin.evidencePhotos", { count: evidenceImages.length }) : null);
    const when = new Date(item.created_at).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" });
    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <Avatar name={item.target_name || "?"} avatarUrl={item.target_avatar_url} size={44} />
          <View style={styles.cardTopText}>
            <Text style={styles.label}>{t("admin.reported")}</Text>
            <Text style={styles.name} numberOfLines={1}>
              {item.target_name || t("admin.unknownUser")}
              {item.target_handle ? `  @${item.target_handle}` : ""}
            </Text>
            {item.target_banned && <Text style={styles.bannedTag}>{t("admin.banned")}</Text>}
          </View>
        </View>

        <View style={styles.categoryPill}>
          <Text style={styles.categoryText}>{t(CATEGORY_LABEL[item.category] || "report.catOther")}</Text>
        </View>
        {!!item.details && item.details !== item.category && <Text style={styles.details}>{item.details}</Text>}

        <Text style={styles.meta}>
          {t("admin.where")}: {contextLabel(item)}
        </Text>
        <Text style={styles.meta}>
          {t("admin.reporter")}: {item.reporter_name || t("admin.unknownUser")}
          {item.reporter_handle ? ` @${item.reporter_handle}` : ""} · {when}
        </Text>
        {item.target_id && <Text style={styles.meta}>{t("admin.totalReports", { count: Number(item.target_report_count) || 0 })}</Text>}

        <View style={styles.evidenceBox}>
          <Text style={styles.label}>
            {t("admin.evidence")}
            {item.evidence ? ` · ${t(item.evidence.verified ? "admin.evidenceVerified" : "admin.evidenceUnverified")}` : ""}
          </Text>
          <Text style={[styles.evidenceText, !evidenceText && styles.evidenceEmpty]}>
            {evidenceText ? `${item.evidence?.fromName ? item.evidence.fromName + ": " : ""}${evidenceText}` : t("admin.noEvidence")}
          </Text>
          {evidenceImages.length > 0 && (
            <View style={{ flexDirection: "row", gap: scalePx(6), marginTop: scalePx(4) }}>
              {evidenceImages.map((url) => (
                <Image key={url} source={{ uri: url }} style={{ width: scalePx(64), height: scalePx(64), borderRadius: scalePx(8), backgroundColor: "rgba(255,255,255,0.08)" }} />
              ))}
            </View>
          )}
        </View>

        {!!item.resolution_note && (
          <Text style={styles.meta}>
            {t("admin.note")}: {item.resolution_note}
          </Text>
        )}
        {status !== "closed" && (
          <TextInput
            style={styles.noteInput}
            value={notes[item.id] || ""}
            onChangeText={(v) => setNotes((prev) => ({ ...prev, [item.id]: v }))}
            placeholder={t("admin.notePlaceholder")}
            placeholderTextColor={MUTED}
            maxLength={300}
          />
        )}

        <View style={[styles.actions, busy && styles.actionsBusy]}>
          {status === "new" && (
            <TouchableOpacity style={styles.actionBtn} disabled={busy} onPress={() => changeStatus(item, "reviewing")} accessibilityRole="button">
              <Text style={styles.actionText}>{t("admin.markReviewing")}</Text>
            </TouchableOpacity>
          )}
          {status !== "closed" ? (
            <TouchableOpacity style={[styles.actionBtn, styles.actionPrimary]} disabled={busy} onPress={() => changeStatus(item, "closed")} accessibilityRole="button">
              <Text style={[styles.actionText, styles.actionPrimaryText]}>{t("admin.close")}</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.actionBtn} disabled={busy} onPress={() => changeStatus(item, "new")} accessibilityRole="button">
              <Text style={styles.actionText}>{t("admin.reopen")}</Text>
            </TouchableOpacity>
          )}
          {!!item.target_id && (
            <TouchableOpacity style={[styles.actionBtn, !item.target_banned && styles.actionDanger]} disabled={busy} onPress={() => toggleBan(item)} accessibilityRole="button">
              <Text style={[styles.actionText, !item.target_banned && styles.actionDangerText]}>
                {t(item.target_banned ? "admin.unban" : "admin.ban")}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  const tabs: { key: Status; label: string }[] = [
    { key: "new", label: t("admin.tabNew") },
    { key: "reviewing", label: t("admin.tabReviewing") },
    { key: "closed", label: t("admin.tabClosed") },
  ];

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.back")} onPress={onBack} hitSlop={10} style={styles.backTouch}>
          <BackIcon color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={[styles.title, fontsLoaded && styles.titleFontLoaded]}>{upper(t("admin.title"))}</Text>
        <View style={styles.headerSpacer} />
      </View>
      <View style={styles.tabs}>
        {tabs.map((tab) => (
          <TouchableOpacity
            key={tab.key}
            style={[styles.tab, status === tab.key && styles.tabActive]}
            onPress={() => setStatus(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: status === tab.key }}
          >
            <Text style={[styles.tabText, status === tab.key && styles.tabTextActive]}>{tab.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.listContent}
        renderItem={renderRow}
        onRefresh={() => load(status)}
        refreshing={false}
        ListEmptyComponent={
          loading ? <LoadingView /> : <Text style={styles.emptyText}>{t(denied ? "admin.notAdmin" : "admin.empty")}</Text>
        }
      />
    </View>
  );
}

// Baslik duzeni BlockedUsersScreen.tsx ile AYNI.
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
  title: { color: "#FFFFFF", fontSize: 16, fontWeight: "800", letterSpacing: 0.3 },
  titleFontLoaded: { fontFamily: "BebasNeue_400Regular", fontWeight: "400", fontSize: 22, letterSpacing: 1.4 },
  tabs: { flexDirection: "row", gap: 8, paddingHorizontal: 20, paddingBottom: 6 },
  tab: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: "center", backgroundColor: "rgba(255,255,255,0.08)" },
  tabActive: { backgroundColor: "#FFFFFF" },
  tabText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
  tabTextActive: { color: "#0B1B33", fontWeight: "800" },
  listContent: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 48, flexGrow: 1, gap: 12 },
  emptyText: { color: MUTED, fontSize: 14, fontWeight: "500", textAlign: "center", marginTop: 60 },
  card: { backgroundColor: CARD, borderRadius: 14, padding: 14, gap: 6 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 4 },
  cardTopText: { flex: 1 },
  label: { color: MUTED, fontSize: 11, fontWeight: "600" },
  name: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  bannedTag: { color: DANGER, fontSize: 12, fontWeight: "700", marginTop: 2 },
  categoryPill: { alignSelf: "flex-start", backgroundColor: "rgba(56,189,248,0.16)", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  categoryText: { color: "#7DD3FC", fontSize: 12, fontWeight: "700" },
  details: { color: "#FFFFFF", fontSize: 14 },
  meta: { color: MUTED, fontSize: 12 },
  evidenceBox: { backgroundColor: "rgba(0,0,0,0.35)", borderRadius: 10, padding: 10, gap: 4, marginTop: 4 },
  evidenceText: { color: "#FFFFFF", fontSize: 14 },
  evidenceEmpty: { color: MUTED, fontStyle: "italic" },
  noteInput: {
    backgroundColor: "rgba(0,0,0,0.35)",
    borderRadius: 10,
    color: "#FFFFFF",
    fontSize: 13,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 4,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  actionsBusy: { opacity: 0.5 },
  actionBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: "rgba(255,255,255,0.1)" },
  actionText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  actionPrimary: { backgroundColor: "#FFFFFF" },
  actionPrimaryText: { color: "#0B1B33" },
  actionDanger: { backgroundColor: "rgba(239,68,68,0.18)" },
  actionDangerText: { color: "#FCA5A5" },
});

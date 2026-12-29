import type { ViewInstance } from "react-native";
import BackIcon from "../components/BackIcon";
import { st } from "../utils/safeTop";
import React, { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Modal, Dimensions } from "react-native";
import { useTranslation } from "react-i18next";
import { useFonts, BebasNeue_400Regular } from "@expo-google-fonts/bebas-neue";
import { MapPin, MailPlus, MessageCircle, Phone, CheckCheck, CircleDot, Ban, Download, FileText, ShieldCheck } from "../scaled/lucide";
import Icon from "../components/Icon";
import Spinner from "../components/Spinner";
import { showAlert } from "../components/CustomAlert";
import { supabase } from "../services/supabase";
import { getSocket } from "../services/socket";
import { triggerHaptic } from "../utils/haptics";
import { upper } from "../utils/upper";
import { isHideLocationEnabled, setHideLocationEnabled } from "../utils/locationSettings";
import { exportMyData } from "../utils/exportData";

const ROW_ICON_COLOR = "#FFFFFF";
const PILL_TRACK_ON = "#38BDF8";

type Restriction = "everyone" | "friends" | "none";
type RestrictionField = "invite_restriction" | "message_restriction" | "call_restriction";

interface Props {
  onBack: () => void;
  onOpenBlocked: () => void;
  onOpenPrivacyPolicy: () => void;
  onOpenTerms: () => void;
}

/** Ayarlar > Gizlilik - gizlilikle ilgili HER SEY tek sayfada: konum,
 * davetler, kim mesaj atabilir / arayabilir, "goruldu" bilgisi, cevrimici
 * durumu, engellenenler, verilerimi indir ve yasal metinler. Gorsel dil
 * NotificationSettingsScreen.tsx ile AYNI (ikon + baslik + aciklama +
 * "hap" anahtar). Tercihlerin hepsi sunucuda (profiles) tutulur; kayit
 * basarisiz olursa anahtar geri alinir ve uyari gosterilir. */
export default function PrivacySettingsScreen({ onBack, onOpenBlocked, onOpenPrivacyPolicy, onOpenTerms }: Props) {
  const { t } = useTranslation();
  const [fontsLoaded] = useFonts({ BebasNeue_400Regular });
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [hideLocation, setHideLocation] = useState(true);
  const [restrictions, setRestrictions] = useState<Record<RestrictionField, Restriction>>({
    invite_restriction: "everyone",
    message_restriction: "everyone",
    call_restriction: "everyone",
  });
  const [readReceipts, setReadReceipts] = useState(true);
  const [showOnline, setShowOnline] = useState(true);
  const statVisibilityRef = useRef<Record<string, boolean>>({});
  const [exporting, setExporting] = useState(false);

  // Uc secenekli (Herkes/Arkadaslar/Kimse) acilir menu - ProfileScreen.tsx'teki
  // dil menusuyle AYNI "satirin altina yapisan" popover.
  const [menuField, setMenuField] = useState<RestrictionField | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<{ top: number; right: number } | null>(null);
  const rowRefs = useRef<Partial<Record<RestrictionField, ViewInstance | null>>>({});

  const OPTIONS: { key: Restriction; label: string }[] = [
    { key: "everyone", label: t("profile.inviteEveryone") },
    { key: "friends", label: t("profile.inviteFriends") },
    { key: "none", label: t("profile.inviteNone") },
  ];
  const optionLabel = (value: Restriction) => OPTIONS.find((o) => o.key === value)?.label ?? "";

  useEffect(() => {
    isHideLocationEnabled().then(setHideLocation);
    supabase.auth.getUser().then(({ data }) => {
      const userId = data.user?.id;
      if (!userId) return;
      setMyUserId(userId);
      // Once eski sutunlar (her kurulumda var), sonra yeni sutunlar
      // (migration 0062) - yenisi henuz uygulanmadiysa sayfa yine acilir.
      supabase
        .from("profiles")
        .select("invite_restriction,hide_location,stat_visibility")
        .eq("id", userId)
        .maybeSingle()
        .then(({ data: profile }) => {
          if (!profile) return;
          if (profile.invite_restriction) setRestrictions((prev) => ({ ...prev, invite_restriction: profile.invite_restriction as Restriction }));
          const hidden = profile.hide_location !== false;
          setHideLocation(hidden);
          setHideLocationEnabled(hidden);
          statVisibilityRef.current = (profile.stat_visibility as Record<string, boolean>) || {};
          setShowOnline(statVisibilityRef.current.onlineStatus !== false);
        });
      supabase
        .from("profiles")
        .select("message_restriction,call_restriction,read_receipts")
        .eq("id", userId)
        .maybeSingle()
        .then(({ data: profile }) => {
          if (!profile) return;
          setRestrictions((prev) => ({
            ...prev,
            message_restriction: (profile.message_restriction as Restriction) || "everyone",
            call_restriction: (profile.call_restriction as Restriction) || "everyone",
          }));
          setReadReceipts(profile.read_receipts !== false);
        });
    });
  }, []);

  function saveFailed() {
    showAlert(t("userProfile.historySaveFailed"));
  }

  async function updateProfile(patch: Record<string, unknown>): Promise<boolean> {
    if (!myUserId) return false;
    const { error } = await supabase.from("profiles").update(patch).eq("id", myUserId);
    return !error;
  }

  function applyHideLocation(next: boolean) {
    setHideLocation(next);
    setHideLocationEnabled(next);
    // Sunucu "Yakindakiler" eslesmesi icin de bu tercihi biliyor (bkz.
    // server/src/index.ts profile:hideLocation).
    getSocket().emit("profile:hideLocation", { enabled: next }, () => {});
  }

  async function applyRestriction(field: RestrictionField, next: Restriction) {
    const prev = restrictions[field];
    if (prev === next) return;
    setRestrictions((r) => ({ ...r, [field]: next }));
    if (!(await updateProfile({ [field]: next }))) {
      setRestrictions((r) => ({ ...r, [field]: prev }));
      saveFailed();
    }
  }

  async function applyReadReceipts(next: boolean) {
    setReadReceipts(next);
    if (!(await updateProfile({ read_receipts: next }))) {
      setReadReceipts(!next);
      saveFailed();
    }
  }

  // Cevrimici durumu profildeki diger gorunurluk tercihleriyle AYNI yerde
  // (profiles.stat_visibility.onlineStatus) - sunucu gizleyen kisiyi
  // baskalarina HER ZAMAN cevrimdisi gosterir (bkz. server "user:profile").
  async function applyShowOnline(next: boolean) {
    setShowOnline(next);
    const merged = { ...statVisibilityRef.current, onlineStatus: next };
    if (await updateProfile({ stat_visibility: merged })) {
      statVisibilityRef.current = merged;
    } else {
      setShowOnline(!next);
      saveFailed();
    }
  }

  function openMenu(field: RestrictionField) {
    triggerHaptic();
    rowRefs.current[field]?.measureInWindow((x, y, width, height) => {
      const screenWidth = Dimensions.get("window").width;
      setMenuAnchor({ top: y + height + 2, right: screenWidth - (x + width) });
      setMenuField(field);
    });
  }

  async function handleExport() {
    if (exporting) return;
    triggerHaptic();
    setExporting(true);
    const result = await exportMyData();
    setExporting(false);
    if (!result.ok) showAlert(t("privacySettings.exportTitle"), result.error || t("privacySettings.exportFailed"));
    else if (result.savedOnWeb) showAlert(t("privacySettings.exportTitle"), t("privacySettings.exportDone"));
  }

  function restrictionRow(field: RestrictionField, icon: React.ReactNode, title: string, note: string) {
    return (
      <View
        ref={(el) => {
          rowRefs.current[field] = el;
        }}
        collapsable={false}
      >
        <TouchableOpacity style={styles.row} activeOpacity={0.8} onPress={() => openMenu(field)}>
          <View style={styles.rowIcon}>{icon}</View>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>{title}</Text>
            <Text style={styles.rowNote}>{note}</Text>
          </View>
          <Text style={styles.rowValue}>{optionLabel(restrictions[field])}</Text>
          <Icon name="chevronRight" size={18} color="rgba(255,255,255,0.6)" />
        </TouchableOpacity>
      </View>
    );
  }

  function switchRow(icon: React.ReactNode, title: string, note: string, value: boolean, onChange: (next: boolean) => void) {
    return (
      <TouchableOpacity
        style={styles.row}
        activeOpacity={0.8}
        onPress={() => {
          triggerHaptic();
          onChange(!value);
        }}
      >
        <View style={styles.rowIcon}>{icon}</View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>{title}</Text>
          <Text style={styles.rowNote}>{note}</Text>
        </View>
        <View style={[styles.pillTrack, value && styles.pillTrackOn]}>
          <View style={[styles.pillThumb, value ? styles.pillThumbOn : styles.pillThumbOff]} />
        </View>
      </TouchableOpacity>
    );
  }

  function linkRow(icon: React.ReactNode, title: string, note: string | null, onPress: () => void, trailing?: React.ReactNode) {
    return (
      <TouchableOpacity
        style={styles.row}
        activeOpacity={0.8}
        onPress={() => {
          triggerHaptic();
          onPress();
        }}
      >
        <View style={styles.rowIcon}>{icon}</View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>{title}</Text>
          {note ? <Text style={styles.rowNote}>{note}</Text> : null}
        </View>
        {trailing ?? <Icon name="chevronRight" size={18} color="rgba(255,255,255,0.6)" />}
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.back")} onPress={onBack} hitSlop={10} style={styles.backTouch}>
          <BackIcon color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={[styles.title, fontsLoaded && styles.titleFontLoaded]}>{upper(t("privacySettings.title"))}</Text>
        <View style={styles.headerSpacer} />
      </View>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {switchRow(
          <MapPin size={26} color={ROW_ICON_COLOR} strokeWidth={2} />,
          t("privacySettings.hideLocation"),
          t("privacySettings.hideLocationNote"),
          hideLocation,
          applyHideLocation
        )}
        {switchRow(
          <CircleDot size={26} color={ROW_ICON_COLOR} strokeWidth={2} />,
          t("privacySettings.onlineStatus"),
          t("privacySettings.onlineStatusNote"),
          showOnline,
          applyShowOnline
        )}
        {switchRow(
          <CheckCheck size={26} color={ROW_ICON_COLOR} strokeWidth={2} />,
          t("privacySettings.readReceipts"),
          t("privacySettings.readReceiptsNote"),
          readReceipts,
          applyReadReceipts
        )}
        {restrictionRow(
          "message_restriction",
          <MessageCircle size={26} color={ROW_ICON_COLOR} strokeWidth={2} />,
          t("privacySettings.messages"),
          t("privacySettings.messagesNote")
        )}
        {restrictionRow(
          "call_restriction",
          <Phone size={26} color={ROW_ICON_COLOR} strokeWidth={2} />,
          t("privacySettings.calls"),
          t("privacySettings.callsNote")
        )}
        {restrictionRow(
          "invite_restriction",
          <MailPlus size={26} color={ROW_ICON_COLOR} strokeWidth={2} />,
          t("privacySettings.invites"),
          t("privacySettings.invitesNote")
        )}
        {linkRow(<Icon name="block" size={26} color={ROW_ICON_COLOR} strokeWidth={2} />, t("profile.blockedTitle"), t("privacySettings.blockedNote"), onOpenBlocked)}
        {linkRow(
          <Download size={26} color={ROW_ICON_COLOR} strokeWidth={2} />,
          t("privacySettings.exportTitle"),
          t("privacySettings.exportNote"),
          handleExport,
          exporting ? <Spinner place="baglantiTesti" size="small" /> : undefined
        )}
        {linkRow(<ShieldCheck size={26} color={ROW_ICON_COLOR} strokeWidth={2} />, t("privacySettings.policy"), null, onOpenPrivacyPolicy)}
        {linkRow(<FileText size={26} color={ROW_ICON_COLOR} strokeWidth={2} />, t("privacySettings.terms"), null, onOpenTerms)}
      </ScrollView>

      <Modal visible={menuField !== null} transparent animationType="fade" onRequestClose={() => setMenuField(null)} statusBarTranslucent>
        <TouchableOpacity style={styles.menuOverlay} activeOpacity={1} onPress={() => setMenuField(null)}>
          <TouchableOpacity activeOpacity={1} style={[styles.menuSheet, menuAnchor && { top: menuAnchor.top, right: menuAnchor.right }]}>
            {OPTIONS.map((opt) => {
              const active = menuField !== null && restrictions[menuField] === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.menuRow, active && styles.menuRowActive]}
                  onPress={() => {
                    triggerHaptic();
                    const field = menuField;
                    setMenuField(null);
                    if (field) applyRestriction(field, opt.key);
                  }}
                >
                  <Text style={[styles.menuRowText, active && styles.menuRowTextActive]}>{opt.label}</Text>
                </TouchableOpacity>
              );
            })}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

// Olculer NotificationSettingsScreen.tsx ile AYNI (ayni alt-ekran ailesi).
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
  rowValue: { color: "#38BDF8", fontSize: 13.5, fontWeight: "700", marginRight: -6 },
  pillTrack: { width: 46, height: 26, borderRadius: 13, backgroundColor: "rgba(255,255,255,0.15)", justifyContent: "center" },
  pillTrackOn: { backgroundColor: PILL_TRACK_ON },
  pillThumb: { position: "absolute", width: 20, height: 20, borderRadius: 10, backgroundColor: "#FFFFFF" },
  pillThumbOff: { left: 3 },
  pillThumbOn: { right: 3 },
  // ProfileScreen.tsx'teki popover (popoverSheet/optionRow) ile ayni gorunum.
  menuOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)" },
  menuSheet: { position: "absolute", backgroundColor: "#15202B", borderRadius: 18, paddingVertical: 8, minWidth: 220 },
  menuRow: { marginHorizontal: 10, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 14 },
  menuRowActive: { backgroundColor: "rgba(14,165,233,0.18)" },
  menuRowText: { color: "rgba(255,255,255,0.8)", fontSize: 14, fontWeight: "600" },
  menuRowTextActive: { color: "#FFFFFF", fontWeight: "800" },
});

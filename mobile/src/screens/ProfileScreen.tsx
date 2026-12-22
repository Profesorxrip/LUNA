import type { ViewInstance } from "react-native";
import { st } from "../utils/safeTop";
import React, { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Linking, Modal, Dimensions } from "react-native";
import Spinner from "../components/Spinner";
import { LinearGradient } from "expo-linear-gradient";
import * as StoreReview from "expo-store-review";
import { useFonts, BebasNeue_400Regular } from "@expo-google-fonts/bebas-neue";
import { Inter_700Bold } from "@expo-google-fonts/inter";
import { Rubik_700Bold } from "@expo-google-fonts/rubik";
import { LockClosedIcon } from "react-native-heroicons/outline";
import { useTranslation } from "react-i18next";
import {
  Link as LinkIcon,
  Crown,
  Heart,
  Vibrate,
  Languages as LanguagesIcon,
  SlidersHorizontal,
  CircleArrowDown,
  Type,
  Globe,
  Bell,
  Gauge,
  Eraser,
  ShieldCheck,
  FileText,
  MonitorSmartphone,
  ChartBar,
  Star,
  BookOpen,
  MessageCircle,
  Activity,
  RadioTower,
  Trash,
  TriangleAlert,
} from "lucide-react-native";
import { supabase } from "../services/supabase";
import { unregisterPushTokenForSignOut } from "../services/notifications";
import { getSocket, SERVER_URL } from "../services/socket";
import Icon from "../components/Icon";
import AdultBadge from "../components/AdultBadge";
import EmojiPickerSheet from "../components/EmojiPickerSheet";
import { showAlert } from "../components/CustomAlert";
import * as WebBrowser from "expo-web-browser";

// Giristeki ile AYNI geri donus adresi (bkz. LoginScreen.tsx REDIRECT_URL).
const GOOGLE_LINK_REDIRECT_URL = "luna://login-callback";
import { isHapticsEnabled, setHapticsEnabled, triggerHaptic } from "../utils/haptics";
import { isMuteOnOtherAudioEnabled, setMuteOnOtherAudioEnabled } from "../utils/audioSettings";
import { isDataSaverEnabled, setDataSaverEnabled } from "../utils/dataSaver";
import { clearAppCache, formatBytes, getCacheSizeBytes } from "../utils/cache";
import { LANGUAGES, setAppLanguage, LanguageCode } from "../i18n";
import { upper } from "../utils/upper";

const SUPPORT_EMAIL = "destek@luna.app";
// Uygulama surumu (app.json "expo.version") - Ayarlar'in en altinda
// gosterilir; destek isteyen birine "hangi surum?" diye sorabilmek icin.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const APP_VERSION: string = require("../../app.json").expo.version;
const ROW_ICON_COLOR = "#FFFFFF";
const PILL_TRACK_ON = "#38BDF8";

interface Props {
  onOpenUserProfile: () => void;
  onOpenPremium: () => void;
  // Gizlilik AYARLARI sayfasi (konum, davetler, mesaj/arama izni, goruldu,
  // cevrimici durumu, engellenenler - bkz. PrivacySettingsScreen.tsx).
  onOpenPrivacy: () => void;
  onBack: () => void;
  onOpenRoomDefaults: () => void;
  onOpenAppearance: () => void;
  onOpenGuide: () => void;
  // Yasal metinler (Gizlilik Politikasi / Hizmet Kosullari).
  onOpenPrivacyPolicy: () => void;
  onOpenTerms: () => void;
  onOpenNotifications: () => void;
  onOpenStats: () => void;
  /** Sadece yonetici hesabinda gorunen "Sikayet Yonetimi" satiri icin. */
  onOpenAdminReports?: () => void;
  onOpenBackgroundInfo: () => void;
}

type DiagnosticStatus = "pending" | "ok" | "fail";
interface DiagnosticResult {
  label: string;
  status: DiagnosticStatus;
  detail?: string;
}


/** Rave'in gercek profil/ayarlar ekraninin birebir kopyasi (bkz. kullanicinin
 * gonderdigi ekran goruntuleri) - sadece marka "LUNA" olarak degistirildi.
 * Isim/kullanici adi/avatar artik UserProfileScreen ile AYNI gercek
 * profiles satirindan okunuyor ve degisiklikler oraya da yansiyor (eskiden
 * isim SADECE burada yerel state'ti, kaydedilmiyordu). */
export default function ProfileScreen({
  onOpenUserProfile,
  onOpenPremium,
  onOpenPrivacy,
  onBack,
  onOpenRoomDefaults,
  onOpenAppearance,
  onOpenGuide,
  onOpenPrivacyPolicy,
  onOpenTerms,
  onOpenNotifications,
  onOpenStats,
  onOpenAdminReports,
  onOpenBackgroundInfo,
}: Props) {
  const { t, i18n } = useTranslation();
  // Bolum basliklari (BAGLI HESAP/AYARLAR/GERI BILDIRIM/YARDIM) - diger
  // ekranlarda da kullanilan ayni "afis" fontu (bkz. LoginScreen.tsx,
  // DiscoverScreen.tsx emptyTitleFontLoaded). Inter_700Bold da burada
  // yukleniyor ki AdultBadge'in "18+" yazisi (zaten Inter_700Bold
  // kullanan ortak bilesen) DiscoverScreen'deki rozetle birebir ayni
  // fontla cizilsin (bkz. DiscoverScreen.tsx ayni ikili useFonts).
  const [fontsLoaded] = useFonts({ BebasNeue_400Regular, Inter_700Bold, Rubik_700Bold });
  const [languageSheetVisible, setLanguageSheetVisible] = useState(false);
  const [languageAnchor, setLanguageAnchor] = useState<{ top: number; right: number } | null>(null);
  const languageRowRef = useRef<ViewInstance>(null);

  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [name, setName] = useState("Kullanici");
  const [isAdmin, setIsAdmin] = useState(false);
  // supabase/migrations/0018_is_premium.sql - su an herkeste false (henuz
  // gercek bir satin alma akisi yok, bkz. PremiumScreen.tsx).
  const [isPremium, setIsPremium] = useState(false);
  const [handle, setHandle] = useState("kullanici");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const [googleLinked, setGoogleLinked] = useState(false);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [googleLinking, setGoogleLinking] = useState(false);

  const [quickReaction, setQuickReaction] = useState("❤️");
  const [emojiSheetVisible, setEmojiSheetVisible] = useState(false);
  const [hideAdult, setHideAdult] = useState(true);
  const [haptics, setHaptics] = useState(false);
  const [autoTranslate, setAutoTranslate] = useState(false);
  const [muteOnOtherAudio, setMuteOnOtherAudio] = useState(false);
  const [dataSaver, setDataSaver] = useState(false);
  const [diagnosticsVisible, setDiagnosticsVisible] = useState(false);
  const [diagnostics, setDiagnostics] = useState<DiagnosticResult[]>([]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const userId = data.user?.id;
      if (!userId) return;
      setMyUserId(userId);
      setEmail(data.user?.email || null);
      // Gercek Google hesap baglantisi - Supabase auth.users.identities
      // dizisinde "google" saglayicisi varsa KULLANICI GERCEKTEN Google ile
      // giris yapmis/baglamis demektir (eskiden bu rozet HER ZAMAN sahte
      // bir yesil tikle "bagli" gosteriliyordu).
      applyGoogleIdentity(data.user?.identities);
      supabase
        .from("profiles")
        .select(
          "name,handle,avatar_url,default_auto_translate,default_reaction_emoji,hide_adult_content,is_premium"
        )
        .eq("id", userId)
        .maybeSingle()
        .then(({ data: profile }) => {
          // Yonetici mi (sutun migration 0072 ile gelir; yoksa sessizce gecilir).
          supabase
            .from("profiles")
            .select("is_admin")
            .eq("id", userId)
            .maybeSingle()
            .then(({ data: adminRow }) => setIsAdmin((adminRow as { is_admin?: boolean } | null)?.is_admin === true));
          if (!profile) return;
          if (profile.name) setName(profile.name);
          if (profile.handle) setHandle(profile.handle);
          if (profile.avatar_url) setAvatarUrl(profile.avatar_url);
          setAutoTranslate(profile.default_auto_translate === true);
          if (profile.default_reaction_emoji) setQuickReaction(profile.default_reaction_emoji);
          setHideAdult(profile.hide_adult_content === true);
          setIsPremium(profile.is_premium === true);
        });
    });
  }, []);

  // Cihaz bazli bir tercih oldugu icin profiles'ta degil, AsyncStorage'da
  // tutuluyor (bkz. src/utils/haptics.ts) - acikken Ayarlar ekranindaki
  // dokunma/geçis islemlerinde GERCEKTEN titresim tetikler.
  useEffect(() => {
    isHapticsEnabled().then(setHaptics);
    isMuteOnOtherAudioEnabled().then(setMuteOnOtherAudio);
    isDataSaverEnabled().then(setDataSaver);
  }, []);

  function applyHaptics(next: boolean) {
    setHaptics(next);
    setHapticsEnabled(next);
    if (next) triggerHaptic();
  }

  // "Baska Ses Calarken Sessize Al" - cihaz bazli, HlsPlayer'in audioMixingMode
  // ayarini gercekten degistirir (bkz. src/utils/audioSettings.ts).
  function applyMuteOnOtherAudio(next: boolean) {
    setMuteOnOtherAudio(next);
    setMuteOnOtherAudioEnabled(next);
  }

  // "Yetiskin Icerigini Gizle" artik GERCEK: sunucuya (soket uzerinden,
  // DOGRUDAN supabase degil) bildiriyoruz ki Discover listesini ANINDA
  // kisisellestirsin (bkz. server/src/index.ts profile:hideAdultContent).
  function applyHideAdultContent(next: boolean) {
    // Acmadan (gostermeden) once yas onayi - magazalar +18 icerik icin
    // bunu ister. Gizlemek icin onay gerekmez.
    if (!next) {
      showAlert(t("profile.adultConfirmTitle"), t("profile.adultConfirmMessage"), [
        { text: t("common.cancel"), style: "cancel" },
        { text: t("profile.adultConfirmYes"), onPress: () => saveHideAdultContent(false) },
      ]);
      return;
    }
    saveHideAdultContent(true);
  }

  function saveHideAdultContent(next: boolean) {
    setHideAdult(next);
    getSocket().emit("profile:hideAdultContent", { enabled: next }, () => {});
  }

  async function handleRateApp() {
    try {
      if (await StoreReview.hasAction()) {
        await StoreReview.requestReview();
      } else {
        showAlert(t("profile.rateTitle"), t("profile.rateUnavailable"));
      }
    } catch {
      showAlert(t("profile.rateTitle"), t("profile.rateFailed"));
    }
  }

  function handleContactUs() {
    Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("LUNA Destek")}`).catch(() => {
      showAlert(t("profile.contactTitle"), t("profile.contactEmailFailed", { email: SUPPORT_EMAIL }));
    });
  }

  // "Tanilamayi calistir" artik GERCEK kontroller yapiyor: sunucuya HTTP ile
  // ulasilabiliyor mu, soket gercek zamanli baglantisi acik mi, Supabase'e
  // gercek bir sorguyla ulasilabiliyor mu ve oturum durumu ne. Bu ortamda
  // (sandbox) agin disari kapali olmasi sebebiyle bazilari basarisiz
  // cikabilir - bu GERCEK sonuc, sahte bir "hep basarili" degil.
  async function runDiagnostics() {
    triggerHaptic();
    const labels = [
      t("profile.diagnosticsServer"),
      t("profile.diagnosticsRealtime"),
      t("profile.diagnosticsSupabase"),
      t("profile.diagnosticsSession"),
    ];
    setDiagnostics(labels.map((label) => ({ label, status: "pending" })));
    setDiagnosticsVisible(true);

    function update(index: number, status: DiagnosticStatus, detail?: string) {
      setDiagnostics((prev) => prev.map((r, i) => (i === index ? { ...r, status, detail } : r)));
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${SERVER_URL}/health`, { signal: controller.signal });
      clearTimeout(timeout);
      const json = await res.json();
      update(0, res.ok && json?.ok ? "ok" : "fail");
    } catch {
      update(0, "fail");
    }

    update(1, getSocket().connected ? "ok" : "fail");

    try {
      const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 5000));
      const { error } = await Promise.race([supabase.from("profiles").select("id").limit(1), timeout]);
      update(2, error ? "fail" : "ok");
    } catch {
      update(2, "fail");
    }

    update(3, "ok", myUserId ? t("profile.diagnosticsLoggedIn") : t("profile.diagnosticsGuest"));
  }

  // Yeni actigin HER odanin "Chat Otomatik Cevir" baslangic degeri - sadece
  // bir varsayilan, host odanin icinde RoomSettingsSheet'ten yine
  // degistirebilir (bkz. server/src/index.ts room:create / rooms.ts
  // createRoom).
  function applyAutoTranslate(next: boolean) {
    setAutoTranslate(next);
    if (myUserId) supabase.from("profiles").update({ default_auto_translate: next }).eq("id", myUserId);
  }

  // Oda sohbetinde/dm'de bir mesaja CIFT TIKLAYINCA gonderilecek emoji -
  // bkz. RoomScreen.tsx/DMScreen.tsx cift-tik tepki ozelligi.
  function selectQuickReaction(emoji: string) {
    setQuickReaction(emoji);
    setEmojiSheetVisible(false);
    if (myUserId) supabase.from("profiles").update({ default_reaction_emoji: emoji }).eq("id", myUserId);
  }

  function applyGoogleIdentity(identities: any[] | undefined) {
    const google = (identities || []).find((i: any) => i.provider === "google");
    setGoogleLinked(!!google);
    setGoogleEmail(google?.identity_data?.email ?? null);
  }

  // "Google" satiri: Twitch / e-posta ile acilmis bir hesaba Google'i da
  // baglar - sonra hangisiyle girilirse girilsin AYNI hesaba ulasilir.
  // Giristeki (LoginScreen.tsx signInWithProvider) ile AYNI tarayici akisi,
  // sadece signInWithOAuth yerine linkIdentity. Supabase panelinde
  // "Manual linking" kapaliysa Supabase hata doner, o hata gosterilir.
  async function linkGoogle() {
    if (googleLinking) return;
    setGoogleLinking(true);
    try {
      const { data, error } = await supabase.auth.linkIdentity({
        provider: "google",
        options: { redirectTo: GOOGLE_LINK_REDIRECT_URL, skipBrowserRedirect: true },
      });
      if (error || !data?.url) {
        showAlert(t("profile.googleLinkFailedTitle"), error?.message || t("profile.googleLinkFailedBody"));
        return;
      }
      const result = await WebBrowser.openAuthSessionAsync(data.url, GOOGLE_LINK_REDIRECT_URL);
      if (result.type !== "success" || !result.url) return;
      const fragment = result.url.split("#")[1] || result.url.split("?")[1] || "";
      const params = new URLSearchParams(fragment);
      const failure = params.get("error_description") || params.get("error");
      if (failure) {
        // En sik sebep: bu Google hesabi zaten BASKA bir LUNA hesabina bagli.
        const alreadyUsed = /already|exists|linked/i.test(`${params.get("error_code") || ""} ${failure}`);
        showAlert(t("profile.googleLinkFailedTitle"), alreadyUsed ? t("profile.googleAlreadyUsed") : failure.replace(/\+/g, " "));
        return;
      }
      const access_token = params.get("access_token");
      const refresh_token = params.get("refresh_token");
      if (access_token && refresh_token) await supabase.auth.setSession({ access_token, refresh_token });
      const { data: refreshed } = await supabase.auth.getUser();
      applyGoogleIdentity(refreshed.user?.identities);
      if ((refreshed.user?.identities || []).some((i: any) => i.provider === "google")) {
        showAlert(t("profile.googleLinkedTitle"), t("profile.googleLinkedBody"));
      } else {
        showAlert(t("profile.googleLinkFailedTitle"), t("profile.googleLinkFailedBody"));
      }
    } finally {
      setGoogleLinking(false);
    }
  }

  function placeholder(label: string) {
    showAlert(label, t("profile.comingSoon"));
  }

  // Cikista ONCE bu telefonun push token'i sunucudan silinir - yoksa cikis
  // yapilan hesabin mesaj bildirimleri bu telefona gelmeye devam ederdi.
  // En fazla 4 sn beklenir, cikis hicbir zaman takilmaz.
  async function signOutAndUnregisterPush() {
    await Promise.race([
      unregisterPushTokenForSignOut().catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 4000)),
    ]);
    supabase.auth.signOut();
  }

  // "Veri Tasarrufu" - cihaz bazli; acikken odadaki video dusuk kalitede
  // baslar (bkz. src/utils/dataSaver.ts, RoomScreen.tsx).
  function applyDataSaver(next: boolean) {
    setDataSaver(next);
    setDataSaverEnabled(next);
  }

  // "Onbellegi Temizle" - telefondaki GECICI dosyalari siler (bkz.
  // src/utils/cache.ts). Hesap/mesajlar/ayarlar etkilenmez.
  function handleClearCache() {
    const size = getCacheSizeBytes();
    if (size <= 0) {
      showAlert(t("profile.clearCacheTitle"), t("profile.clearCacheEmpty"));
      return;
    }
    showAlert(t("profile.clearCacheTitle"), t("profile.clearCacheConfirm", { size: formatBytes(size) }), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("profile.clearCacheAction"),
        style: "destructive",
        onPress: () => {
          const freed = clearAppCache();
          showAlert(t("profile.clearCacheTitle"), t("profile.clearCacheDone", { size: formatBytes(freed) }));
        },
      },
    ]);
  }

  // "Tum Cihazlardan Cik" - bu hesabin BUTUN telefon/tarayicilardaki
  // oturumlarini kapatir (Supabase "global" cikis) ve hepsinin push
  // token'larini siler (bkz. server "push:unregisterAll").
  function handleSignOutEverywhere() {
    showAlert(t("profile.signOutAllTitle"), t("profile.signOutAllConfirm"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("profile.signOutTitle"),
        style: "destructive",
        onPress: async () => {
          const socket = getSocket();
          if (socket.connected) {
            await new Promise<void>((resolve) => socket.timeout(4000).emit("push:unregisterAll", {}, () => resolve()));
          }
          const { error } = await supabase.auth.signOut({ scope: "global" });
          // Sunucuya ulasilamazsa en azindan BU cihazdan cikis yap.
          if (error) supabase.auth.signOut();
        },
      },
    ]);
  }

  function handleSignOut() {
    showAlert(t("profile.signOutTitle"), t("profile.signOutConfirm"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("profile.signOutTitle"), style: "destructive", onPress: () => signOutAndUnregisterPush() },
    ]);
  }

  // GERCEK ve GERI ALINAMAZ hesap silme - sunucudaki delete_own_account()
  // RPC'sini (bkz. migration 0012) cagirir, auth.users satiri silinince
  // ON DELETE CASCADE sayesinde profil/DM/arkadaslik/galeri de otomatik gider.
  function handleDeleteAccount() {
    showAlert(t("profile.deleteAccountTitle"), t("profile.deleteAccountConfirm"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("profile.deleteAccountTitle"),
        style: "destructive",
        onPress: () => {
          getSocket().emit("account:delete", {}, (res: any) => {
            if (res?.ok) {
              supabase.auth.signOut();
            } else {
              showAlert(t("profile.deleteAccountTitle"), res?.error || t("profile.deleteAccountFailed"));
            }
          });
        },
      },
    ]);
  }

  function handleSelectLanguage(code: LanguageCode) {
    triggerHaptic();
    setAppLanguage(code);
    setLanguageSheetVisible(false);
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Kullanici: "Bagli hesap yazisinin yanina, ekranin en sagina geri
            ikonu - bizim yuvarlak icindeki ok, ama saga baksin." Uygulamadaki
            standart geri dugmesi (CircleArrowDown, bkz. MediaPickerSheet.tsx)
            burada saga bakacak sekilde dondurulmus hali. */}
        <SectionHeader
          title={t("profile.sectionAccounts")}
          fontsLoaded={fontsLoaded}
          right={
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.back")} onPress={onBack} hitSlop={12}>
              <View style={{ transform: [{ rotate: "-90deg" }] }}>
                <CircleArrowDown size={26} color="#FFFFFF" />
              </View>
            </TouchableOpacity>
          }
        />
        <TouchableOpacity
          style={styles.accountRow}
          disabled={googleLinked || googleLinking}
          onPress={linkGoogle}
        >
          <View style={styles.rowIcon}>
            <LinkIcon size={30} color={ROW_ICON_COLOR} strokeWidth={2} />
          </View>
          <Text style={styles.accountLabel}>{t("profile.google")}</Text>
          <View style={styles.accountValue}>
            {googleLinked ? (
              <Text style={[styles.accountValueText, fontsLoaded && styles.accountValueTextFontLoaded]} numberOfLines={1}>
                {googleEmail || email}
              </Text>
            ) : (
              <Text style={[styles.accountValueText, fontsLoaded && styles.accountValueTextFontLoaded]}>{t("profile.notConnected")}</Text>
            )}
          </View>
        </TouchableOpacity>
        <GradientDivider />

        <SectionHeader title={t("profile.sectionSettings")} fontsLoaded={fontsLoaded} />
        <ChevronRow icon={<Crown size={30} color={ROW_ICON_COLOR} strokeWidth={2} />} title={t("profile.premiumTitle")} onPress={onOpenPremium} />
        <ChevronRow
          icon={<Heart size={30} color={ROW_ICON_COLOR} strokeWidth={2} />}
          title={t("profile.quickReactionTitle")}
          onPress={() => setEmojiSheetVisible(true)}
        />
        <SwitchRow
          icon={<AdultBadge size={34} color={ROW_ICON_COLOR} />}
          title={t("profile.hideAdultTitle")}
          value={!hideAdult}
          onValueChange={(v) => applyHideAdultContent(!v)}
        />
        <SwitchRow
          icon={<Vibrate size={30} color={ROW_ICON_COLOR} strokeWidth={2} />}
          title={t("profile.hapticsTitle")}
          value={haptics}
          onValueChange={applyHaptics}
        />
        {/* "Ceviri" anahtari artik bu sayfanin icinde (odadaki ayarlar
            panelinin aynisi, bkz. RoomDefaultsScreen.tsx). */}
        <ChevronRow
          icon={<Type size={30} color={ROW_ICON_COLOR} strokeWidth={2} />}
          title={t("appearance.title")}
          onPress={onOpenAppearance}
        />
        <ChevronRow
          icon={<SlidersHorizontal size={30} color={ROW_ICON_COLOR} strokeWidth={2} />}
          title={t("roomDefaults.title")}
          onPress={onOpenRoomDefaults}
        />
        <SwitchRow
          icon={<Icon name="sesKapali1" size={30} color={ROW_ICON_COLOR} />}
          title={t("profile.muteOtherAudioTitle")}
          value={muteOnOtherAudio}
          onValueChange={applyMuteOnOtherAudio}
        />
        <SwitchRow
          icon={<Gauge size={30} color={ROW_ICON_COLOR} strokeWidth={2} />}
          title={t("profile.dataSaverTitle")}
          value={dataSaver}
          onValueChange={applyDataSaver}
        />
        <View ref={languageRowRef} collapsable={false}>
          <ChevronRow
            icon={<Globe size={30} color={ROW_ICON_COLOR} strokeWidth={2} />}
            title={t("profile.languageTitle")}
            onPress={() => {
              languageRowRef.current?.measureInWindow((x, y, width, height) => {
                const screenWidth = Dimensions.get("window").width;
                setLanguageAnchor({ top: y + height + 6, right: screenWidth - (x + width) });
                setLanguageSheetVisible(true);
              });
            }}
          />
        </View>
        <ChevronRow icon={<LockClosedIcon size={30} color={ROW_ICON_COLOR} strokeWidth={2} />} title={t("profile.privacyTitle")} onPress={onOpenPrivacy} />
        <ChevronRow icon={<Bell size={30} color={ROW_ICON_COLOR} strokeWidth={2} />} title={t("profile.notificationsTitle")} onPress={onOpenNotifications} />
        <ChevronRow icon={<ChartBar size={30} color={ROW_ICON_COLOR} strokeWidth={2} />} title={t("profile.statsTitle")} onPress={onOpenStats} />
        {isAdmin && onOpenAdminReports && (
          <ChevronRow icon={<TriangleAlert size={30} color={ROW_ICON_COLOR} strokeWidth={2} />} title={t("admin.menuRow")} onPress={onOpenAdminReports} />
        )}
        <ChevronRow icon={<Eraser size={30} color={ROW_ICON_COLOR} strokeWidth={2} />} title={t("profile.clearCacheTitle")} onPress={handleClearCache} />
        <GradientDivider />

        <SectionHeader title={t("profile.sectionFeedback")} fontsLoaded={fontsLoaded} />
        <ChevronRow icon={<Star size={30} color={ROW_ICON_COLOR} strokeWidth={2} />} title={t("profile.rateTitle")} onPress={handleRateApp} />
        <GradientDivider />

        <SectionHeader title={t("profile.sectionHelp")} fontsLoaded={fontsLoaded} />
        <ChevronRow icon={<BookOpen size={30} color={ROW_ICON_COLOR} strokeWidth={2} />} title={t("profile.userGuideTitle")} onPress={onOpenGuide} />
        <ChevronRow icon={<MessageCircle size={30} color={ROW_ICON_COLOR} strokeWidth={2} />} title={t("profile.contactTitle")} onPress={handleContactUs} />
        <ChevronRow icon={<Activity size={30} color={ROW_ICON_COLOR} strokeWidth={2} />} title={t("profile.diagnosticsRun")} onPress={runDiagnostics} />
        <ChevronRow icon={<RadioTower size={30} color={ROW_ICON_COLOR} strokeWidth={2} />} title={t("profile.backgroundTitle")} onPress={onOpenBackgroundInfo} />
        <ChevronRow icon={<ShieldCheck size={30} color={ROW_ICON_COLOR} strokeWidth={2} />} title={t("profile.privacyPolicyTitle")} onPress={onOpenPrivacyPolicy} />
        <ChevronRow icon={<FileText size={30} color={ROW_ICON_COLOR} strokeWidth={2} />} title={t("profile.termsTitle")} onPress={onOpenTerms} />
        <ChevronRow
          icon={<MonitorSmartphone size={30} color={ROW_ICON_COLOR} strokeWidth={2} />}
          title={t("profile.signOutAllTitle")}
          onPress={handleSignOutEverywhere}
        />
        <ChevronRow
          icon={<Trash size={30} color="#FF8A8A" strokeWidth={2} />}
          title={t("profile.deleteAccountTitle")}
          titleStyle={styles.dangerText}
          onPress={handleDeleteAccount}
        />
        <GradientDivider />

        <LinearGradient colors={["#FFFFFF", "#38BDF8"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.signOutGradientBorder}>
          <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
            <Text style={styles.signOutText}>{upper(t("profile.signOutTitle"))}</Text>
          </TouchableOpacity>
        </LinearGradient>
        <Text style={styles.versionText}>{t("profile.versionLabel", { version: APP_VERSION })}</Text>
      </ScrollView>

      <EmojiPickerSheet
        visible={emojiSheetVisible}
        selected={quickReaction}
        onSelect={selectQuickReaction}
        onClose={() => setEmojiSheetVisible(false)}
      />

      <Modal
        visible={languageSheetVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLanguageSheetVisible(false)}
        statusBarTranslucent
      >
        <TouchableOpacity style={styles.anchoredOverlay} activeOpacity={1} onPress={() => setLanguageSheetVisible(false)}>
          <TouchableOpacity
            activeOpacity={1}
            style={[
              styles.optionSheet,
              styles.popoverSheet,
              styles.anchoredSheet,
              languageAnchor && { top: languageAnchor.top, right: languageAnchor.right },
            ]}
          >
            {/* Liste 10 dilin TAMAMINI gosterecek kadar uzun; ekranin altina
                sigmiyorsa kalan alana kadar kisalip kaydirilabilir olur
                (son satir yarim kesik gorunmesin). */}
            <ScrollView
              style={[
                styles.languageSheetScroll,
                languageAnchor && { maxHeight: Math.max(200, Dimensions.get("window").height - languageAnchor.top - 40) },
              ]}
              persistentScrollbar
            >
              {LANGUAGES.map((lang) => (
                <TouchableOpacity
                  key={lang.code}
                  style={[styles.optionRow, styles.popoverOptionRow, lang.code === i18n.language && styles.popoverOptionRowActive]}
                  onPress={() => handleSelectLanguage(lang.code)}
                >
                  <Text style={[styles.optionRowText, lang.code === i18n.language && styles.optionRowTextActive]}>{lang.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={diagnosticsVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setDiagnosticsVisible(false)}
        statusBarTranslucent
      >
        <TouchableOpacity style={styles.optionOverlay} activeOpacity={1} onPress={() => setDiagnosticsVisible(false)}>
          <TouchableOpacity activeOpacity={1} style={styles.diagnosticsCard}>
            <Text style={styles.diagnosticsTitle}>{upper(t("profile.diagnosticsTitle"))}</Text>
            {diagnostics.map((r) => (
              <View key={r.label} style={styles.diagnosticsRow}>
                <Text style={styles.diagnosticsLabel}>{r.label}</Text>
                {r.status === "pending" ? (
                  <Spinner place="baglantiTesti" size="small" />
                ) : (
                  <Text style={[styles.diagnosticsStatus, r.status === "ok" ? styles.diagnosticsOk : styles.diagnosticsFail]}>
                    {r.detail ?? (r.status === "ok" ? t("profile.diagnosticsSuccess") : t("profile.diagnosticsFail"))}
                  </Text>
                )}
              </View>
            ))}
            <TouchableOpacity style={styles.diagnosticsCloseBtn} onPress={() => setDiagnosticsVisible(false)}>
              <Text style={styles.diagnosticsCloseText}>{t("common.close")}</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

function SectionHeader({ title, fontsLoaded, right }: { title: string; fontsLoaded: boolean; right?: React.ReactNode }) {
  return (
    <View style={[styles.sectionHeader, right ? styles.sectionHeaderWithRight : null]}>
      <Text style={[styles.sectionHeaderText, fontsLoaded && styles.sectionHeaderTextFontLoaded]}>{upper(title)}</Text>
      {right}
    </View>
  );
}

function GradientDivider() {
  return (
    <LinearGradient colors={["#FFFFFF", "#38BDF8"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.sectionDivider} />
  );
}

function ChevronRow({
  icon,
  title,
  subtitle,
  titleStyle,
  onPress,
}: {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  titleStyle?: object;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={() => {
        triggerHaptic();
        onPress();
      }}
    >
      {icon && <View style={styles.rowIcon}>{icon}</View>}
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, titleStyle]}>{title}</Text>
        {subtitle && <Text style={styles.rowSubtitle}>{subtitle}</Text>}
      </View>
      <Icon name="chevronRight" size={23} color="rgba(255,255,255,0.6)" />
    </TouchableOpacity>
  );
}

/** Carktaki (bkz. AYARLAR bolumu) acik/kapali ayarlar - ozel bir "hap"
 * anahtar (duz mavi dolgu, Switch DEGIL) ile gosteriliyor; kullanici
 * degrade yerine duz mavi istedi (bkz. toggle onerileri). */
function SwitchRow({
  icon,
  title,
  value,
  onValueChange,
}: {
  icon?: React.ReactNode;
  title: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
}) {
  return (
    <TouchableOpacity
      style={styles.row}
      activeOpacity={0.8}
      onPress={() => {
        triggerHaptic();
        onValueChange(!value);
      }}
    >
      {icon && <View style={styles.rowIcon}>{icon}</View>}
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
      </View>
      <View style={[styles.pillTrack, value && styles.pillTrackOn]}>
        <View style={[styles.pillThumb, value ? styles.pillThumbOn : styles.pillThumbOff]} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  // Artik App.tsx'teki paylasilan AppBackground (degrade) arkada duruyor -
  // UserProfileScreen.tsx'teki gibi (bkz. "screen" stili orada).
  screen: { flex: 1, backgroundColor: "transparent" },
  // Ozel "hap" anahtar (SwitchRow) - duz mavi dolgu (degrade DEGIL).
  pillTrack: {
    width: 46,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(255,255,255,0.15)",
    justifyContent: "center",
  },
  pillTrackOn: { backgroundColor: PILL_TRACK_ON },
  pillThumb: {
    position: "absolute",
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
  },
  pillThumbOff: { left: 3 },
  pillThumbOn: { right: 3 },
  scrollContent: { paddingTop: st(50), paddingBottom: 24 },
  sectionHeaderWithRight: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionHeader: {
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  sectionHeaderText: { color: "rgba(255,255,255,0.65)", fontSize: 12.5, fontWeight: "700", letterSpacing: 1.2 },
  sectionHeaderTextFontLoaded: {
    fontFamily: "BebasNeue_400Regular",
    fontWeight: "400",
    fontSize: 20,
    letterSpacing: 1.6,
  },
  // Mavi/beyaz degrade "hap" cercevesiyle (bkz. StaticTabBar.tsx topDivider)
  // AYNI mantik - ama sadece 4 belirli yerde (Google, Istatistikler,
  // LUNA'yi Degerlendir, Hesabi Sil satirlarinin altinda) kullaniliyor,
  // diger tum satir cizgileri kaldirildi. marginHorizontal YOK - ekranin
  // sagina/soluna tam yapisiyor (bkz. kullanicinin istegi).
  sectionDivider: { height: 7 },
  accountRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 14,
  },
  accountLabel: { color: "#FFFFFF", fontSize: 20, fontWeight: "700", flex: 1 },
  accountValue: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  accountValueText: { color: "rgba(255,255,255,0.6)", fontSize: 14, fontWeight: "500", flexShrink: 1 },
  accountValueTextFontLoaded: { fontFamily: "Rubik_700Bold", fontWeight: "400" },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 14,
  },
  rowIcon: { width: 36, alignItems: "center", justifyContent: "center" },
  rowText: { flex: 1 },
  rowTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "700" },
  rowSubtitle: { color: "rgba(255,255,255,0.6)", fontSize: 13, fontWeight: "500", marginTop: 3, lineHeight: 17 },
  optionOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", alignItems: "center" },
  anchoredOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)" },
  anchoredSheet: { position: "absolute" },
  popoverSheet: { backgroundColor: "#15202B", borderRadius: 18, borderWidth: 0 },
  popoverOptionRow: { marginHorizontal: 10, borderRadius: 14 },
  popoverOptionRowActive: { backgroundColor: "rgba(14,165,233,0.18)" },
  optionSheet: {
    backgroundColor: "#0A0A0A",
    borderRadius: 16,
    paddingVertical: 8,
    minWidth: 220,
    borderWidth: 1,
    borderColor: "#1C1C1C",
  },
  languageSheetScroll: { maxHeight: 520 },
  optionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  optionRowText: { color: "rgba(255,255,255,0.8)", fontSize: 14, fontWeight: "600" },
  optionRowTextActive: { color: "#FFFFFF", fontWeight: "800" },
  diagnosticsCard: {
    backgroundColor: "#15202B",
    borderRadius: 18,
    paddingHorizontal: 20,
    paddingVertical: 18,
    minWidth: 280,
    borderWidth: 0,
  },
  diagnosticsTitle: {
    color: "rgba(255,255,255,0.65)",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
    marginBottom: 14,
  },
  diagnosticsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
  },
  diagnosticsLabel: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  diagnosticsStatus: { fontSize: 13, fontWeight: "700" },
  diagnosticsOk: { color: "#34D399" },
  diagnosticsFail: { color: "#FF8A8A" },
  diagnosticsCloseBtn: { marginTop: 16, alignItems: "center" },
  diagnosticsCloseText: { color: "#0EA5E9", fontSize: 14, fontWeight: "800" },
  dangerText: { color: "#FF8A8A" },
  // Mavi/beyaz degrade "hap" cerceve (sectionDivider'daki AYNI gradyan) -
  // disarida gradyan kenarlik, icinde siyah dolgulu buton (kullanicinin
  // istegi uzerine kirmizi dolgudan buraya gecildi).
  signOutGradientBorder: { marginHorizontal: 18, marginTop: 24, borderRadius: 30, padding: 2 },
  signOutButton: {
    backgroundColor: "#000000",
    borderRadius: 28,
    paddingVertical: 14,
    alignItems: "center",
  },
  versionText: { color: "rgba(255,255,255,0.45)", fontSize: 12.5, fontWeight: "600", textAlign: "center", marginTop: 18 },
  signOutText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800", letterSpacing: 0.2 },
});

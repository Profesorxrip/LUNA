import { st } from "../utils/safeTop";
import BackIcon from "../components/BackIcon";
import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Modal } from "react-native";
import { WebView } from "react-native-webview";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useFonts, BebasNeue_400Regular } from "@expo-google-fonts/bebas-neue";
import { ChevronRight } from "../scaled/lucide";
import PlatformLogo from "../components/PlatformLogo";
import { triggerHaptic } from "../utils/haptics";
import { upper } from "../utils/upper";
import { EXTERNAL_PLATFORMS } from "../utils/media";

// Odadaki "giris yap" penceresiyle (DrmWebViewPlayer.tsx) AYNI tarayici
// kimligi - ayni cerezleri paylassinlar diye birebir ayni tutulur.
const USER_AGENT =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

interface Props {
  onBack: () => void;
}

type Platform = (typeof EXTERNAL_PLATFORMS)[number];

/** Ayarlar > Platform Hesaplarim: LUNA icinden giris yapilan platformlarin
 * (Prime Video vb.) listesi. Bir platforma dokununca o platformun KENDI
 * sayfasi LUNA'nin icinde acilir; kullanici orada giris yapar ya da
 * platformun kendi menusunden cikis yapar. Giris bilgisi LUNA'ya HIC
 * ulasmaz - sadece cihazdaki tarayici cerezlerinde durur (odadaki oynatici
 * ile ortak), bu yuzden "giris acik/kapali" durumu burada gosterilemez. */
export default function PlatformAccountsScreen({ onBack }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [fontsLoaded] = useFonts({ BebasNeue_400Regular });
  const [open, setOpen] = useState<Platform | null>(null);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.back")} onPress={onBack} hitSlop={10} style={styles.backTouch}>
          <BackIcon color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={[styles.title, fontsLoaded && styles.titleFontLoaded]}>{upper(t("platformAccounts.title"))}</Text>
        <View style={styles.headerSpacer} />
      </View>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.note}>{t("platformAccounts.note")}</Text>
        {EXTERNAL_PLATFORMS.map((p) => (
          <TouchableOpacity
            key={p.key}
            style={styles.row}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={p.label}
            onPress={() => {
              triggerHaptic();
              setOpen(p);
            }}
          >
            <View style={styles.logoBox}>
              <PlatformLogo platform={p.logo} size={30} />
            </View>
            <ChevronRight size={22} color="rgba(255,255,255,0.55)" strokeWidth={2} />
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Modal visible={!!open} animationType="slide" onRequestClose={() => setOpen(null)} statusBarTranslucent>
        <View style={[styles.visitPage, { paddingTop: insets.top }]}>
          <View style={styles.visitHeader}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.back")} onPress={() => setOpen(null)} hitSlop={12} style={styles.visitHeaderSide}>
              <BackIcon color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={styles.visitHeaderTitle} numberOfLines={1}>
              {open?.label}
            </Text>
            <TouchableOpacity accessibilityRole="button" onPress={() => setOpen(null)} hitSlop={12} style={styles.visitDone}>
              <Text style={styles.visitDoneText}>{t("room.platformLoginDone")}</Text>
            </TouchableOpacity>
          </View>
          {open && (
            <WebView<{}>
              source={{ uri: open.url }}
              javaScriptEnabled
              domStorageEnabled
              sharedCookiesEnabled
              thirdPartyCookiesEnabled
              userAgent={USER_AGENT}
              mediaPlaybackRequiresUserAction
              style={styles.webview}
            />
          )}
        </View>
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
  note: { color: "rgba(255,255,255,0.7)", fontSize: 14, lineHeight: 20, marginBottom: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.08)",
    marginBottom: 10,
  },
  // Logolarin kendisi zaten platformun adini yaziyor - yanina ayrica isim
  // yazilmaz ("Netflix Netflix" gibi cift gorunuyordu).
  logoBox: { flex: 1, height: 40, alignItems: "flex-start", justifyContent: "center" },
  visitPage: { flex: 1, backgroundColor: "#0B1220" },
  visitHeader: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 10, gap: 10 },
  visitHeaderSide: { width: 36, height: 36, alignItems: "flex-start", justifyContent: "center" },
  visitHeaderTitle: { flex: 1, color: "#FFFFFF", fontSize: 16, fontWeight: "700", textAlign: "center" },
  visitDone: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: "#FFFFFF" },
  visitDoneText: { color: "#0B1220", fontSize: 14, fontWeight: "700" },
  webview: { flex: 1, backgroundColor: "#0B1220" },
});

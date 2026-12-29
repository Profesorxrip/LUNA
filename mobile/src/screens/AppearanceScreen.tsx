import { st } from "../utils/safeTop";
import BackIcon from "../components/BackIcon";
import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from "react-native";
import { useTranslation } from "react-i18next";
import { useFonts, BebasNeue_400Regular } from "@expo-google-fonts/bebas-neue";
import { Sparkles } from "../scaled/lucide";
import Icon from "../components/Icon";
import { triggerHaptic } from "../utils/haptics";
import { upper } from "../utils/upper";
import { TEXT_SIZES, TextSize, getTextSize, setTextSize, isReduceMotion, setReduceMotion, useAppearanceVersion } from "../utils/appearance";

const PILL_TRACK_ON = "#38BDF8";
// "A" harfinin kutudaki boyutu - secenegin ne kadar buyuk oldugunu gosterir.
// (Bu harfler de genel orana uyar; fark gorunsun diye araliklar genis.)
const LETTER_SIZE: Record<TextSize, number> = { small: 15, normal: 19, large: 23, xlarge: 27 };

interface Props {
  onBack: () => void;
}

/** Ayarlar > Gorunum: yazi buyuklugu (4 kademe) ve "hareketi azalt".
 * Tercihler bu cihazda durur ve secilince HEMEN butun uygulamaya uygulanir
 * (bkz. utils/appearance.ts). Gorsel dil NotificationSettingsScreen ile ayni. */
export default function AppearanceScreen({ onBack }: Props) {
  const { t } = useTranslation();
  const [fontsLoaded] = useFonts({ BebasNeue_400Regular });
  useAppearanceVersion();
  const size = getTextSize();
  const reduce = isReduceMotion();

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.back")} onPress={onBack} hitSlop={10} style={styles.backTouch}>
          <BackIcon color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={[styles.title, fontsLoaded && styles.titleFontLoaded]}>{upper(t("appearance.title"))}</Text>
        <View style={styles.headerSpacer} />
      </View>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionTitle}>{t("appearance.textSize")}</Text>
        <View style={styles.sizeRow}>
          {TEXT_SIZES.map((key) => {
            const selected = key === size;
            return (
              <TouchableOpacity
                key={key}
                style={[styles.sizeBox, selected && styles.sizeBoxSelected]}
                activeOpacity={0.8}
                onPress={() => {
                  triggerHaptic();
                  setTextSize(key);
                }}
              >
                <View style={styles.sizeLetterWrap}>
                  <Text style={[styles.sizeLetter, { fontSize: LETTER_SIZE[key] }, selected && styles.sizeTextSelected]}>A</Text>
                </View>
                <Text style={[styles.sizeLabel, selected && styles.sizeTextSelected]} numberOfLines={1}>
                  {t(`appearance.size_${key}`)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={styles.preview}>
          <Text style={styles.previewTitle}>{t("appearance.previewTitle")}</Text>
          <Text style={styles.previewBody}>{t("appearance.previewBody")}</Text>
        </View>

        <View style={styles.divider} />
        <TouchableOpacity
          style={styles.row}
          activeOpacity={0.8}
          onPress={() => {
            triggerHaptic();
            setReduceMotion(!reduce);
          }}
        >
          <View style={styles.rowIcon}>
            <Sparkles size={26} color="#FFFFFF" strokeWidth={2} />
          </View>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>{t("appearance.reduceMotion")}</Text>
            <Text style={styles.rowNote}>{t("appearance.reduceMotionNote")}</Text>
          </View>
          <View style={[styles.pillTrack, reduce && styles.pillTrackOn]}>
            <View style={[styles.pillThumb, reduce ? styles.pillThumbOn : styles.pillThumbOff]} />
          </View>
        </TouchableOpacity>
      </ScrollView>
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
  sectionTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "700", marginBottom: 12 },
  sizeRow: { flexDirection: "row", gap: 8 },
  sizeBox: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 2,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  sizeBoxSelected: { borderColor: PILL_TRACK_ON, backgroundColor: "rgba(56,189,248,0.14)" },
  sizeLetterWrap: { height: 40, justifyContent: "center" },
  sizeLetter: { color: "rgba(255,255,255,0.75)", fontWeight: "800" },
  sizeLabel: { color: "rgba(255,255,255,0.75)", fontSize: 11.5, fontWeight: "700", marginTop: 2 },
  sizeTextSelected: { color: "#FFFFFF" },
  preview: { marginTop: 14, padding: 14, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.06)" },
  previewTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  previewBody: { color: "rgba(255,255,255,0.7)", fontSize: 13.5, fontWeight: "500", marginTop: 4, lineHeight: 19 },
  divider: { height: 1, backgroundColor: "rgba(255,255,255,0.12)", marginVertical: 16 },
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
});

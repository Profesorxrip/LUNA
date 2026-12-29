import { a11y } from "../utils/a11y";
import BackIcon from "../components/BackIcon";
import { st } from "../utils/safeTop";
import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import Icon from "../components/Icon";
import PremiumBadge from "../components/PremiumBadge";
import { showAlert } from "../components/CustomAlert";
import { triggerHaptic } from "../utils/haptics";

const ACCENT = "#0EA5E9";

type PlanKey = "monthly" | "sixMonth" | "nineMonth" | "yearly";

interface Props {
  onClose: () => void;
}

/** Gercek bir odeme ekrani - plan secimi ve "Devam Et" akisi tamamen
 * calisiyor, ama GERCEK tahsilat (App Store/Play Store IAP ya da Stripe)
 * henuz baglanmadi (magaza hesaplari bu ortamdan kurulamiyor) - bu yuzden
 * "Devam Et" su an durumu acikca soyleyen bir bilgi mesaji gosteriyor. */
export default function PremiumScreen({ onClose }: Props) {
  const { t } = useTranslation();
  const [selectedPlan, setSelectedPlan] = useState<PlanKey>("yearly");

  const BENEFITS = [t("premium.benefit1"), t("premium.benefit2"), t("premium.benefit3")];
  // Fiyatlar (TL) henuz gercek bir odeme saglayicisina bagli degil - para
  // birimi/tutar su an icin sabit, cevrilmiyor (bkz. yukaridaki yorum).
  const PLANS: { key: PlanKey; label: string; price: string; note?: string }[] = [
    { key: "monthly", label: t("premium.monthly"), price: "₺49,99" },
    { key: "sixMonth", label: t("premium.sixMonth"), price: "₺249,99", note: t("premium.sixMonthNote") },
    { key: "nineMonth", label: t("premium.nineMonth"), price: "₺349,99", note: t("premium.nineMonthNote") },
    { key: "yearly", label: t("premium.yearly"), price: "₺399,99", note: t("premium.yearlyNote") },
  ];

  function handleContinue() {
    triggerHaptic();
    showAlert(t("premium.paymentComingSoonTitle"), t("premium.paymentComingSoonBody"));
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("close")} onPress={onClose} hitSlop={10} style={styles.backTouch}>
          <BackIcon color="#FFFFFF" />
        </TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={styles.crownBadge}>
            <PremiumBadge size={50} />
          </View>
          <Text style={styles.title}>LUNA PREMIUM</Text>
          <Text style={styles.tagline}>{t("premium.tagline")}</Text>
        </View>

        <View style={styles.benefitList}>
          {BENEFITS.map((b) => (
            <View key={b} style={styles.benefitRow}>
              <View style={styles.benefitCheck}>
                <Icon name="check" size={14} color="#FFFFFF" />
              </View>
              <Text style={styles.benefitText}>{b}</Text>
            </View>
          ))}
        </View>

        <View style={styles.plans}>
          {PLANS.map((plan) => {
            const active = plan.key === selectedPlan;
            return (
              <TouchableOpacity
                key={plan.key}
                style={[styles.planCard, active && styles.planCardActive]}
                onPress={() => {
                  triggerHaptic();
                  setSelectedPlan(plan.key);
                }}
                activeOpacity={0.8}
              >
                <View style={[styles.radio, active && styles.radioActive]}>
                  {active && <View style={styles.radioDot} />}
                </View>
                <View style={styles.planTextCol}>
                  <Text style={styles.planLabel}>{plan.label}</Text>
                  {plan.note && <Text style={styles.planNote}>{plan.note}</Text>}
                </View>
                <Text style={styles.planPrice}>{plan.price}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <LinearGradient colors={["#FFFFFF", "#38BDF8"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.continueGradientBorder}>
          <TouchableOpacity style={styles.continueButton} onPress={handleContinue} activeOpacity={0.85}>
            <Text style={styles.continueButtonText}>{t("premium.continue")}</Text>
          </TouchableOpacity>
        </LinearGradient>
        <Text style={styles.disclaimer}>{t("premium.disclaimer")}</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  // Artik App.tsx'teki paylasilan AppBackground (degrade) arkada duruyor -
  // ProfileScreen.tsx/UserProfileScreen.tsx'teki gibi (bkz. "screen" stili orada).
  screen: { flex: 1, backgroundColor: "transparent" },
  header: { flexDirection: "row", paddingHorizontal: 14, paddingTop: st(50) },
  backTouch: { width: 36, height: 36, alignItems: "flex-start", justifyContent: "center" },
  scrollContent: { paddingBottom: 48 },
  hero: { alignItems: "center", paddingTop: 12, paddingHorizontal: 24 },
  crownBadge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "rgba(14,165,233,0.15)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  title: { color: "#FFFFFF", fontSize: 22, fontWeight: "800", letterSpacing: 0.3 },
  tagline: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 16,
    marginTop: 6,
    textAlign: "center",
  },
  benefitList: { marginTop: 32, paddingHorizontal: 24, gap: 14 },
  benefitRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  benefitCheck: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(14,165,233,0.15)",
    justifyContent: "center",
    alignItems: "center",
  },
  benefitText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700", flex: 1 },
  plans: { marginTop: 32, paddingHorizontal: 18, gap: 10 },
  planCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.1)",
  },
  planCardActive: { borderColor: ACCENT, backgroundColor: "rgba(14,165,233,0.08)" },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  radioActive: { borderColor: "#FFFFFF" },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#FFFFFF" },
  planTextCol: { flex: 1 },
  planLabel: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  planNote: { color: "#FFFFFF", fontSize: 11, fontWeight: "700", marginTop: 2 },
  planPrice: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  // Mavi/beyaz degrade cerceve, siyah dolgulu buton - ProfileScreen.tsx'teki
  // "Cikis Yap" butonuyla AYNI yontem (kullanicinin istegi uzerine).
  continueGradientBorder: { marginHorizontal: 18, marginTop: 28, borderRadius: 14, padding: 2 },
  continueButton: {
    backgroundColor: "#000000",
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
  },
  continueButtonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800", letterSpacing: 0.2 },
  disclaimer: { color: "rgba(255,255,255,0.4)", fontSize: 12, fontWeight: "500", textAlign: "center", marginTop: 14 },
});

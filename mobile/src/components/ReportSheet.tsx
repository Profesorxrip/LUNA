import { AnimatedSheet, useSheetDragToClose } from "../utils/useSheetDragToClose";
import React, { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import { Check } from "lucide-react-native";
import { getSocket } from "../services/socket";
import { showAlert } from "./CustomAlert";
import { upper } from "../utils/upper";

// Uygulamadaki BUTUN "Bildir" dugmelerinin actigi ortak sikayet penceresi:
// once sebep secilir, istenirse ayrinti yazilir. Eskiden cogu yerde sebep
// sorulmadan sabit bir yazi gonderiliyordu; sikayete bakan kisi neyin
// sikayet edildigini anlayamiyordu (bkz. migration 0072).
//
// showAlert gibi modul seviyesinde cagrilir: openReport({...}). Gercek
// pencereyi <ReportSheetHost/> tutar (App.tsx'te bir kez mount edilir).

export type ReportCategory = "harassment" | "spam" | "inappropriate" | "fakeAccount" | "other";

export interface ReportRequest {
  /** Sikayet edilen kisi (oda mesajinda sunucu kendisi bulur). */
  targetUserId?: string | null;
  /** Baslikta gosterilecek isim - verilmezse genel baslik. */
  targetName?: string | null;
  /** Nerede: "dm" | "group" | "room" | "profile" ... */
  contextType?: string;
  /** Ilgili oda kodu / grup id'si / mesaj id'si. */
  contextId?: string | null;
  /** Oda sohbetindeki tek bir mesaj sikayet ediliyorsa o mesajin id'si. */
  roomMessageId?: string;
  /** Basarili olunca gosterilecek yazi (verilmezse genel tesekkur). */
  successBody?: string;
  onDone?: (ok: boolean) => void;
}

let openFn: ((request: ReportRequest) => void) | null = null;

export function openReport(request: ReportRequest): void {
  openFn?.(request);
}

const CATEGORIES: { key: ReportCategory; labelKey: string }[] = [
  { key: "harassment", labelKey: "report.catHarassment" },
  { key: "spam", labelKey: "report.catSpam" },
  { key: "inappropriate", labelKey: "report.catInappropriate" },
  { key: "fakeAccount", labelKey: "report.catFakeAccount" },
  { key: "other", labelKey: "report.catOther" },
];

export default function ReportSheetHost() {
  const { t } = useTranslation();
  const [request, setRequest] = useState<ReportRequest | null>(null);
  const [category, setCategory] = useState<ReportCategory | null>(null);
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    openFn = (next) => {
      setCategory(null);
      setDetails("");
      setSending(false);
      setRequest(next);
    };
    return () => {
      openFn = null;
    };
  }, []);

  function close() {
    if (sending) return;
    setRequest(null);
  }

  function submit() {
    if (!request || !category || sending) return;
    setSending(true);
    const current = request;
    const finish = (ok: boolean) => {
      setSending(false);
      setRequest(null);
      if (ok) showAlert(t("dm.reportSentTitle"), current.successBody || t("dm.reportSentBody"));
      else showAlert(t("dm.reportFailedTitle"), t("dm.reportFailedBody"));
      current.onDone?.(ok);
    };
    const socket = getSocket().timeout(8000);
    const reason = details.trim();
    if (current.roomMessageId) {
      socket.emit("message:report", { messageId: current.roomMessageId, category, reason }, (err: any, res: any) =>
        finish(!err && !!res?.ok)
      );
      return;
    }
    socket.emit(
      "report:submit",
      {
        targetUserId: current.targetUserId || undefined,
        reason,
        category,
        contextType: current.contextType,
        contextId: current.contextId || undefined,
      },
      (err: any, res: any) => finish(!err && !!res?.ok)
    );
  }

  // Kanca her cizimde ayni sirada calismali: erken cikistan ONCE.
  const drag = useSheetDragToClose(!!request, close);
  if (!request) return null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={close}>
          <AnimatedSheet activeOpacity={1} style={[styles.card, drag.sheetStyle]} onPress={() => {}}>
            <View {...drag.handleProps}>
              <View style={styles.handle} />
            </View>
            <Text style={styles.title}>
              {request.targetName ? t("dm.reportTitle", { name: request.targetName }) : t("report.titleGeneric")}
            </Text>
            <Text style={styles.subtitle}>{t("report.subtitle")}</Text>
            {CATEGORIES.map((c) => {
              const selected = category === c.key;
              return (
                <TouchableOpacity
                  key={c.key}
                  style={[styles.row, selected && styles.rowSelected]}
                  onPress={() => setCategory(c.key)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                >
                  <Text style={[styles.rowText, selected && styles.rowTextSelected]}>{t(c.labelKey)}</Text>
                  <View style={[styles.radio, selected && styles.radioSelected]}>
                    {selected && <Check size={14} color="#0B1B33" strokeWidth={3.6} />}
                  </View>
                </TouchableOpacity>
              );
            })}
            <TextInput
              style={styles.input}
              value={details}
              onChangeText={setDetails}
              placeholder={t("report.detailsPlaceholder")}
              placeholderTextColor={MUTED}
              multiline
              maxLength={500}
            />
            <LinearGradient
              colors={["#FFFFFF", "#38BDF8"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.submitBorder, (!category || sending) && styles.submitDisabled]}
            >
              <TouchableOpacity style={styles.submitBtn} onPress={submit} disabled={!category || sending} accessibilityRole="button">
                <Text style={styles.submitText}>{upper(t("dm.reportSend"))}</Text>
              </TouchableOpacity>
            </LinearGradient>
          </AnimatedSheet>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const TEXT = "#FFFFFF";
const MUTED = "rgba(255,255,255,0.55)";

// DMScreen.tsx'teki eski sikayet penceresiyle AYNI gorunum (koyu lacivert
// kart, ustte tutamac, beyaz-mavi cerceveli siyah "Gonder" dugmesi).
const styles = StyleSheet.create({
  flex: { flex: 1 },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  card: {
    backgroundColor: "#15202B",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingTop: 18,
    paddingBottom: 30,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#3A4C5E", marginBottom: 14 },
  title: { color: TEXT, fontSize: 16, fontWeight: "700", marginBottom: 4, alignSelf: "flex-start" },
  subtitle: { color: MUTED, fontSize: 12, marginBottom: 10, alignSelf: "flex-start" },
  row: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 4,
  },
  rowSelected: { backgroundColor: "rgba(56,189,248,0.14)" },
  rowText: { color: TEXT, fontSize: 15 },
  rowTextSelected: { fontWeight: "700" },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: "#3A4C5E",
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: { backgroundColor: "#FFFFFF", borderColor: "#FFFFFF" },
  input: {
    width: "100%",
    minHeight: 64,
    backgroundColor: "#0E0C0A",
    borderRadius: 10,
    color: TEXT,
    fontSize: 14,
    padding: 12,
    marginTop: 8,
    textAlignVertical: "top",
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  submitBorder: { alignSelf: "stretch", borderRadius: 10, padding: 2, marginTop: 14 },
  submitDisabled: { opacity: 0.4 },
  submitBtn: { backgroundColor: "#000000", borderRadius: 8, paddingVertical: 14, alignItems: "center" },
  submitText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800", letterSpacing: 0.2 },
});

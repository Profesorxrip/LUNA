import { a11y } from "../utils/a11y";
import React, { useEffect, useState } from "react";
import { Modal, View, Text, TextInput, Image, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { CircleArrowDown, Plus, Camera } from "lucide-react-native";
import * as ImagePicker from "expo-image-picker";
import { showAlert } from "./CustomAlert";
import RoomAnchoredSheet, { RoomAnchor } from "./RoomAnchoredSheet";

interface Props {
  visible: boolean;
  // Secenek fotograflari yuklenirken true - geri/gonder butonlarini
  // kilitler (bkz. DMScreen.tsx sendPoll - FilePreviewModal'daki
  // "uploading" ile AYNI mantik).
  sending?: boolean;
  onCancel: () => void;
  onSend: (question: string, options: string[], optionImages: (string | null)[]) => void;
  // Sadece RoomScreen.tsx'ten verilir - bkz. LocationPickerModal'daki AYNI prop.
  roomAnchor?: RoomAnchor;
  // Profil gonderisi (UserProfileScreen) icin: gonderi anketinin kendi
  // sinirlari (4 secenek, soru 140 / secenek 60 karakter) ve yeniden
  // acilinca daha once yazilan anket. Verilmezse mesajlardaki davranis.
  maxOptions?: number;
  questionMaxLength?: number;
  optionMaxLength?: number;
  initial?: { question: string; options: string[]; images: (string | null)[] };
}

const MAX_OPTIONS = 10;
const TEXT = "#F5F0E6";
const MUTED = "#9A8F80";

/** "Anket" ek menusunden acilan ekran - ust bar Konum/Dosya Gönder ile AYNI
 * (geri ok sol ustte, gonder oku sag ustte - en az 2 dolu secenek + soru
 * yazilinca aktif olur); altindaki soru/secenek kutulari ise kullanicinin
 * "gönderi oluşturma ekranındaki anket ekranıyla aynı olsa" istegiyle
 * UserProfileScreen.tsx'teki gonderi anketi (pollQuestionInput/
 * pollOptionInput/pollOptionImageButton/pollAddOptionButton) ile BIREBIR
 * AYNI gorunumde. Soru + en az 2 (en fazla 10) secenek yazilir, "Seçenek
 * Ekle" ile yeni satir eklenir, bir secenegin "×" ikonuna basinca (en az 2
 * kalacak sekilde) kaldirilir.
 *
 * Kullanici: "Ama o ankette fotoğraf ekleme özelliğide vardı" - gonderi
 * anketindeki (composerPollOptionImages) ile AYNI sekilde her secenegin
 * KENDI (opsiyonel) fotografi olabilir - kutucuga basinca Fotoğraf Çek/Seç
 * secenekleri sunan KENDI kucuk sheet'i (imageSheetTarget) acilir - "aralardaki
 * çizgiyi kaldır" istegiyle paylasilan showAlert'ten (satirlari cizgiyle ayiran,
 * TUM uygulamada kullanilan ortak bilesen) BILINCLI olarak AYRI tutuldu. */
export default function PollComposerModal({
  visible,
  sending = false,
  onCancel,
  onSend,
  roomAnchor,
  maxOptions = MAX_OPTIONS,
  questionMaxLength = 300,
  optionMaxLength = 100,
  initial,
}: Props) {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [images, setImages] = useState<(string | null)[]>([null, null]);
  // "Fotoğraf Ekle" kutucugu - kullanicinin "aralardaki çizgiyi kaldır"
  // istegiyle paylasilan showAlert YERINE (o her yerde kullanilan bir
  // bilesen, oradaki cizgileri kaldirmak TUM uygulamadaki uyarilari
  // etkilerdi) KENDI, satirlar arasinda cizgisiz kucuk sheet'i.
  const [imageSheetTarget, setImageSheetTarget] = useState<number | null>(null);

  useEffect(() => {
    if (!visible) {
      setQuestion("");
      setOptions(["", ""]);
      setImages([null, null]);
      setImageSheetTarget(null);
    } else if (initial && initial.options.length >= 2) {
      // Gonderide daha once eklenmis anket duzenlenmek icin yeniden acildi
      setQuestion(initial.question);
      setOptions(initial.options.slice(0, maxOptions));
      setImages(initial.options.slice(0, maxOptions).map((_, i) => initial.images[i] ?? null));
    }
  }, [visible]);

  const entries = options.map((o, i) => ({ text: o.trim(), image: images[i] ?? null })).filter((e) => e.text.length > 0);
  const filledOptions = entries.map((e) => e.text);
  const filledImages = entries.map((e) => e.image);
  const canSend = !sending && question.trim().length > 0 && filledOptions.length >= 2;

  function changeOption(index: number, text: string) {
    setOptions((prev) => prev.map((o, i) => (i === index ? text : o)));
  }
  function addOption() {
    if (options.length >= maxOptions) return;
    setOptions((prev) => [...prev, ""]);
    setImages((prev) => [...prev, null]);
  }
  function removeOption(index: number) {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((_, i) => i !== index));
    setImages((prev) => prev.filter((_, i) => i !== index));
  }
  function setOptionImage(index: number, uri: string | null) {
    setImages((prev) => prev.map((u, i) => (i === index ? uri : u)));
  }
  async function takePhoto(index: number) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      showAlert(t("dm.permissionRequiredTitle"), t("dm.cameraPermissionRequiredBody"));
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (result.canceled || !result.assets?.[0]) return;
    setOptionImage(index, result.assets[0].uri);
  }
  async function pickFromGallery(index: number) {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAlert(t("dm.permissionRequiredTitle"), t("dm.permissionRequiredBody"));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (result.canceled || !result.assets?.[0]) return;
    setOptionImage(index, result.assets[0].uri);
  }
  function pickOptionImage(index: number) {
    setImageSheetTarget(index);
  }
  function closeImageSheet() {
    setImageSheetTarget(null);
  }
  function handleImageSheetTakePhoto() {
    const index = imageSheetTarget;
    setImageSheetTarget(null);
    if (index !== null) takePhoto(index);
  }
  function handleImageSheetPickFromGallery() {
    const index = imageSheetTarget;
    setImageSheetTarget(null);
    if (index !== null) pickFromGallery(index);
  }
  function handleSend() {
    if (!canSend) return;
    onSend(question.trim(), filledOptions, filledImages);
  }

  const screenContent = (
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={[styles.header, { paddingTop: roomAnchor ? 10 : insets.top + 40 }]}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("back")} style={styles.headerBtn} onPress={onCancel} disabled={sending} hitSlop={10}>
            <View style={{ transform: [{ rotate: "90deg" }] }}>
              <CircleArrowDown size={22} color="#FFFFFF" />
            </View>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t("dm.pollComposerTitle")}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("send")} style={styles.headerBtn} onPress={handleSend} disabled={!canSend} hitSlop={10}>
            <View style={{ transform: [{ rotate: "180deg" }] }}>
              <CircleArrowDown size={22} color={canSend ? "#FFFFFF" : "rgba(255,255,255,0.4)"} />
            </View>
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
          <TextInput
            style={styles.questionInput}
            value={question}
            onChangeText={setQuestion}
            placeholder={t("dm.pollQuestionPlaceholder")}
            placeholderTextColor={MUTED}
            multiline
            maxLength={questionMaxLength}
          />

          {options.map((opt, i) => (
            <View key={i} style={styles.optionRow}>
              <TouchableOpacity onPress={() => pickOptionImage(i)} style={styles.optionImageButton} activeOpacity={0.8}>
                {images[i] ? (
                  <>
                    <Image source={{ uri: images[i]! }} style={styles.optionImage} />
                    <TouchableOpacity style={styles.optionImageRemove} onPress={() => setOptionImage(i, null)} hitSlop={8}>
                      <Text style={styles.removeBtnTextSmall}>×</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <Camera size={16} color={MUTED} />
                )}
              </TouchableOpacity>
              <TextInput
                style={styles.optionInput}
                value={opt}
                onChangeText={(text) => changeOption(i, text)}
                placeholder={t("dm.pollOptionPlaceholder", { number: i + 1 })}
                placeholderTextColor={MUTED}
                maxLength={optionMaxLength}
              />
              {options.length > 2 && (
                <TouchableOpacity style={styles.removeBtn} onPress={() => removeOption(i)} hitSlop={8}>
                  <Text style={styles.removeBtnText}>×</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}

          {options.length < maxOptions && (
            <TouchableOpacity style={styles.addOptionBtn} onPress={addOption} activeOpacity={0.8}>
              <Plus size={16} color="#FFFFFF" />
              <Text style={styles.addOptionText}>{t("dm.pollAddOption")}</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
  );

  return (
    <>
      {roomAnchor ? (
        <RoomAnchoredSheet visible={visible} onClose={onCancel} {...roomAnchor}>
          {screenContent}
        </RoomAnchoredSheet>
      ) : (
        <Modal visible={visible} animationType="slide" onRequestClose={onCancel} statusBarTranslucent>
          {screenContent}
        </Modal>
      )}

      <Modal visible={imageSheetTarget !== null} transparent animationType="fade" onRequestClose={closeImageSheet} statusBarTranslucent>
        <TouchableOpacity style={styles.imageSheetOverlay} activeOpacity={1} onPress={closeImageSheet}>
          <View style={styles.imageSheetCard}>
            <Text style={styles.imageSheetTitle}>{t("dm.pollOptionImageTitle")}</Text>
            <TouchableOpacity style={styles.imageSheetRow} onPress={handleImageSheetTakePhoto} activeOpacity={0.7}>
              <Text style={styles.imageSheetRowText}>{t("userProfile.takePhoto")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.imageSheetRow} onPress={handleImageSheetPickFromGallery} activeOpacity={0.7}>
              <Text style={styles.imageSheetRowText}>{t("userProfile.bannerPhotoPick")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.imageSheetRow} onPress={closeImageSheet} activeOpacity={0.7}>
              <Text style={[styles.imageSheetRowText, styles.imageSheetCancelText]}>{t("common.cancel")}</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#15202B" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  headerBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  headerTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  body: { flex: 1, paddingHorizontal: 16 },
  questionInput: {
    color: TEXT,
    fontSize: 15,
    fontWeight: "600",
    backgroundColor: "#0A0F14",
    borderWidth: 1,
    borderColor: "#FFFFFF",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 16,
    marginBottom: 14,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  optionRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  optionImageButton: {
    width: 52,
    height: 52,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#404040",
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    overflow: "visible",
  },
  optionImage: { width: 52, height: 52, borderRadius: 10 },
  optionImageRemove: {
    position: "absolute",
    top: -4,
    right: -4,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#000000",
    borderWidth: 1,
    borderColor: "#404040",
    alignItems: "center",
    justifyContent: "center",
  },
  removeBtnTextSmall: { color: TEXT, fontSize: 10, lineHeight: 11, fontWeight: "700" },
  optionInput: {
    flex: 1,
    color: TEXT,
    fontSize: 14,
    fontWeight: "600",
    backgroundColor: "#0A0F14",
    borderWidth: 1,
    borderColor: "#FFFFFF",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  removeBtn: { width: 24, height: 24, alignItems: "center", justifyContent: "center" },
  removeBtnText: { color: TEXT, fontSize: 13, lineHeight: 14, fontWeight: "700" },
  addOptionBtn: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", marginTop: 2, marginBottom: 18 },
  addOptionText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  imageSheetOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", alignItems: "center", padding: 32 },
  imageSheetCard: { width: "100%", maxWidth: 320, backgroundColor: "#15202B", borderRadius: 18, paddingVertical: 8 },
  imageSheetTitle: { color: TEXT, fontSize: 15, fontWeight: "700", textAlign: "center", paddingTop: 14, paddingBottom: 10, paddingHorizontal: 20 },
  imageSheetRow: { paddingVertical: 14, alignItems: "center", justifyContent: "center" },
  imageSheetRowText: { color: "#0EA5E9", fontSize: 15, fontWeight: "600" },
  imageSheetCancelText: { color: MUTED, fontWeight: "500" },
});

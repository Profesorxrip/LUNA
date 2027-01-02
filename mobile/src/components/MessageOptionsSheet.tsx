import { AnimatedSheet, useSheetDragToClose } from "../utils/useSheetDragToClose";
import AnimatedEmoji from "./AnimatedEmoji";
import { useMemo, useState } from "react";
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet, FlatList } from "react-native";
import { useTranslation } from "react-i18next";
import { Copy, Search, TriangleAlert, X, Pencil, Trash2 } from "../scaled/lucide";
import Icon from "./Icon";
import Avatar from "./Avatar";
import { getAllEmojis } from "../data/emojiCategories";
import { searchEmojis } from "../data/emojiSearch";
import type { ChatMessage } from "../services/socket";

const COLS = 7;
const QUICK_EMOJIS = ["😂", "❤️", "😮", "😢", "🙏", "👍"];

function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

interface Props {
  visible: boolean;
  message: ChatMessage | null;
  onClose: () => void;
  onCopy: () => void;
  onReply: () => void;
  onReport: () => void;
  // Yalnizca KENDI mesajinda verilir.
  onEdit?: () => void;
  onForward?: () => void;
  onDelete?: () => void;
  onSelectEmoji: (emoji: string) => void;
}

/** Rave'deki gibi bir mesaja BASILI TUTUNCA acilan kart - artik mesajin
 * oldugu yerde "asili" degil, ekranin ALTINA sabit bir panel (bottom sheet)
 * olarak aciliyor: mesaj sohbetin neresinde olursa olsun konum hep ayni ve
 * ongorulebilir. Varsayilan halde sadece 6 hizli tepki emojisi gosterilir -
 * arama butonuna basilinca TAM emoji klavyesi (ayni veri kaynagi,
 * EmojiPickerSheet'teki gibi) bu panelin icinde acilir. */
export default function MessageOptionsSheet({ visible, message, onClose, onCopy, onReply, onReport, onEdit, onForward, onDelete, onSelectEmoji }: Props) {
  const { t, i18n } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const searching = query.trim().length > 0;
  const allEmojiList = useMemo(() => getAllEmojis().map((e) => e.emoji), [i18n.language]);
  const emojis = useMemo(() => (searching ? searchEmojis(query) : allEmojiList), [query, searching, allEmojiList]);

  function handleClose() {
    setExpanded(false);
    setQuery("");
    onClose();
  }

  function collapse() {
    setExpanded(false);
    setQuery("");
  }

  // Kanca her cizimde ayni sirada calismali: erken cikistan ONCE.
  const drag = useSheetDragToClose(visible, handleClose);
  if (!message) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose} statusBarTranslucent>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={handleClose}>
        <AnimatedSheet activeOpacity={1} style={[styles.sheet, drag.sheetStyle]} onPress={() => {}}>
          {/* Tutamac: asagi surukleyince kutu kapanir. Parmak ince cizgiyi
              tutturmak zorunda kalmasin diye dokunma alani genis. */}
          <View {...drag.handleProps} style={styles.handleArea}>
            <View style={styles.handle} />
          </View>

          <View style={styles.previewRow}>
            <Avatar name={message.from || "?"} avatarUrl={message.fromAvatarUrl} size={36} />
            <View style={styles.previewTextCol}>
              <Text style={styles.previewText} numberOfLines={4}>
                <Text style={styles.previewFrom}>{message.from}: </Text>
                {message.text}
              </Text>
              <Text style={styles.previewTime}>{formatTime(message.ts)}</Text>
            </View>
          </View>

          {expanded ? (
            <>
              <View style={styles.searchBar}>
                <TouchableOpacity onPress={collapse} hitSlop={10} accessibilityLabel={t("messageOptions.backToQuickReactions")}>
                  <X size={18} color="#E5E7EB" strokeWidth={2.2} />
                </TouchableOpacity>
                <Icon name="search" size={16} color="rgba(255,255,255,0.6)" strokeWidth={2.2} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder={t("messageOptions.searchPlaceholder")}
                  placeholderTextColor="rgba(255,255,255,0.5)"
                  style={styles.searchInput}
                  autoCorrect={false}
                  autoFocus
                />
              </View>
              {searching && emojis.length === 0 ? (
                <Text style={styles.noResults}>{t("emoji.noResults")}</Text>
              ) : (
                <FlatList
                  data={emojis}
                  keyExtractor={(e, i) => `${e}-${i}`}
                  numColumns={COLS}
                  renderItem={({ item }) => (
                    <TouchableOpacity style={styles.emojiCell} onPress={() => onSelectEmoji(item)}>
                      <Text style={styles.emojiText}>{item}</Text>
                    </TouchableOpacity>
                  )}
                  initialNumToRender={28}
                  windowSize={6}
                  style={styles.emojiGridList}
                  contentContainerStyle={styles.emojiGrid}
                  keyboardShouldPersistTaps="handled"
                />
              )}
            </>
          ) : (
            <>
              <View style={styles.quickRow}>
                {QUICK_EMOJIS.map((emoji) => (
                  <TouchableOpacity key={emoji} style={styles.quickEmoji} onPress={() => onSelectEmoji(emoji)}>
                    <AnimatedEmoji emoji={emoji} size={26} />
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={styles.expandButton}
                  onPress={() => setExpanded(true)}
                  hitSlop={6}
                  accessibilityLabel={t("messageOptions.searchAllEmojis")}
                >
                  <Icon name="search" size={18} color="#E5E7EB" strokeWidth={2.1} />
                </TouchableOpacity>
              </View>

              {/* Ikonlar grup / ozel mesajdaki basili tutma menusuyle AYNI. */}
              <View style={styles.actionsList}>
                <TouchableOpacity style={styles.actionRow} onPress={onReply} activeOpacity={0.7}>
                  <View style={{ transform: [{ scaleX: -1 }] }}>
                    <Icon name="undoArrow" size={21} color="#FFFFFF" />
                  </View>
                  <Text style={styles.actionLabel}>{t("messageOptions.reply")}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.actionRow} onPress={onCopy} activeOpacity={0.7}>
                  <Copy size={21} color="#FFFFFF" />
                  <Text style={styles.actionLabel}>{t("messageOptions.copy")}</Text>
                </TouchableOpacity>
                {!!onEdit && (
                  <TouchableOpacity style={styles.actionRow} onPress={onEdit} activeOpacity={0.7}>
                    <Pencil size={21} color="#FFFFFF" />
                    <Text style={styles.actionLabel}>{t("chat.actionEdit")}</Text>
                  </TouchableOpacity>
                )}
                {!!onForward && (
                  <TouchableOpacity style={styles.actionRow} onPress={onForward} activeOpacity={0.7}>
                    <Icon name="undoArrow" size={21} color="#FFFFFF" />
                    <Text style={styles.actionLabel}>{t("dm.actionForward")}</Text>
                  </TouchableOpacity>
                )}
                {!!onDelete && (
                  <TouchableOpacity style={styles.actionRow} onPress={onDelete} activeOpacity={0.7}>
                    <Trash2 size={21} color="#FF4D4F" />
                    <Text style={[styles.actionLabel, { color: "#FF4D4F" }]}>{t("a11y.delete")}</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={[styles.actionRow, styles.actionRowLast]} onPress={onReport} activeOpacity={0.7}>
                  <TriangleAlert size={21} color="#FF4D4F" />
                  <Text style={[styles.actionLabel, { color: "#FF4D4F" }]}>{t("profileOptions.report")}</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </AnimatedSheet>
      </TouchableOpacity>
    </Modal>
  );
}

// Renkler ve bicim uygulamanin geri kalaniyla AYNI: oda ayarlari kutusunun
// laciverti (#122238), mesaj barindaki cam dugmeler, yuvarlak kartlar.
const GLASS = "rgba(255,255,255,0.07)";
const GLASS_BORDER = "rgba(255,255,255,0.09)";
const styles = StyleSheet.create({
  // Arkasi KARARMAZ (kullanici istegi): sohbet oldugu gibi gorunur.
  backdrop: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    backgroundColor: "#122238",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: GLASS_BORDER,
    paddingBottom: 26,
    maxHeight: "72%",
  },
  handleArea: { paddingTop: 10, paddingBottom: 10 },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.3)", alignSelf: "center" },
  previewRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginHorizontal: 14, marginTop: 0, padding: 12, borderRadius: 16, backgroundColor: GLASS, borderWidth: 1, borderColor: GLASS_BORDER },
  previewTextCol: { flex: 1, gap: 3 },
  previewText: { color: "#FFFFFF", fontSize: 14, lineHeight: 19 },
  previewFrom: { fontWeight: "700" },
  previewTime: { color: "rgba(255,255,255,0.5)", fontSize: 11 },
  quickRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 12 },
  quickEmoji: { width: 42, height: 42, borderRadius: 21, backgroundColor: GLASS, borderWidth: 1, borderColor: GLASS_BORDER, justifyContent: "center", alignItems: "center" },
  // Emoji dairenin TAM ortasinda dursun: sabit satir yuksekligi, yazi tipinin
  // kendi ust/alt boslugu kapali (Android), 1 px asagi (emoji govdesi satirin
  // biraz ustunde kaliyor).
  quickEmojiText: { fontSize: 22, lineHeight: 28, height: 28, textAlign: "center", textAlignVertical: "center", includeFontPadding: false, transform: [{ translateY: 0.8 }] },
  expandButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(255,255,255,0.14)", borderWidth: 1, borderColor: GLASS_BORDER, justifyContent: "center", alignItems: "center" },
  actionsList: { marginHorizontal: 14, borderRadius: 16, backgroundColor: GLASS, borderWidth: 1, borderColor: GLASS_BORDER, overflow: "hidden" },
  actionRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, paddingHorizontal: 16, borderBottomWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  actionRowLast: { borderBottomWidth: 0 },
  actionLabel: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: GLASS,
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    borderRadius: 21,
    height: 42,
    paddingHorizontal: 14,
    gap: 10,
    marginHorizontal: 14,
    marginTop: 12,
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 14,
    paddingVertical: 0,
    includeFontPadding: false,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  noResults: { color: "rgba(255,255,255,0.6)", fontSize: 12, fontWeight: "500", textAlign: "center", marginTop: 32, marginBottom: 20 },
  emojiGridList: { maxHeight: 220 },
  emojiGrid: { paddingHorizontal: 8, paddingBottom: 12 },
  emojiCell: { flex: 1, height: 38, borderRadius: 9, justifyContent: "center", alignItems: "center" },
  emojiText: { fontSize: 22 },
});

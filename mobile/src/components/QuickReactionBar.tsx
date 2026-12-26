import { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from "react-native";
import { Plus } from "lucide-react-native";
import EmojiPickerSheet from "./EmojiPickerSheet";
import { a11y } from "../utils/a11y";

// Oda ekranindaki basili tutma kutusuyla (MessageOptionsSheet.tsx) AYNI liste.
// Ilk 6 emoji hemen gorunur, devami yana kaydirinca gelir.
export const QUICK_REACTION_EMOJIS = ["😂", "❤️", "😮", "😢", "🙏", "👍", "🔥", "🥰", "👏", "😡", "🎉", "💯", "😍", "🤔", "😭", "👎"];

interface Props {
  /** Kendi mesajimsa saga, degilse sola yaslanir (balonla ayni taraf). */
  mine: boolean;
  /** Su anki tepkim - o emoji vurgulu gorunur, tekrar basinca geri alinir. */
  current?: string | null;
  onPick: (emoji: string) => void;
}

/** Grup / ozel mesajda bir mesaja BASILI TUTUNCA o mesajin hemen ustunde
 * cikan hizli tepki kutusu. Satirin ICINDE (normal akista) durur: balonun
 * disina tasan bir katman olsaydi Android'de dokunuslar ulasmazdi. */
export default function QuickReactionBar({ mine, current, onPick }: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);
  return (
    <View style={[styles.row, mine ? styles.rowMine : styles.rowTheirs]}>
      <View style={styles.bar}>
        {/* Emojiler yana kaydirilir; "+" her zaman sagda sabit durur. */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          {QUICK_REACTION_EMOJIS.map((emoji) => (
            <TouchableOpacity
              key={emoji}
              accessibilityRole="button"
              accessibilityLabel={emoji}
              activeOpacity={0.7}
              style={[styles.cell, current === emoji && styles.cellOn]}
              onPress={() => onPick(emoji)}
            >
              <Text style={styles.emoji}>{emoji}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        {/* "+": tum emojilerin oldugu pencereyi acar (WhatsApp'taki gibi). */}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("emoji")} activeOpacity={0.7} style={styles.plus} onPress={() => setPickerOpen(true)}>
          <Plus size={20} color="#E5E7EB" strokeWidth={2.4} />
        </TouchableOpacity>
      </View>
      <EmojiPickerSheet
        visible={pickerOpen}
        selected={current || ""}
        onSelect={(emoji) => {
          setPickerOpen(false);
          onPick(emoji);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", marginTop: 6, marginBottom: 4 },
  rowMine: { justifyContent: "flex-end" },
  rowTheirs: { justifyContent: "flex-start" },
  // Oda ayarlari / basili tutma kutusuyla ayni lacivert, hap seklinde.
  bar: {
    flexDirection: "row",
    alignItems: "center",
    padding: 4,
    maxWidth: "100%",
    borderRadius: 24,
    backgroundColor: "#122238",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  // 6 emoji genisliginde pencere; fazlasi kaydirinca gorunur.
  scroll: { maxWidth: 6 * 42, flexGrow: 0 },
  scrollContent: { gap: 2, alignItems: "center" },
  plus: { width: 40, height: 40, borderRadius: 20, marginLeft: 4, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.14)" },
  cell: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  cellOn: { backgroundColor: "rgba(255,255,255,0.16)" },
  emoji: { fontSize: 22, lineHeight: 28, height: 28, textAlign: "center", textAlignVertical: "center", includeFontPadding: false, transform: [{ translateY: 0.8 }] },
});

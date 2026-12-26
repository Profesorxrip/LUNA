import { View, Text, TouchableOpacity, StyleSheet } from "react-native";

// Oda ekranindaki basili tutma kutusuyla (MessageOptionsSheet.tsx) AYNI liste.
export const QUICK_REACTION_EMOJIS = ["😂", "❤️", "😮", "😢", "🙏", "👍"];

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
  return (
    <View style={[styles.row, mine ? styles.rowMine : styles.rowTheirs]}>
      <View style={styles.bar}>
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
      </View>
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
    gap: 2,
    padding: 4,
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
  cell: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  cellOn: { backgroundColor: "rgba(255,255,255,0.16)" },
  emoji: { fontSize: 22, lineHeight: 28, height: 28, textAlign: "center", textAlignVertical: "center", includeFontPadding: false, transform: [{ translateY: 0.8 }] },
});

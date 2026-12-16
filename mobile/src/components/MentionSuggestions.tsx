import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Avatar from "./Avatar";

export interface MentionCandidate {
  userId: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
}

interface Props {
  candidates: MentionCandidate[];
  onPick: (candidate: MentionCandidate) => void;
}

/** Grupta yazarken "@" yazinca yazma kutusunun hemen ustunde acilan uye
 * listesi. Bir uyeye dokununca "@kullaniciadi " olarak yaziya eklenir
 * (bkz. utils/messageText.ts mentionQuery / applyMention). */
export default function MentionSuggestions({ candidates, onPick }: Props) {
  if (!candidates.length) return null;
  return (
    <View style={styles.wrap}>
      <ScrollView keyboardShouldPersistTaps="always" style={styles.scroll}>
        {candidates.map((c) => (
          <TouchableOpacity key={c.userId} style={styles.row} onPress={() => onPick(c)} activeOpacity={0.7}>
            <Avatar name={c.name} avatarUrl={c.avatarUrl} size={30} ring={false} />
            <Text style={styles.name} numberOfLines={1}>
              {c.name}
            </Text>
            <Text style={styles.handle} numberOfLines={1}>
              @{c.handle}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 6,
    borderRadius: 16,
    backgroundColor: "#1E293B",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    overflow: "hidden",
  },
  scroll: { maxHeight: 196 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 9 },
  name: { color: "#FFFFFF", fontSize: 14, fontWeight: "600", flexShrink: 1 },
  handle: { color: "rgba(255,255,255,0.55)", fontSize: 13, flex: 1 },
});

import { AnimatedSheet, useSheetDragToClose } from "../utils/useSheetDragToClose";
import { s as scalePx } from "../utils/screenScale";
import { Modal, View, Text, TouchableOpacity, StyleSheet, ScrollView } from "react-native";
import { useTranslation } from "react-i18next";
import Avatar from "./Avatar";
import { formatMessageTime } from "../utils/time";

interface Person {
  userId: string;
  name: string;
  avatarUrl?: string | null;
  at?: number;
}

interface Props {
  visible: boolean;
  seen: Person[];
  notSeen: Person[];
  onClose: () => void;
}

/** Grupta kendi mesajima basili tutup "Görenler"e basinca acilan panel -
 * ReactionDetailsSheet.tsx ile AYNI alt panel deseni. Ustte mesaji
 * gorenler (gordukleri saatle), altta henuz gormeyenler. "Goruldu
 * Bilgisi"ni kapatan uyeler hep "gormeyenler"de kalir. */
export default function GroupSeenSheet({ visible, seen, notSeen, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const drag = useSheetDragToClose(visible, onClose);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose}>
        <AnimatedSheet activeOpacity={1} style={[styles.sheet, drag.sheetStyle]} onPress={() => {}}>
          <View {...drag.handleProps}>
            <View style={styles.handle} />
          </View>
          <ScrollView>
            <Text style={styles.title}>{t("chat.actionSeenBy")}</Text>
            {seen.length === 0 && <Text style={styles.empty}>{t("chat.seenByNone")}</Text>}
            {seen.map((p) => (
              <View key={p.userId} style={styles.row}>
                <Avatar name={p.name} avatarUrl={p.avatarUrl} size={32} ring={false} />
                <Text style={styles.name} numberOfLines={1}>
                  {p.name}
                </Text>
                {!!p.at && <Text style={styles.time}>{formatMessageTime(p.at, i18n.language)}</Text>}
              </View>
            ))}
            {notSeen.length > 0 && (
              <>
                <Text style={[styles.title, { marginTop: scalePx(14) }]}>{t("chat.notSeenYet")}</Text>
                {notSeen.map((p) => (
                  <View key={p.userId} style={[styles.row, { opacity: 0.6 }]}>
                    <Avatar name={p.name} avatarUrl={p.avatarUrl} size={32} ring={false} />
                    <Text style={styles.name} numberOfLines={1}>
                      {p.name}
                    </Text>
                  </View>
                ))}
              </>
            )}
          </ScrollView>
        </AnimatedSheet>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    backgroundColor: "#1E293B",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingBottom: 26,
    paddingHorizontal: 16,
    maxHeight: "60%",
  },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.25)", alignSelf: "center", marginTop: 10, marginBottom: 14 },
  title: { color: "#FFFFFF", fontSize: 13, fontWeight: "700", marginBottom: 6, opacity: 0.7 },
  empty: { color: "rgba(255,255,255,0.6)", fontSize: 14, paddingVertical: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9 },
  name: { color: "#FFFFFF", fontSize: 14, flex: 1 },
  time: { color: "rgba(255,255,255,0.6)", fontSize: 12 },
});

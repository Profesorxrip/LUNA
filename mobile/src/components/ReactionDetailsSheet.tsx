import { AnimatedSheet, useSheetDragToClose } from "../utils/useSheetDragToClose";
import AnimatedEmoji from "./AnimatedEmoji";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import Avatar from "./Avatar";

interface Reactor {
  fromName: string;
  fromAvatarUrl?: string | null;
}

interface ReactorGroup {
  emoji: string;
  reactors: Reactor[];
}

interface Props {
  visible: boolean;
  groups: ReactorGroup[];
  onClose: () => void;
}

/** Bir mesajdaki tepki kutucuğuna BASILI TUTUNCA açılan panel - kullanıcı:
 * "basılı tutarsak bir kutucuk açılır aşağıdan orda kim ne tepki vermiş gibi
 * detayları görürüz" - MessageOptionsSheet.tsx ile AYNI bottom sheet deseni
 * (ekranın altına sabit panel). Üstteki kompakt rozet sırası en fazla 3
 * emoji gösterirken (bkz. RoomScreen.tsx topReactionGroups), bu panel
 * SINIRSIZ - mesajın aldığı TÜM emoji türlerini ve her birine kimlerin
 * tepki verdiğini listeler. Kullanici: "en solda kişinin profili ve ismi
 * sağında tepki olucak şekilde" - emoji'ye gore GRUPLAMA yerine HER
 * REACTOR kendi satirinda (bir kisi birden fazla emoji vermisse her biri
 * ayri satir).
 */
export default function ReactionDetailsSheet({ visible, groups, onClose }: Props) {
  const { t } = useTranslation();
  const rows = groups.flatMap((g) => g.reactors.map((r) => ({ emoji: g.emoji, ...r })));
  const drag = useSheetDragToClose(visible, onClose);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose}>
        <AnimatedSheet activeOpacity={1} style={[styles.sheet, drag.sheetStyle]} onPress={() => {}}>
          <View {...drag.handleProps}>
            <View style={styles.handle} />
          </View>
          <Text style={styles.title}>{t("room.reactionsTitle")}</Text>
          {rows.map((r, i) => (
            <View key={`${r.fromName}-${r.emoji}-${i}`} style={styles.row}>
              <Avatar name={r.fromName} avatarUrl={r.fromAvatarUrl} size={32} ring={false} />
              <Text style={styles.name} numberOfLines={1}>
                {r.fromName}
              </Text>
              <AnimatedEmoji emoji={r.emoji} size={24} />
            </View>
          ))}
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
  title: { color: "#FFFFFF", fontSize: 13, fontWeight: "700", marginBottom: 10, opacity: 0.7 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  name: { color: "#FFFFFF", fontSize: 14, flex: 1 },
  emoji: { fontSize: 20 },
});

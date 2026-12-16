import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { ChevronDown } from "lucide-react-native";

interface Props {
  visible: boolean;
  newCount: number;
  onPress: () => void;
  // Yazma kutusunun ustunde durmasi icin alttan bosluk.
  bottom?: number;
}

/** Sohbette yukari kaydirinca sag altta beliren "en alta in" dugmesi;
 * o sirada gelen yeni mesaj sayisini ustunde rozet olarak gosterir
 * (bkz. utils/jumpToBottom.ts). */
export default function ChatJumpButton({ visible, newCount, onPress, bottom = 12 }: Props) {
  if (!visible) return null;
  return (
    <TouchableOpacity style={[styles.button, { bottom }]} onPress={onPress} activeOpacity={0.8} hitSlop={8}>
      <ChevronDown size={24} color="#FFFFFF" />
      {newCount > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{newCount > 99 ? "99+" : newCount}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    position: "absolute",
    right: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#1E293B",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 2,
  },
  badge: {
    position: "absolute",
    top: -7,
    right: -3,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: "#38BDF8",
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: "#0B1220", fontSize: 11, fontWeight: "800" },
});

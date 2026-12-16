import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";

/** Sohbette mesajlarin arasina giren ortali kucuk kutu. Iki yerde ayni
 * gorunumle kullanilir: gun degisen yerdeki TARIH basligi ("Bugün", "Dün",
 * "12 Aralık") ve grup sohbetindeki BILGILENDIRME mesajlari ("Ali gruptan
 * ayrıldı"). Kisi mesaji, grup ve oda ayni kutuyu kullanir. */
function ChatInfoPill({ label }: { label: string }) {
  return (
    <View style={styles.wrap}>
      <View style={styles.pill}>
        <Text style={styles.text}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", marginTop: 8, marginBottom: 6, paddingHorizontal: 24 },
  pill: { backgroundColor: "#15202B", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 5, maxWidth: "100%" },
  text: { color: "rgba(255,255,255,0.72)", fontSize: 12, fontWeight: "600", textAlign: "center", lineHeight: 16 },
});

export default memo(ChatInfoPill);

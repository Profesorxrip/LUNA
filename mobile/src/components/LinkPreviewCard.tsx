import React, { memo, useState } from "react";
import { Image, Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useLinkPreview } from "../utils/linkPreview";
import { toInAppLink } from "../utils/profileLink";

interface Props {
  url: string;
  isMine: boolean;
  onLongPress?: () => void;
}

/** Mesajdaki ilk baglantinin onizleme karti: resim (varsa), site adi,
 * baslik ve kisa aciklama. Balonun icinde, yazinin USTUNDE durur; dokununca
 * baglantiyi acar. Onizleme alinamazsa hicbir sey gosterilmez (mesaj eskisi
 * gibi sadece tiklanabilir link olarak kalir). */
function LinkPreviewCard({ url, isMine, onLongPress }: Props) {
  const preview = useLinkPreview(url);
  const [imageFailed, setImageFailed] = useState(false);
  if (!preview) return null;
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      style={[styles.card, isMine ? styles.cardMine : styles.cardTheirs]}
      onPress={() => Linking.openURL(toInAppLink(url)).catch(() => {})}
      onLongPress={onLongPress}
      delayLongPress={300}
    >
      {!!preview.image && !imageFailed && (
        <Image source={{ uri: preview.image }} style={styles.image} resizeMode="cover" onError={() => setImageFailed(true)} />
      )}
      <View style={styles.body}>
        {!!preview.siteName && (
          <Text style={styles.site} numberOfLines={1}>
            {preview.siteName}
          </Text>
        )}
        <Text style={styles.title} numberOfLines={2}>
          {preview.title}
        </Text>
        {!!preview.description && (
          <Text style={styles.description} numberOfLines={2}>
            {preview.description}
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { width: 250, borderRadius: 10, overflow: "hidden", marginBottom: 6, marginTop: 2 },
  cardMine: { backgroundColor: "rgba(0,0,0,0.22)" },
  cardTheirs: { backgroundColor: "rgba(255,255,255,0.07)" },
  image: { width: "100%", height: 130, backgroundColor: "rgba(0,0,0,0.25)" },
  body: { paddingHorizontal: 10, paddingVertical: 8, borderLeftWidth: 3, borderLeftColor: "#7DD3FC" },
  site: { color: "#7DD3FC", fontSize: 12, fontWeight: "700", marginBottom: 2 },
  title: { color: "#FFFFFF", fontSize: 14, fontWeight: "700", lineHeight: 18 },
  description: { color: "rgba(255,255,255,0.7)", fontSize: 12, lineHeight: 16, marginTop: 3 },
});

export default memo(LinkPreviewCard);

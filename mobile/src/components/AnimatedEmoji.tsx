import React, { useMemo, useState } from "react";
import { s } from "../utils/screenScale";
import { Image, Text, View, StyleSheet } from "react-native";
import { getAnimatedEmojiUrls } from "../utils/animatedEmoji";

interface Props {
  emoji: string;
  size: number;
}

/** Duz Unicode emoji karakteri yerine Google'in ucretsiz/acik lisansli (OFL)
 * Noto Animasyonlu Emoji'sini (GERCEKTEN hareket eden GIF) gosterir - bkz.
 * ../utils/animatedEmoji.ts. Bu kaynak TUM emojileri KAPSAMADIGI icin
 * (ozellikle bayrak/ZWJ/ten tonu varyantlari) birden fazla URL adayi
 * SIRAYLA denenir, hicbiri yuklenemezse eski duz emoji karakterine
 * geri donulur - boylece "tamami bu olsun" isteği bozulmadan, desteklenmeyen
 * nadir emojiler de sessizce calisir durumda kalir. */
export default function AnimatedEmoji({ emoji, size: rawSize }: Props) {
  // Ekran olcegi (bkz. utils/screenScale.ts)
  const size = s(rawSize);
  const urls = useMemo(() => getAnimatedEmojiUrls(emoji), [emoji]);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);

  if (attempt >= urls.length) {
    return <Text style={[styles.fallbackText, { fontSize: size }]}>{emoji}</Text>;
  }

  // Hareketli resim inene kadar kutu BOS gorunmesin (kullanici: panel her
  // acildiginda emojiler bir sure gorunmuyordu): altta duz emoji karakteri
  // hemen cizilir, resim yuklenince onun yerini alir.
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {!loaded && (
        <Text allowFontScaling={false} style={[styles.fallbackText, { fontSize: size * 0.8, lineHeight: size }]}>
          {emoji}
        </Text>
      )}
      <Image
        source={{ uri: urls[attempt], cache: "force-cache" }}
        style={StyleSheet.absoluteFill}
        resizeMode="contain"
        onLoad={() => setLoaded(true)}
        onError={() => setAttempt((a) => a + 1)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fallbackText: { textAlign: "center" },
});

import React, { useEffect, useState } from "react";
import { s } from "../utils/screenScale";
import { Image, Text, View, StyleSheet } from "react-native";
import { cachedEmojiUri, resolveEmojiUri } from "../utils/animatedEmoji";

interface Props {
  emoji: string;
  size: number;
}

/** Duz Unicode emoji karakteri yerine Google'in ucretsiz/acik lisansli (OFL)
 * Noto Animasyonlu Emoji'sini (GERCEKTEN hareket eden GIF) gosterir - bkz.
 * ../utils/animatedEmoji.ts. Resim ILK seferde telefona indirilip saklanir,
 * sonra hep telefondan gosterilir (on bellek). Hareketlisi olmayan nadir
 * emojilerde (bayrak/ZWJ/ten tonu) duz emoji karakteri gorunur. Resim
 * hazir olana kadar da kutu BOS kalmaz: duz emoji gorunur. */
export default function AnimatedEmoji({ emoji, size: rawSize }: Props) {
  // Ekran olcegi (bkz. utils/screenScale.ts)
  const size = s(rawSize);
  const [uri, setUri] = useState<string | null | undefined>(() => cachedEmojiUri(emoji));
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const known = cachedEmojiUri(emoji);
    setUri(known);
    setLoaded(false);
    setFailed(false);
    if (known === undefined) {
      resolveEmojiUri(emoji).then((u) => {
        if (alive) setUri(u);
      });
    }
    return () => {
      alive = false;
    };
  }, [emoji]);

  const showImage = !!uri && !failed;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {!(showImage && loaded) && (
        <Text allowFontScaling={false} style={[styles.fallbackText, { fontSize: size * 0.8, lineHeight: size }]}>
          {emoji}
        </Text>
      )}
      {showImage && (
        <Image
          source={{ uri: uri! }}
          style={StyleSheet.absoluteFill}
          resizeMode="contain"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fallbackText: { textAlign: "center" },
});

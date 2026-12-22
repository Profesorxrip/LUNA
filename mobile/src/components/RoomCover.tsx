import React, { useEffect, useState } from "react";
import { Image, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import LunaLogo from "./LunaLogo";

// Lacivert kapak uzerinde koyu mavi LUNA logosu
const LOGO_COLOR = "#2D5FB8";

interface Props {
  coverUrl: string | null;
  style?: StyleProp<ViewStyle>;
  /** Ortadaki LUNA logosunun genisligi */
  logoWidth?: number;
}

/** Oda kapagi - kapak yoksa, yuklenemezse (internet yok, link bozuk,
 * erisim engeli) ya da YouTube'un gri "video yok" yedek resmi gelirse,
 * bos bir kutu yerine mavi tonlarinda, ortasinda LUNA logosu olan bir
 * kapak gosterilir. Yedek kapak HER ZAMAN altta durur, gercek kapak
 * basariyla yuklenince onu ortuyor - boylece yuklenirken de bos/siyah
 * bir an olmuyor. */
export default function RoomCover({ coverUrl, style, logoWidth = 110 }: Props) {
  // Kapak ONCE boyutu olculerek dogrulaniyor, ancak basariliysa
  // gosteriliyor: YouTube olmayan/silinmis/gizli bir video icin hata
  // kodu (404) ile birlikte 120x90'lik gri bir "..." resmi donduruyor ve
  // web'de bu resim yine de "yuklendi" sayiliyor - gercek kapaklar
  // (hqdefault) 480x360. Internet yoksa/erisim engelliyse getSize hata
  // verir, yedek LUNA kapagi kalir.
  const [verifiedUrl, setVerifiedUrl] = useState<string | null>(null);
  useEffect(() => {
    setVerifiedUrl(null);
    if (!coverUrl) return;
    let cancelled = false;
    // YouTube kapaklari: once net ve gercek 16:9 olan "hq720" denenir
    // (her videoda yok), olmazsa her videoda bulunan 16:9 "mqdefault".
    // Ikisi de siyah seritsizdir.
    const yt = coverUrl.match(/^https?:\/\/(?:img\.youtube\.com|i\.ytimg\.com)\/vi\/([a-zA-Z0-9_-]{11})\//);
    const candidates = yt
      ? [`https://img.youtube.com/vi/${yt[1]}/hq720.jpg`, `https://img.youtube.com/vi/${yt[1]}/mqdefault.jpg`]
      : [coverUrl];
    const tryAt = (i: number) => {
      if (cancelled || i >= candidates.length) return;
      const url = candidates[i];
      Image.getSize(
        url,
        (w, h) => {
          if (cancelled) return;
          // Olmayan video/boyut icin YouTube 120x90'lik gri bir resim dondurur.
          const isYoutubePlaceholder = /img\.youtube\.com|i\.ytimg\.com/.test(url) && w <= 120 && h <= 90;
          if (!isYoutubePlaceholder && w > 0 && h > 0) setVerifiedUrl(url);
          else tryAt(i + 1);
        },
        () => tryAt(i + 1)
      );
    };
    tryAt(0);
    return () => {
      cancelled = true;
    };
  }, [coverUrl]);
  const showImage = Boolean(coverUrl) && !!verifiedUrl;
  return (
    <View style={[styles.wrap, style]}>
      <LinearGradient
        colors={["#060E22", "#0B1A3D", "#13285A"]}
        start={{ x: 0, y: 1 }}
        end={{ x: 1, y: 0 }}
        style={StyleSheet.absoluteFill}
      />
      {/* Ortadan yayilan hafif acik mavi parlama */}
      <LinearGradient
        colors={["rgba(60,110,200,0.22)", "rgba(60,110,200,0)"]}
        start={{ x: 0.5, y: 0.5 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.logoCenter} pointerEvents="none">
        <LunaLogo width={logoWidth} color={LOGO_COLOR} noStars />
      </View>
      {showImage && (
        <Image
          source={{ uri: verifiedUrl! }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          onError={() => setVerifiedUrl(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: "hidden", backgroundColor: "#12202f" },
  logoCenter: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
});

import React from "react";
import { Image, ImageSourcePropType, StyleProp, ImageStyle, ViewStyle } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { isGifVideoUrl } from "../utils/customGifs";

interface Props {
  source: ImageSourcePropType;
  style?: StyleProp<ImageStyle>;
}

/** GIF gorseli: gercek .gif dosyasi ise resim olarak, videodan olusturulmus
 * GIF ise SESSIZ ve SUREKLI DONEN kisa bir klip olarak gosterir (dugme,
 * ilerleme cubugu yok - kullaniciya normal GIF gibi gorunur). */
export default function GifMedia({ source, style }: Props) {
  const uri = typeof source === "object" && source && !Array.isArray(source) ? (source as { uri?: string }).uri : undefined;
  if (uri && isGifVideoUrl(uri)) return <GifVideo uri={uri} style={style as StyleProp<ViewStyle>} />;
  return <Image source={source} style={style} resizeMode="cover" />;
}

function GifVideo({ uri, style }: { uri: string; style?: StyleProp<ViewStyle> }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  return <VideoView player={player} style={style} contentFit="cover" nativeControls={false} pointerEvents="none" />;
}

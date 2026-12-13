import React from "react";
import { View, StyleSheet, StyleProp, ViewStyle } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { Play } from "lucide-react-native";

interface Props {
  uri: string;
  style?: StyleProp<ViewStyle>;
  badgeSize?: number;
}

/** Gonderideki (ve gonderi olustururken onizlemedeki) video kutusu -
 * mesajlardaki VideoMessageBubble ile AYNI gorunum: videonun ilk karesinde
 * durdurulmus sessiz oynatici + ortada beyaz play dugmesi. Dokunma isini
 * disaridaki TouchableOpacity yapar. */
export default function PostVideoThumb({ uri, style, badgeSize = 52 }: Props) {
  const player = useVideoPlayer(uri, (p) => {
    p.muted = true;
    p.pause();
  });
  return (
    <View style={[styles.wrap, style]} pointerEvents="none">
      <VideoView style={styles.video} player={player} nativeControls={false} contentFit="cover" />
      <View style={[styles.badge, { width: badgeSize, height: badgeSize, borderRadius: badgeSize / 2 }]}>
        <Play size={badgeSize * 0.46} color="#0F172A" fill="#0F172A" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  video: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  wrap: { backgroundColor: "#000000", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  badge: { position: "absolute", zIndex: 1, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
});

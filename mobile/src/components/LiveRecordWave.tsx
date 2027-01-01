import { useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, View } from "react-native";
import { s } from "../utils/screenScale";

/** Ses KAYDI sirasindaki canli dalga (kisi, grup ve oda ekraninda ayni).
 *
 * Kullanici: "kutular gelirken cok acayip geliyor ... hic akici gelmiyor"
 * ve "oval olmayacak, daha karemsi". Kutular gonderilmis sesli mesajdaki
 * (VoiceMessageBubble) kutularla AYNI: kose yuvarlatmasi yok, ayni aralik.
 * Yeni ornek geldiginde butun sira bir kutu boyu SOLA dogru kesintisiz
 * kayar ve yeni kutu sagdan buyuyerek girer (eskiden 200 ms'de bir
 * ziplayarak yer degistiriyordu).
 *
 * samples: 0..1 arasi ses seviyeleri (en yenisi sonda).
 * seq: simdiye kadar eklenen ornek sayisi (her yeni ornekte 1 artar). */
export const RECORD_WAVE_KEEP = 90;
const STEP_MS = 200;

export default function LiveRecordWave({ samples, seq, color }: { samples: number[]; seq: number; color: string }) {
  const [width, setWidth] = useState(0);
  const barW = s(4);
  const gap = s(2.5);
  const step = barW + gap;
  const count = width > 0 ? Math.ceil(width / step) + 1 : 0;
  const slide = useRef(new Animated.Value(0)).current;
  const grow = useRef(new Animated.Value(1)).current;
  const lastSeq = useRef(seq);
  useLayoutEffect(() => {
    if (seq === lastSeq.current) return;
    const added = seq > lastSeq.current;
    lastSeq.current = seq;
    if (!added) return; // yeni kayit basladi (sifirlandi): kaydirma yok
    slide.setValue(step);
    grow.setValue(0.2);
    Animated.parallel([
      Animated.timing(slide, { toValue: 0, duration: STEP_MS, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(grow, { toValue: 1, duration: STEP_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seq]);
  const bars = Array.from({ length: count }, (_, i) => {
    const idx = samples.length - count + i;
    return { key: seq - count + i, level: idx >= 0 ? samples[idx] : 0, newest: i === count - 1 && samples.length > 0 };
  });
  return (
    <View style={{ flex: 1, height: s(18), overflow: "hidden" }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Animated.View style={{ position: "absolute", right: 0, top: 0, bottom: 0, flexDirection: "row", alignItems: "center", gap, transform: [{ translateX: slide }] }}>
        {bars.map((b) => (
          <Animated.View key={b.key} style={[{ width: barW, height: s(4 + b.level * 14), backgroundColor: color }, b.newest ? { transform: [{ scaleY: grow }] } : null]} />
        ))}
      </Animated.View>
    </View>
  );
}

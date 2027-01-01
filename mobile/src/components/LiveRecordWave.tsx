import { useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, View } from "react-native";
import { s } from "../utils/screenScale";

/** Ses KAYDI sirasindaki canli dalga (kisi, grup ve oda ekraninda ayni).
 *
 * Kullanici: "kutular gelirken cok acayip geliyor ... hic akici gelmiyor"
 * ve "oval olmayacak, daha karemsi". Kutular gonderilmis sesli mesajdaki
 * (VoiceMessageBubble) kutularla AYNI: kose yuvarlatmasi yok, ayni aralik.
 * Butun sira SOLA dogru hic durmadan kayar; yeni kutu sag kenarin altindan
 * kayarak girer (eskiden 200 ms'de bir ziplayarak yer degistiriyordu).
 *
 * samples: 0..1 arasi ses seviyeleri (en yenisi sonda).
 * seq: simdiye kadar eklenen ornek sayisi (her yeni ornekte 1 artar). */
export const RECORD_WAVE_KEEP = 90;
// Kayma suresi, orneklerin gelis araligindan (200 ms) biraz UZUN: boylece bir
// kayma bitmeden sonraki ornek gelir ve hareket hic durmaz. (Once her
// ornekte "bir kutu kay, dur" yapiliyordu; ornek azicik gec gelince sira
// duraksiyor, kullanici bunu "kare kare, atliyormus gibi" gordu.)
const SLIDE_MS = 280;

export default function LiveRecordWave({ samples, seq, color }: { samples: number[]; seq: number; color: string }) {
  const [width, setWidth] = useState(0);
  const barW = s(4);
  const gap = s(2.5);
  const step = barW + gap;
  // +8: serit hedefin biraz gerisinden geldigi icin sol kenar bos kalmasin.
  const count = width > 0 ? Math.ceil(width / step) + 8 : 0;
  // Sira, simdiye kadar gelen ornek sayisi kadar sola kaymis tek bir serittir;
  // her kutu kendi sabit yerinde durur, yalnizca serit kayar. Yeni kutu sag
  // kenarin DISINDA dogar ve kenarin altindan kayarak icerı girer.
  const scroll = useRef(new Animated.Value(seq * step)).current;
  const lastSeq = useRef(seq);
  useLayoutEffect(() => {
    if (seq === lastSeq.current) return;
    const added = seq > lastSeq.current;
    lastSeq.current = seq;
    if (!added) {
      // Yeni kayit basladi (sifirlandi): kaydirma yok.
      scroll.stopAnimation();
      scroll.setValue(seq * step);
      return;
    }
    // Bulundugu yerden devam eder (basa sarilmaz) - kesintisiz akis.
    Animated.timing(scroll, { toValue: seq * step, duration: SLIDE_MS, easing: Easing.linear, useNativeDriver: true }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seq, step]);
  const bars = Array.from({ length: count }, (_, i) => {
    const abs = seq - count + i; // kutunun seritteki sirasi (0 = ilk ornek)
    const idx = samples.length - count + i;
    return { abs, level: idx >= 0 ? samples[idx] : 0 };
  });
  return (
    <View style={{ flex: 1, height: s(18), overflow: "hidden" }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Animated.View style={{ position: "absolute", left: 0, top: 0, bottom: 0, transform: [{ translateX: Animated.subtract(width + gap, scroll) }] }}>
        {bars.map((b) => {
          const h = s(4 + b.level * 14);
          return <View key={b.abs} style={{ position: "absolute", left: b.abs * step, top: (s(18) - h) / 2, width: barW, height: h, backgroundColor: color }} />;
        })}
      </Animated.View>
    </View>
  );
}

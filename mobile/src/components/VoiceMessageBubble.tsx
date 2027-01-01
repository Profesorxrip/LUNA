import { a11y } from "../utils/a11y";
import { s as scalePx } from "../utils/screenScale";
import UploadIndicator from "./UploadIndicator";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Image, Animated, Easing } from "react-native";
import { Play, Pause } from "../scaled/lucide";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { formatDuration } from "../utils/format";

interface Props {
  uri: string;
  durationMs?: number | null;
  // Sure etiketi artik bu bilesenin KENDI icinde cizilmiyor - DMScreen'deki
  // alt bilgi satirina (gonderim saatiyle AYNI hizaya) tasinabilsin diye
  // deger her degistiginde bu callback ile yukari bildiriliyor.
  onTimeLabel?: (label: string) => void;
  // SADECE tek-gorunumluk (view-once) mesajlarda verilir - kullanici istegi:
  // "bir kere basinca degistirememeliyiz, bittiginde bitmis haline donusur"
  // - yani ilk basista DEGIL, dinleme TAMAMEN BITINCE (didJustFinish) bir
  // kere cagrilir. Erken cagirsaydik, sunucu "consumed" olayini hemen geri
  // yollar, item.mediaUrl undefined olur ve bu bilesen OYNARKEN sokulup
  // atilirdi (ses birden kesilirdi).
  onPlay?: () => void;
  // Kullanici istegi: tek-gorunumluk sesli mesaj HENUZ hic oynatilmadiysa
  // play ucgeni yerine gonderim ekranindaki (SendMediaSheet/SendVideoSheet)
  // "1" rozetinin DOLU versiyonu (VoiceOnceFilledIcon) gosterilsin.
  viewOnceUnplayed?: boolean;
  /** Mesaj hala GONDERILIYORSA yerel kimligi: dugme yerine yukleme halkasi cikar. */
  uploadId?: string | null;
}

const BAR_COUNT = 24;

// Dinleme hizi: 1x -> 1,5x -> 2x. Secilen hiz sonraki sesli mesajlarda da
// gecerli kalsin diye bilesenin disinda tutulur (uygulama kapanana kadar).
const RATES = [1, 1.5, 2];
let preferredRate = 1;

// uri'ye gore SABIT (her render'da ayni, mesajdan mesaja farkli) sozde-rastgele
// cubuk yukseklikleri - gercek bir ses analizi yapmiyoruz, sadece gercekci
// goruneb bir waveform deseni uretiyoruz.
function waveformHeights(seed: string): number[] {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const heights: number[] = [];
  for (let i = 0; i < BAR_COUNT; i++) {
    h = (h * 1103515245 + 12345) >>> 0;
    heights.push(4 + ((h >>> 8) % 1000) / 1000 * 14);
  }
  return heights;
}

/** Sohbette gelen/giden sesli mesaj balonu - beyaz dolgulu play/pause dugmesi +
 * mesaja ozel sabit waveform cubuklari (calinan kisim beyaz, kalani soluk).
 * Sure etiketi artik DMScreen'in alt bilgi satirinda (gonderim saatiyle ayni
 * hizada) gosteriliyor - bkz. onTimeLabel. expo-audio'nun kendi oynatma
 * durumunu (useAudioPlayerStatus) izler, kendi "playing" state'ini TUTMAZ. */
export default function VoiceMessageBubble({ uri, durationMs, onTimeLabel, onPlay, viewOnceUnplayed, uploadId }: Props) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  const duration = status.duration || (durationMs ? durationMs / 1000 : 0);
  const progress = duration > 0 ? Math.min(1, status.currentTime / duration) : 0;
  const heights = useMemo(() => waveformHeights(uri), [uri]);
  const [rate, setRate] = useState(preferredRate);
  function applyRate(next: number) {
    preferredRate = next;
    setRate(next);
    try {
      player.setPlaybackRate(next);
    } catch {}
  }
  // Dolus AKICI: beyazlik cubuklarin icinden kesintisiz akar (cubuk yarim da
  // dolabilir). Soluk cubuklarin ustunde, AYNI yerde duran beyaz cubuklar
  // soldan saga genisleyen bir pencereden gorunur. Oynatici konumu seyrek
  // bildirdigi icin her bildirimde pencere "kalan surede sona kadar" duz
  // hizla ilerletilir; duraklatinca oldugu yerde kalir.
  const [waveWidth, setWaveWidth] = useState(0);
  const fillAnim = useRef(new Animated.Value(0)).current;
  // Kullanici: "oynatirken o kutu akiciligini hissetmiyoruz". Eskiden her
  // konum bildiriminde dolus durdurulup yeniden baslatiliyordu (gozle gorulur
  // takilma). Artik calarken TEK kesintisiz animasyon surer; yalnizca
  // oynat/duraklat, hiz degisimi ya da gercek konumdan belirgin sapma
  // (ileri/geri sarma, takilma) olunca yeniden hizalanir. Animasyon yerel
  // surucude kosar, uygulama mesgulken de takilmaz.
  const runRef = useRef<{ startedAt: number; from: number; playing: boolean; rate: number; duration: number } | null>(null);
  useEffect(() => {
    const run = runRef.current;
    const playing = status.playing && duration > 0 && progress < 1;
    if (playing && run && run.playing && run.rate === rate && run.duration === duration) {
      const expected = run.from + (((Date.now() - run.startedAt) / 1000) * rate) / duration;
      if (Math.abs(expected - progress) * duration < 0.35) return;
    }
    fillAnim.stopAnimation();
    fillAnim.setValue(progress);
    runRef.current = { startedAt: Date.now(), from: progress, playing, rate, duration };
    if (playing) {
      Animated.timing(fillAnim, {
        toValue: 1,
        duration: Math.max(0, ((duration - status.currentTime) * 1000) / rate),
        easing: Easing.linear,
        useNativeDriver: true,
      }).start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.playing, status.currentTime, duration, rate]);
  const timeLabel = formatDuration(status.playing || status.currentTime > 0 ? status.currentTime : duration);

  useEffect(() => {
    onTimeLabel?.(timeLabel);
  }, [timeLabel, onTimeLabel]);

  useEffect(() => {
    if (viewOnceUnplayed && status.didJustFinish) {
      onPlay?.();
    }
  }, [viewOnceUnplayed, status.didJustFinish, onPlay]);

  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("playPause")}
      style={styles.row}
      activeOpacity={0.8}
      onPress={() => {
        if (viewOnceUnplayed) {
          // Tek-gorunumlukte duraklatma/sarma YOK - sadece ilk basista
          // baslatir, sonrasinda dokunulsa da hicbir sey yapmaz, sonuna
          // kadar kendi kendine calar.
          if (!status.playing && status.currentTime === 0) player.play();
          return;
        }
        if (status.playing) {
          player.pause();
        } else {
          if (status.currentTime >= duration && duration > 0) player.seekTo(0);
          // Baska bir mesajda secilen hiz burada da uygulanir.
          if (preferredRate !== rate) setRate(preferredRate);
          try {
            player.setPlaybackRate(preferredRate);
          } catch {}
          player.play();
        }
      }}
    >
      {uploadId ? (
        <View style={styles.uploadSlot}>
          <UploadIndicator id={uploadId} size={30} color="#FFFFFF" />
        </View>
      ) : !status.playing && viewOnceUnplayed && status.currentTime === 0 ? (
        // Rozetin (voice-once-filled.png) "1" rakami GERCEKTE opak daire
        // icinde SEFFAF bir delik - tintColor tek renk uygulandigi icin
        // "ici siyah, disi beyaz" ayni resimle yapilamiyor. Bunun yerine
        // SIYAH arkaplanli bir daire + ustune resmi (BEYAZA boyanmis) koyuyoruz
        // - sonuc: beyaz daire + "1" deliginden gorunen SIYAH arkaplan.
        // "voice-once-filled-badge.png" ORIJINAL gorselin (voice-once-filled.png,
        // paylasim ekranlarinda baska boyutlarda kullanildigi icin DOKUNULMADI)
        // daire-ici-tam-ortalanmis bir kopyasi - orijinalde daire canvas'in tam
        // merkezinde degildi, bu da 30px dugmeye sigdirinca bir kenarda ince
        // siyah bir hilal birakiyordu (kullanici sikayeti).
        <View style={styles.playBtnVoiceOnce}>
          <Image
            source={require("../../assets/icons/voice-once-filled-badge.png")}
            style={{ width: scalePx(36), height: scalePx(36), tintColor: "#FFFFFF" }}
            resizeMode="contain"
          />
        </View>
      ) : (
        <View style={styles.playBtn}>
          {status.playing ? <Pause size={13} color="#0F172A" fill="#0F172A" /> : <Play size={13} color="#0F172A" fill="#0F172A" />}
        </View>
      )}
      <View style={styles.wave} onLayout={(e) => setWaveWidth(e.nativeEvent.layout.width)}>
        {heights.map((barHeight, i) => (
          <View key={i} style={[styles.bar, { height: barHeight }]} />
        ))}
        {waveWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[styles.waveFillClip, { width: waveWidth, transform: [{ translateX: fillAnim.interpolate({ inputRange: [0, 1], outputRange: [-waveWidth, 0] }) }] }]}
          >
            <Animated.View style={[styles.waveFillRow, { width: waveWidth, transform: [{ translateX: fillAnim.interpolate({ inputRange: [0, 1], outputRange: [waveWidth, 0] }) }] }]}>
              {heights.map((barHeight, i) => (
                <View key={i} style={[styles.bar, styles.barActive, { height: barHeight }]} />
              ))}
            </Animated.View>
          </Animated.View>
        )}
      </View>
      {/* Hiz dugmesi yalnizca oynarken gorunur; tek gonderimlik seste yok. */}
      {status.playing && !viewOnceUnplayed && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${rate}x`}
          style={styles.rateChip}
          hitSlop={8}
          onPress={() => applyRate(RATES[(RATES.indexOf(rate) + 1) % RATES.length])}
        >
          <Text style={styles.rateText}>{String(rate).replace(".", ",")}x</Text>
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8, minWidth: 205 },
  uploadSlot: { width: 30, height: 30, alignItems: "center", justifyContent: "center" },
  playBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  playBtnVoiceOnce: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#0F172A",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  wave: { flex: 1, flexDirection: "row", alignItems: "center", gap: 2.5, height: 18, overflow: "hidden" },
  // Kose yuvarlatmasi YOK (kullanici: "oval olmayacak, daha karemsi") -
  // kayit sirasindaki dalgayla (LiveRecordWave) ayni kutu.
  bar: { flex: 1, backgroundColor: "rgba(255,255,255,0.3)" },
  rateChip: { minWidth: 34, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: "rgba(255,255,255,0.22)", alignItems: "center", justifyContent: "center" },
  rateText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  barActive: { backgroundColor: "#FFFFFF" },
  waveFillClip: { position: "absolute", left: 0, top: 0, bottom: 0, overflow: "hidden" },
  waveFillRow: { flexDirection: "row", alignItems: "center", gap: 2.5, height: 18 },
});

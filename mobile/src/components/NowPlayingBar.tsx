import { a11y } from "../utils/a11y";
import { useRef, useState } from "react";
import { PanResponder, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Icon from "./Icon";
import Avatar from "./Avatar";
import { badgeInfoForSource } from "../utils/media";
import type { MediaSource } from "../services/socket";
import { theme } from "../theme";

interface Props {
  source: MediaSource | null;
  positionSeconds: number;
  durationSeconds: number | null;
  canSeek: boolean;
  onSeek: (seconds: number) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  // Su an oynatilan icin kalici, tek bir "kim sectiyi" bilgimiz yok (bkz.
  // backlog) - odanin liderinin avatari/ismi kullanilir, Rave'deki gibi
  // kompakt barin solunda gorunur.
  hostName: string;
  hostAvatarUrl?: string | null;
  // Sade gorunum: cerceve, profil fotografi, video/kanal/platform adi yok -
  // yalnizca sure cubugu ve tam ekran dugmesi (YouTube'da videonun altinda).
  bare?: boolean;
  // Sadece bare'de: videonun yuklenmis kismi (0..1).
  loadedFraction?: number;
}

function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Videonun hemen altinda, Rave'deki kompakt "su an oynatiliyor" bariyla
 * AYNI dizilim: lideri avatari EN SOLDA, bar boyunca dikey ortalanmis -
 * saginda ustte video basligi + "Kanal (Platform)" + tam ekran butonu,
 * altinda ilerletme cubugu (avatarin ALTINDAN degil, SAGINDAN baslar).
 * Yuvarlak koseli, hafif seffaf, kenarlardan bosluklu bir kutucuk.
 * VideoSeekBar.tsx'in yerine gecer. */
export default function NowPlayingBar({
  source,
  positionSeconds,
  durationSeconds,
  canSeek,
  onSeek,
  isFullscreen,
  onToggleFullscreen,
  hostName,
  hostAvatarUrl,
  bare,
  loadedFraction,
}: Props) {
  const [dragFraction, setDragFraction] = useState<number | null>(null);
  const barWidthRef = useRef(0);

  const duration = durationSeconds && durationSeconds > 0 ? durationSeconds : 0;
  const liveFraction = duration > 0 ? Math.min(1, Math.max(0, positionSeconds / duration)) : 0;
  const fraction = dragFraction ?? liveFraction;

  // PanResponder.create() SADECE ilk render'da calisiyor (useRef ile sabit
  // tutuluyor) - icindeki fonksiyonlar o anki canSeek/duration/onSeek'i
  // KALICI olarak "kapatirdi" (closure). Video suresi ilk render'da henuz
  // bilinmedigi (duration=0) icin "onStartShouldSetPanResponder" sonsuza
  // kadar "hayir" cevabinda TAKILI kalirdi - sure sonradan gercek degerine
  // (ornegin 59:54) ulassa bile cubuk hic dokunmaya tepki vermezdi
  // (RoomScreen.tsx'teki videoHiddenRef/videoNaturalHeightRef ile AYNI
  // "ref'ten oku" cozumu burada da gerekiyordu).
  const latestRef = useRef({ canSeek, duration, onSeek });
  latestRef.current = { canSeek, duration, onSeek };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => latestRef.current.canSeek && latestRef.current.duration > 0,
      onMoveShouldSetPanResponder: () => latestRef.current.canSeek && latestRef.current.duration > 0,
      onPanResponderGrant: (evt) => {
        if (barWidthRef.current > 0) setDragFraction(Math.min(1, Math.max(0, evt.nativeEvent.locationX / barWidthRef.current)));
      },
      onPanResponderMove: (evt) => {
        if (barWidthRef.current > 0) setDragFraction(Math.min(1, Math.max(0, evt.nativeEvent.locationX / barWidthRef.current)));
      },
      onPanResponderRelease: () => {
        setDragFraction((frac) => {
          if (frac !== null) latestRef.current.onSeek(frac * latestRef.current.duration);
          return null;
        });
      },
    })
  ).current;

  const displaySeconds = dragFraction !== null ? dragFraction * duration : positionSeconds;
  const badge = badgeInfoForSource(source);
  // Rave'deki gibi TEK satir: "Kanal (Platform)" - kanal adi yoksa (YouTube
  // disindaki kaynaklar) sadece "(Platform)" kalir.
  const subtitle = source?.channelName && badge?.label
    ? `${source.channelName} (${badge.label})`
    : source?.channelName || (badge?.label ? `(${badge.label})` : "");

  return (
    <View style={[styles.wrap, bare && styles.wrapBare]}>
      {!bare && <Avatar name={hostName} avatarUrl={hostAvatarUrl} size={38} />}
      <View style={[styles.rightCol, bare && styles.rightColBare]}>
        <View style={[styles.infoCol, bare && styles.hidden]}>
          <Text style={styles.title} numberOfLines={1}>
            {source?.label || "—"}
          </Text>
          {!!subtitle && (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          )}
        </View>

        <View style={styles.seekRow}>
          <Text style={styles.time}>{formatTime(displaySeconds)}</Text>
          <View
            style={[styles.track, bare && styles.trackBare]}
            onLayout={(e) => {
              barWidthRef.current = e.nativeEvent.layout.width;
            }}
            {...(canSeek ? panResponder.panHandlers : {})}
          >
            <View style={[styles.trackBg, bare && styles.trackBgBare, bare && dragFraction !== null && styles.trackBareDrag]} />
            {bare && (
              <View
                style={[
                  styles.trackFill,
                  styles.trackLoadedBare,
                  dragFraction !== null && styles.trackBareDrag,
                  { width: `${Math.min(1, Math.max(fraction, loadedFraction ?? 0)) * 100}%` },
                ]}
              />
            )}
            <View
              style={[
                styles.trackFill,
                bare && styles.trackFillBare,
                bare && dragFraction !== null && styles.trackBareDrag,
                { width: `${fraction * 100}%` },
              ]}
            />
            {canSeek && !bare && <View style={[styles.thumb, { left: `${fraction * 100}%` }]} />}
          </View>
          <Text style={styles.time}>{duration > 0 ? formatTime(duration) : "--:--"}</Text>
        </View>
      </View>
      {/* wrap'in dogrudan cocugu - alignItems:"center" sayesinde rightCol'un
          (baslik+ilerletme cubugu) TAM ortasina, Rave'deki gibi bar
          boyunca dikey ortalanmis olarak oturur. */}
      {!bare && (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("fullscreen")} onPress={onToggleFullscreen} hitSlop={8} style={styles.fullscreenTouch}>
          <Icon name={isFullscreen ? "collapse" : "expand"} size={16} color={theme.text} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // FriendsScreen.tsx'teki alt sekme cubuguyla (tabBar) BIREBIR AYNI
  // "hap" cercevesi (borderRadius:30, ayni arkaplan rengi/opakligi) -
  // sadece bu barin icerigine gore sagasola uzatilmis hali.
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 10,
    marginVertical: 8,
    borderRadius: 30,
    backgroundColor: "rgba(20,18,16,0.95)",
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  rightCol: { flex: 1, gap: 3, marginLeft: 10 },
  wrapBare: { backgroundColor: "transparent", borderRadius: 0, marginVertical: 2, paddingVertical: 0 },
  rightColBare: { marginLeft: 0, gap: 0 },
  hidden: { display: "none" },
  infoCol: {},
  title: { color: theme.text, fontSize: 12, fontWeight: "700" },
  subtitle: { color: theme.textMuted, fontSize: 10, fontWeight: "600", marginTop: 1 },
  fullscreenTouch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    marginLeft: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  seekRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  time: { color: theme.textMuted, fontSize: 10, fontWeight: "600", minWidth: 32 },
  track: { flex: 1, height: 16, justifyContent: "center" },
  trackBare: { height: 28 },
  trackBg: { height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.2)" },
  trackFill: { position: "absolute", height: 3, borderRadius: 2, backgroundColor: theme.accent },
  // Sade gorunum (bkz. bare): kalin, yuvarlak, beyaz cubuk; nokta yok,
  // suruklerken kalinlasir.
  trackBgBare: { height: 6, borderRadius: 6, backgroundColor: "#2C3850" },
  trackLoadedBare: { height: 6, borderRadius: 6, backgroundColor: "#8497B5" },
  trackFillBare: { height: 6, borderRadius: 6, backgroundColor: "#FFFFFF" },
  trackBareDrag: { height: 12 },
  thumb: {
    position: "absolute",
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: theme.accent,
    marginLeft: -5,
  },
});

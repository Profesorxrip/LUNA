import React, { useEffect, useRef, useState } from "react";
import { s as scalePx } from "../utils/screenScale";
import { coverUrlForSource } from "../utils/media";
import { Animated, Easing, Image, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import Icon from "./Icon";
import Avatar from "./Avatar";
import type { MediaSource, Participant, Poll } from "../services/socket";
import { theme } from "../theme";

// Oylama, video kutusunun ICINDE bir izgara olarak gosterilir: kutu, onerilen
// videolarin kapaklarina bolunur (ayni anda 4 video, 2x2; fazlasi icin
// yana serbest kaydirilir - en fazla 14 oneri, bkz. server MAX_POLL_PROPOSALS). Dokunan oy verir (baska birine dokununca oyu oraya tasinir).
// Onde olmayanlar soluk gorunur. Sol ustte videonun suresi (biliniyorsa),
// sag ustte o videoyu secenlerin profil resimleri. Geri sayim burada DEGIL, ust cubukta logonun yerinde (bkz.
// PollCountdown).

// Izgaradaki bir kutu: uye onerisi (proposalId dolu, oy alabilir) ya da
// platform onerisi (proposalId yok - secilince oneriye donusur).
interface Tile {
  id: string;
  source: MediaSource;
  proposalId: string | null;
}

function coverOf(p: Tile): string | null {
  return coverUrlForSource(p.source);
}

interface Props {
  poll: Poll | null;
  participants: Participant[];
  // Platform onerileri (oynayan videonun ilgili videolari) - uye onerilerinin
  // ARDINDAN, bos kalan kutulari doldurur.
  suggestions: MediaSource[];
  // Su an oynayan videonun adresi - oneriler arasinda tekrar gosterilmez.
  currentUrl: string | null;
  // false: kutulara dokunulamaz ("Lider" modunda lider disindakiler).
  canChoose: boolean;
  onVote: (proposalId: string) => void;
  // Platform onerisi secildi (oneri/oy olarak gonderilir ya da dogrudan oynar).
  onPick: (source: MediaSource) => void;
  // true: su an oynayan video SOL USTTEKI kutuda oynamaya devam ediyor (bkz.
  // RoomScreen.tsx - oynatici o kutunun boyutuna kuculur ve izgaranin
  // USTUNDE durur). Bu durumda ilk kutu BOS birakilir ve en fazla 13
  // oneri gosterilir (1 canli + 13 = 14 kutu, dengeli dursun).
  liveSlot: boolean;
  // Yatay kaydirma miktari - oynatici da ayni miktarda sola kaysin diye.
  scrollX: Animated.Value;
}

export const POLL_GRID_GAP = 3;
const MAX_WITH_LIVE = 13;
const MAX_TILES = 14;

const GAP = POLL_GRID_GAP;

const MAX_FACES = 4;

function formatDuration(total: number): string {
  const s = Math.floor(total % 60);
  const m = Math.floor((total / 60) % 60);
  const h = Math.floor(total / 3600);
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export default function PollVideoOverlay({ poll, participants, suggestions, currentUrl, canChoose, onVote, onPick, liveSlot, scrollX }: Props) {
  const { t } = useTranslation();
  const tiles: Tile[] = (poll?.proposals ?? []).map((x) => ({ id: x.id, source: x.source, proposalId: x.id }));
  const seen = new Set(tiles.map((x) => `${x.source.type}:${x.source.url}`));
  for (const source of suggestions) {
    const key = `${source.type}:${source.url}`;
    if (seen.has(key) || source.url === currentUrl) continue;
    seen.add(key);
    tiles.push({ id: `s:${key}`, source, proposalId: null });
  }
  const proposals = tiles.slice(0, liveSlot ? MAX_WITH_LIVE : MAX_TILES);
  const votes = poll?.votes ?? {};
  const counts: Record<string, number> = {};
  for (const id of Object.values(votes)) counts[id] = (counts[id] ?? 0) + 1;
  const top = Math.max(0, ...Object.values(counts));

  // Ayni anda 4 video gorunur (2 sutun x 2 satir); fazlasi icin yana SERBEST
  // kaydirilir (sayfa sayfa degil - sert kaydirinca hiziyla orantili uzaga
  // gider, bu ScrollView'in kendi dogal davranisi). 1-2 oneri varsa tek
  // satir kutunun tamamini doldurur.
  // "live" = oynayan videonun kutusu (her zaman en basta, sol ustte).
  const slots: (Tile | "live")[] = liveSlot ? ["live", ...proposals] : proposals;
  const single = !liveSlot && slots.length <= 2;
  const columns: (Tile | "live")[][] = [];
  if (single) slots.forEach((p) => columns.push([p]));
  else for (let k = 0; k < slots.length; k += 2) columns.push(slots.slice(k, k + 2));
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { width, height } = size;
  const colWidth = columns.length === 1 && !liveSlot ? width : (width - GAP) / 2;

  // Acilis animasyonu: ekran "tik" diye belirmesin diye kutular sirayla
  // (sol ust -> sag alt) hafifce buyuyup belirerek gelir. Oynayan video
  // varken (liveSlot) panel zaten parmagi takip ederek acilir - orada
  // video kuculurken arkasindaki izgara hazir bekler, ayrica animasyon yok.
  const enter = useRef(new Animated.Value(liveSlot ? 1 : 0)).current;
  useEffect(() => {
    if (liveSlot) return;
    Animated.timing(enter, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== "web" }).start();
    // Sadece ilk acilista calisir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const enterStyle = (order: number) => {
    const from = Math.min(order, 5) * 0.11;
    const range = [from, from + 0.45];
    return {
      flex: 1,
      opacity: enter.interpolate({ inputRange: range, outputRange: [0, 1], extrapolate: "clamp" as const }),
      transform: [
        { scale: enter.interpolate({ inputRange: range, outputRange: [0.86, 1], extrapolate: "clamp" as const }) },
        { translateY: enter.interpolate({ inputRange: range, outputRange: [14, 0], extrapolate: "clamp" as const }) },
      ],
    };
  };

  const cell = (p: Tile | "live", order: number) => {
    // Canli kutu: bos yer - oynatici (kuculmus halde) bunun USTUNDE durur.
    if (p === "live") return <View key="live" style={{ flex: 1 }} />;
    const count = counts[p.id] ?? 0;
    // Hic oy yokken kimse "geride" degil - hepsi parlak gorunur.
    const dimmed = top > 0 && count < top;
    const voters = p.proposalId ? participants.filter((x) => votes[x.socketId] === p.proposalId) : [];
    const duration = p.source.durationSeconds;
    const cover = coverOf(p);
    return (
      <Animated.View key={p.id} style={enterStyle(order)}>
      <TouchableOpacity
        activeOpacity={canChoose ? 0.85 : 1}
        disabled={!canChoose}
        onPress={() => (p.proposalId ? onVote(p.proposalId) : onPick(p.source))}
        style={styles.cell}
      >
        {cover ? (
          <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.noCover]}>
            <Icon name="play" size={22} color={theme.textMuted} />
          </View>
        )}
        <LinearGradient colors={["rgba(4,7,14,0.05)", "rgba(4,7,14,0.5)", "rgba(4,7,14,0.95)"]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
        {dimmed && <View style={[StyleSheet.absoluteFill, styles.dim]} />}
        {duration != null && duration > 0 && (
          <View style={styles.duration}>
            <Text style={styles.durationText}>{formatDuration(duration)}</Text>
          </View>
        )}
        {voters.length > 0 && (
          <View style={styles.faces}>
            {voters.slice(0, MAX_FACES).map((v, k) => (
              <View key={v.socketId} style={[styles.face, k > 0 && { marginLeft: scalePx(-6) }]}>
                <Avatar name={v.name} avatarUrl={v.avatarUrl} size={22} ring={false} />
              </View>
            ))}
            {voters.length > MAX_FACES && (
              <View style={[styles.face, styles.more, { marginLeft: scalePx(-6) }]}>
                <Text style={styles.moreText}>+{voters.length - MAX_FACES}</Text>
              </View>
            )}
          </View>
        )}
        <Text style={styles.title} numberOfLines={2}>
          {p.source.label || p.source.channelName || t("room.pollOverlayVideo")}
        </Text>
      </TouchableOpacity>
      </Animated.View>
    );
  };
  return (
    <View
      style={styles.root}
      onLayout={(e) => setSize({ width: Math.round(e.nativeEvent.layout.width), height: Math.round(e.nativeEvent.layout.height) })}
    >
      {slots.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.empty}>{t("room.pollOverlayEmpty")}</Text>
        </View>
      ) : width > 0 ? (
        <Animated.ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          decelerationRate="normal"
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: Platform.OS !== "web" })}
          style={{ flex: 1 }}
          contentContainerStyle={{ gap: GAP }}
        >
          {columns.map((col, k) => (
            <View key={k} style={{ width: colWidth, height, gap: GAP }}>
              {col.map((p, row) => cell(p, k + row))}
              {/* Tek kalan son videonun alti bos kalir (ustteki yarim boyda dursun). */}
              {!single && col.length === 1 && <View style={{ flex: 1, backgroundColor: "#060A12" }} />}
            </View>
          ))}
        </Animated.ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "#060A12" },
  cell: { flex: 1, overflow: "hidden", backgroundColor: "#1E2A3F" },
  noCover: { alignItems: "center", justifyContent: "center" },
  dim: { backgroundColor: "rgba(4,7,14,0.45)" },
  duration: { position: "absolute", left: 7, top: 7, height: 20, paddingHorizontal: 6, borderRadius: 5, backgroundColor: "rgba(4,7,14,0.78)", justifyContent: "center" },
  durationText: { color: "#FFFFFF", fontSize: 11, fontWeight: "600" },
  faces: { position: "absolute", right: 7, top: 7, flexDirection: "row" },
  face: { width: 22, height: 22, borderRadius: 11, overflow: "hidden" },
  more: { backgroundColor: "#1E2A3F", alignItems: "center", justifyContent: "center" },
  moreText: { color: "#FFFFFF", fontSize: 10, fontWeight: "700" },
  title: { position: "absolute", left: 9, right: 9, bottom: 8, color: "#FFFFFF", fontSize: 12, lineHeight: 15, fontWeight: "600" },
  emptyWrap: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 },
  empty: { color: theme.textMuted, fontSize: 13, textAlign: "center" },
});

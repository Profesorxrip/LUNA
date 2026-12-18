import React, { useEffect, useRef, useState } from "react";
import { View, Text, Image, FlatList, TouchableOpacity, StyleSheet } from "react-native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { TriangleAlert, Trash, CircleArrowDown } from "lucide-react-native";
import { useFonts, Inter_700Bold } from "@expo-google-fonts/inter";
import { useTranslation } from "react-i18next";
import { getSocket, PublicRoomSummary, RoomParticipantDetail } from "../services/socket";
import { theme } from "../theme";
import Icon from "../components/Icon";
import WaveFillIcon from "../components/WaveFillIcon";
import Avatar from "../components/Avatar";
import MarqueeText from "../components/MarqueeText";
import RoomCover from "../components/RoomCover";
import { showAlert } from "../components/CustomAlert";
import LoadingView from "../components/LoadingView";
import PlatformBadge from "../components/PlatformBadge";
import AdultBadge from "../components/AdultBadge";
import FilledFriendsIcon from "../components/FilledFriendsIcon";
import { badgeInfoForSource, coverUrlForSource } from "../utils/media";
import { hideRoomFromDiscover } from "../utils/hiddenRooms";
import { timeSuffix } from "../utils/turkishSuffix";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { upper } from "../utils/upper";

interface Props {
  room: PublicRoomSummary;
  onBack: () => void;
  onJoin: () => void;
  onOpenParticipant: (peer: { userId: string; name: string; handle?: string }) => void;
}

// Konusurken mikrofonun dalgali dolgusu icin (WaveFillIcon) - odadaki Uyeler
// listesiyle (ParticipantsModal.tsx) AYNI dosyalar.
const MIC_ICON_SOURCE = require("../../assets/icons/microphone.png");
const MIC_ICON_FILLED_SOURCE = require("../../assets/icons/microphone-filled.png");

function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

// Odanin "Açıldı: 14:32" satiri icin - sadece saat:dakika, cihazin kendi
// yerel saatine gore (bkz. server/src/rooms.ts mapRoomSummary createdAtMs).
function formatOpenedTime(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function RoomPreviewScreen({ room, onBack, onJoin, onOpenParticipant }: Props) {
  // Altta sekme cubugu yok - son katilimci iPhone'un alt ev cubugunun
  // altinda kalmasin diye listenin altina o kadar bosluk.
  const insets = useSafeAreaInsets();
  // AdultBadge (+18 rozeti) Inter_700Bold kullaniyor - bu ekran onu HICBIR
  // zaman yuklemiyordu, bu yuzden sistemin varsayilan (garip duran) fontuna
  // duşuyordu (bkz. DiscoverScreen.tsx'teki AYNI yukleme).
  useFonts({ Inter_700Bold });
  const { t } = useTranslation();
  const [participants, setParticipants] = useState<RoomParticipantDetail[]>([]);
  const [loadingParticipants, setLoadingParticipants] = useState(true);
  const [position, setPosition] = useState(room.positionSeconds);
  // Discover'daki oda kartlarindaki/RoomScreen.tsx'teki (ParticipantsModal
  // friendIds) ile AYNI gercek arkadaslik halkasi - buraya kadar hic
  // GETIRILMIYORDU, katilimci avatarlari SADECE dekoratif sira-rengi
  // cerceveye sahipti (bkz. AVATAR_COLORS), gercek arkadas olup olmadigini
  // hic yansitmiyordu.
  const [friendIds, setFriendIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    getSocket().emit("room:participants", { code: room.code }, (res: any) => {
      if (res?.ok) setParticipants(res.participants);
      setLoadingParticipants(false);
    });
  }, [room.code]);

  useEffect(() => {
    getSocket().emit("friends:list", {}, (res: any) => {
      if (res?.ok) setFriendIds(new Set(res.friends.map((f: { userId: string }) => f.userId)));
    });
  }, []);

  // "Odayı Sil" - odayi GERCEKTEN silmiyor/kapatmiyor, sadece bu kullanicinin
  // KENDI Keşfet listesinden gizliyor (bkz. utils/hiddenRooms.ts) - herkes
  // kullanabilir, oda baskalarinda normal gorunmeye devam eder.
  function confirmHideRoom() {
    showAlert(t("roomPreview.deleteRoomTitle"), t("roomPreview.deleteRoomBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("roomPreview.remove"),
        style: "destructive",
        onPress: async () => {
          await hideRoomFromDiscover(room.code);
          onBack();
        },
      },
    ]);
  }

  // Bildir: once "emin misin" sorulur. Ayni oda bu ekranda bir kez
  // bildirildikten sonra tekrar basmak YENI bir bildirim gondermez, gonderim
  // surerken de ikinci basis yok sayilir.
  const reportStateRef = useRef<"idle" | "sending" | "sent">("idle");
  function reportRoom() {
    if (reportStateRef.current === "sending") return;
    if (reportStateRef.current === "sent") {
      showAlert(t("discover.reportedTitle"), t("roomPreview.roomReportedBody"));
      return;
    }
    showAlert(t("roomPreview.reportConfirmTitle"), t("roomPreview.reportConfirmBody"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("profileOptions.report"), style: "destructive", onPress: sendReport },
    ]);
  }

  function sendReport() {
    const host = participants.find((p) => p.isHost);
    const failed = () => {
      reportStateRef.current = "idle";
      showAlert(t("dm.reportFailedTitle"), t("dm.reportFailedBody"));
    };
    if (!host?.userId) return failed();
    reportStateRef.current = "sending";
    getSocket()
      .timeout(8000)
      .emit(
        "report:submit",
        { targetUserId: host.userId, reason: `Oda bildirildi: ${room.code} - ${room.title}` },
        (err: any, res: any) => {
          if (err || !res?.ok) return failed();
          reportStateRef.current = "sent";
          showAlert(t("discover.reportedTitle"), t("roomPreview.roomReportedBody"));
        }
      );
  }


  const hasDuration = room.durationSeconds != null && room.durationSeconds > 0;
  const hasEnded = hasDuration && position >= room.durationSeconds!;

  // Oynatiliyorsa konumu ekranda canli sekilde ilerletiyoruz - tipki
  // referans ss'deki "2:15/3:36" gibi surekli akan bir sayac. Video suresine
  // ulasinca ("bitti") sayaci orada durduruyoruz, suresiz ilerlemesin.
  useEffect(() => {
    if (!room.isPlaying || hasEnded) return;
    const timer = setInterval(
      () => setPosition((p) => (hasDuration ? Math.min(p + 1, room.durationSeconds!) : p + 1)),
      1000
    );
    return () => clearInterval(timer);
  }, [room.isPlaying, hasEnded, hasDuration]);

  const platform = badgeInfoForSource(room.source);
  const coverUrl = coverUrlForSource(room.source);
  const statusText = hasEnded ? t("roomPreview.ended") : room.isPlaying ? t("roomPreview.playing") : t("roomPreview.paused");

  return (
    <View style={styles.screen}>
      {/* Solda geri; sagda bildir + Kesfet'ten kaldir (cop kutusu). */}
      <View style={styles.header}>
        {/* DM/Mesajlar ekranlarindaki AYNI geri ikonu - yuvarlak icindeki ok
            (CircleArrowDown 90 derece dondurulup sola baktiriliyor). */}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.back")} onPress={onBack} hitSlop={10}>
          <View style={{ transform: [{ rotate: "90deg" }] }}>
            <CircleArrowDown size={28} color="#FFFFFF" strokeWidth={1.8} />
          </View>
        </TouchableOpacity>
        <View style={styles.headerRight}>
          <TouchableOpacity onPress={reportRoom} hitSlop={10} style={styles.warningIconWrap}>
            <TriangleAlert size={28} color="#FFFFFF" strokeWidth={1.8} />
          </TouchableOpacity>
          <TouchableOpacity onPress={confirmHideRoom} hitSlop={10} style={styles.trashIconWrap}>
            <Trash size={28} color={theme.danger} strokeWidth={1.8} />
          </TouchableOpacity>
        </View>
      </View>

      <TouchableOpacity style={styles.coverWrap} activeOpacity={0.9} onPress={onJoin}>
        <RoomCover coverUrl={coverUrl} style={styles.cover} logoWidth={210} />
        {room.isAdult && <BlurView intensity={80} tint="dark" style={StyleSheet.absoluteFill} pointerEvents="none" />}
        {platform && (
          <View style={styles.platformBadge}>
            <PlatformBadge platform={platform.key} faviconUrl={platform.faviconUrl} size={30} />
          </View>
        )}
        {room.isAdult && (
          <View style={styles.adultBadge}>
            <AdultBadge size={30} />
          </View>
        )}
      </TouchableOpacity>

      {/* Uzun oda adlari kesilmesin - sigmazsa sola kayarak tamami gorunur. */}
      <MarqueeText style={styles.title} containerStyle={styles.titleBox}>
        {room.title}
      </MarqueeText>

      <View style={styles.statusRow}>
        {/* Uzun dillerde (orn. Almanca) satir sigmazsa kesilmesin - oda adi
            gibi sola kayarak tamami gorunur. */}
        <MarqueeText containerStyle={{ flex: 1 }} style={styles.statusLeft}>
          {room.privacy === "friends" ? (
            <FilledFriendsIcon size={16} color={theme.textMuted} />
          ) : (
            <Icon name={room.privacy === "invite" ? "inviteKey" : room.privacy === "nearby" ? "radar" : "worldOpen"} size={16} color={theme.textMuted} />
          )}
          {platform && (
            <>
              <Text style={styles.statusDot}>•</Text>
              <Text style={styles.statusText}>{platform.label}</Text>
            </>
          )}
          <Text style={styles.statusDot}>•</Text>
          <Text style={styles.statusText}>{statusText}</Text>
          {hasDuration && (
            <>
              <Text style={styles.statusDot}>•</Text>
              <Text style={styles.statusText}>
                {formatTime(position)}/{formatTime(room.durationSeconds!)}
              </Text>
            </>
          )}
          <Text style={styles.statusDot}>•</Text>
          <Text style={styles.statusText}>{t("roomPreview.openedAt", { time: formatOpenedTime(room.createdAtMs), suffix: timeSuffix(formatOpenedTime(room.createdAtMs)) })}</Text>
        </MarqueeText>
      </View>

      <FlatList
        data={participants}
        keyExtractor={(item, i) => item.userId || `guest-${i}`}
        style={styles.participantList}
        contentContainerStyle={[styles.listContent, { paddingBottom: 24 + insets.bottom }]}
        ListEmptyComponent={
          loadingParticipants ? (
            <LoadingView />
          ) : (
            <Text style={styles.emptyText}>{t("roomPreview.noParticipantInfo")}</Text>
          )
        }
        renderItem={({ item }) => (
          // Odanin icindeki Uyeler listesiyle (ParticipantsModal.tsx) AYNI
          // satir: avatar + isim/@handle + bayrak, sagda KURUCU/LIDER/UYE
          // etiketi ve mikrofon durumu.
          <TouchableOpacity
            style={styles.participantRow}
            disabled={!item.userId}
            onPress={() => item.userId && onOpenParticipant({ userId: item.userId, name: item.name, handle: item.handle || undefined })}
          >
            <Avatar
              name={item.name}
              avatarUrl={item.avatarUrl}
              size={40}
              isFriend={Boolean(item.userId && friendIds.has(item.userId))}
            />
            <View style={styles.participantInfo}>
              <Text style={styles.participantName} numberOfLines={1}>
                {item.name}
              </Text>
              {!!item.handle && (
                <Text style={styles.participantHandle} numberOfLines={1}>
                  @{item.handle}
                </Text>
              )}
            </View>
            <View style={styles.trailingGroup}>
              <Text style={styles.roleLabel}>
                {upper(
                  t(
                    item.isHost
                      ? "room.participantsRoleHost"
                      : item.isModerator
                        ? "room.participantsRoleModerator"
                        : "room.participantsRoleMember"
                  )
                )}
              </Text>
              <View style={styles.micIconStack}>
                {item.micSpeaking && !item.muted ? (
                  <WaveFillIcon size={20} source={MIC_ICON_SOURCE} filledSource={MIC_ICON_FILLED_SOURCE} />
                ) : (
                  <Icon
                    name={item.muted ? "micOff" : "micOutline"}
                    size={20}
                    color={item.muted ? theme.danger : item.micOn ? "#FFFFFF" : theme.textMuted}
                  />
                )}
              </View>
            </View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Artik App.tsx'teki paylasilan AppBackground (degrade) arkada duruyor.
  screen: { flex: 1, backgroundColor: "transparent" },
  participantList: { flex: 1 },
  emptyText: { color: theme.textMuted, fontSize: 13, textAlign: "center", marginTop: 40 },
  listContent: { paddingTop: 4, paddingBottom: 24 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 12,
  },
  // Uyari ucgeni ve cop kutusu glifleri kendi 20x20 kutularinin icinde FARKLI
  // doluluk oranina sahip (ucgen ustte bosluk birakiyor, cop kutusu kulpuyla
  // birlikte kutunun daha alt kismini dolduruyor) - bu yuzden "alignItems:
  // center" ile kutular ortalansa bile gozle bakinca gorsel agirlik merkezleri
  // ayni cizgide durmuyor. Ikisini ayni optik hizaya getirmek icin kucuk bir
  // duzeltme.
  headerRight: { flexDirection: "row", alignItems: "center", gap: 20 },
  warningIconWrap: { marginTop: -2 },
  trashIconWrap: { marginTop: -6 },
  coverWrap: { marginHorizontal: 16, borderRadius: 16, overflow: "hidden" },
  cover: { width: "100%", aspectRatio: 16 / 10 },
  coverPlaceholder: { backgroundColor: theme.surfaceAlt },
  platformBadge: { position: "absolute", top: 12, right: 12 },
  adultBadge: { position: "absolute", top: 12, left: 12 },
  titleBox: { marginHorizontal: 16, marginTop: 16 },
  title: { color: theme.text, fontSize: 20, fontWeight: "700" },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: 16,
    marginTop: 10,
    paddingBottom: 16,
  },
  // Tum bilgiler (gizlilik • platform • durum • sure • acilis saati) tek
  // satira sigsin diye bosluk/yazi biraz sikistirildi; daha uzun dillerde
  // yine sigmazsa MarqueeText ile sola kayar.
  statusLeft: { gap: 4 },
  statusText: { color: theme.textMuted, fontSize: 12 },
  statusDot: { color: theme.textMuted, fontSize: 12 },
  // Odadaki Uyeler listesiyle (ParticipantsModal.tsx row/name/handle/
  // roleLabel/micIconStack) AYNI olculer.
  participantRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 8,
    gap: 10,
  },
  participantInfo: { flex: 1 },
  participantName: { color: theme.text, fontSize: 14 },
  participantHandle: { color: theme.textMuted, fontSize: 12, marginTop: 1 },
  trailingGroup: { flexDirection: "row", alignItems: "center", gap: 14 },
  roleLabel: { color: theme.textMuted, fontSize: 12, fontWeight: "600", letterSpacing: 0.4 },
  micIconStack: { width: 20, height: 20, alignItems: "center", justifyContent: "center" },
});

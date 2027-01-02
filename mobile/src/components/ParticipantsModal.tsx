import { a11y } from "../utils/a11y";
import { s as scalePx } from "../utils/screenScale";
import { useEffect, useRef, useState } from "react";
import { FlatList, Modal, PanResponder, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { MoreVertical } from "../scaled/lucide";
import type { Participant } from "../services/socket";
import Avatar from "./Avatar";
import Icon from "./Icon";
import CountryFlag from "./CountryFlag";
import WaveFillIcon from "./WaveFillIcon";
import { theme } from "../theme";
import { upper } from "../utils/upper";

// WaveFillIcon'un dalgali maskesi icin HAM PNG kaynaklari - CustomIcons.tsx'teki
// RoomMicIcon ile AYNI anahat dosyasi + ic boslugu doldurulmus "solid" hali
// (bkz. WaveFillIcon.tsx'teki yorum).
const MIC_ICON_SOURCE = require("../../assets/icons/microphone.png");
const MIC_ICON_FILLED_SOURCE = require("../../assets/icons/microphone-filled.png");

interface Props {
  visible: boolean;
  onClose: () => void;
  participants: Participant[];
  mySocketId?: string;
  isHost: boolean;
  // Lider olmasam da moderatorsem baskalarinin mikrofonunu susturabilirim
  // (bkz. rooms.ts canModerate - ProfileOptionsSheet.tsx'teki uzun-basma
  // menusunde zaten boyle calisiyordu, ama bu satirdaki hizli mikrofon
  // ikonu eskiden SADECE isHost'a bakip moderatorleri yanlislikla
  // disliyordu).
  isModerator: boolean;
  onMuteParticipant: (targetSocketId: string, muted: boolean) => void;
  // Bir katilimciya BASILI TUTUNCA (bkz. ProfileOptionsSheet.tsx) - Rave'deki
  // gibi Profil/Liderlik/Engelle/Bildir vb. iceren panel acilir.
  onLongPressParticipant: (participant: Participant) => void;
  // Satira TEK basinca o kisinin profili acilir (kendi satirim haric).
  onPressParticipant?: (participant: Participant) => void;
  // Kendi mikrofonumu acip/kapatmak - rol FARK ETMEKSIZIN HERKESE ait:
  // lider/moderator/uye, kendi satirinda HER ZAMAN bunu tetikler (acmak
  // izne tabi olabilir - bkz. RoomScreen.tsx handleMicPress - ama kapatmak
  // her zaman serbesttir, o da ayni fonksiyonun icinde yonetiliyor).
  onToggleOwnMic: () => void;
  // Her katilimcinin (socketId -> boolean) O AN gercekten sesli sohbette
  // mikrofonu ACIK mi - sunucudaki "voice:micState" olayindan gelir (bkz. useVoiceChat.ts remoteMicOn),
  // sunucu bunu BILMEZ. "izni var ama acmamis" (gri) ile "izni var VE acik"
  // (beyaz) ayrimi icin kullanilir - zorla susturulmus (item.muted) olan
  // HER ZAMAN kirmizi, bu haritaya hic bakilmaz. Haritada olmayan/false olan
  // bir katilimci "kapali/bilinmiyor" sayilir (sesli sohbete hic baglanmamis
  // olabilir).
  micOnBySocket: Record<string, boolean>;
  // O an KONUSAN (WebRTC ses seviyesiyle tespit edilen) katilimcilarin socketId listesi -
  // mikrofon ikonunun etrafindaki dalgalanma animasyonu icin (bkz.
  // SpeakingPulse). Sadece mikrofonu GERCEKTEN acik olanlar icin anlamli.
  speakingSocketIds: string[];
  // Panel videonun ALT KENARINDA baslasin diye (bkz. RoomSettingsSheet.tsx
  // ile AYNI mantik - RoomScreen.tsx topBarHeight + videoNaturalHeight) -
  // video gizlendiginde (videoHidden) bu deger topBarHeight'a duser, panel
  // en yukari kadar cikar.
  topOffset: number;
  // Panelin "tam ekran" durdugu sabit deger (= topBarHeight) - video
  // GORUNURKEN kullanici tutamaci yukari suruklerse panel bu degere kadar
  // genisler (bkz. asagidaki manuallyExpanded/dragPanResponder - AYNI
  // RoomSettingsSheet.tsx'teki gibi).
  fullTopOffset: number;
  // Kutunun O ANKI yarim/tam ekran durumu DEGISTIKCE ebeveyne (RoomScreen.tsx)
  // bildirir - ProfileOptionsSheet'i kutunun GUNCEL yuksekligine gore dikey
  // ortalayabilmek icin (bkz. RoomScreen.tsx participantsExpanded).
  onExpandedChange?: (expanded: boolean) => void;
  // Discover'daki oda kartlarindaki mavi "arkadas halkasi" ile AYNI - bu
  // odada gercek arkadasimiz olan katilimcilarin avatarinda gosterilir
  // (bkz. Avatar.tsx isFriend, RoomScreen.tsx friendIds).
  friendIds: Set<string>;
  // "Katilimcilar" basliginin saginda iki kisayol - mesaj kutusundaki davet
  // ikonuyla (bkz. RoomScreen.tsx setInviteFriendsVisible) ve hic kullanilmayan
  // oda haritasi ozelligiyle (bkz. RoomScreen.tsx showMap) AYNI fonksiyonlari
  // tetikler, burada SADECE kisayol - ayri bir ozellik degil.
  onInvite: () => void;
  onShowMap: () => void;
}

interface MicVisual {
  name: "mic" | "micOff" | "micOutline";
  color: string;
  speaking: boolean;
}

// Mikrofon ikonunun durumlari - "icinin dolu olmasi" HER ZAMAN "su an ses
// cikiyor" anlamina gelsin diye (kullanici: "Mehmet yeterince ses cikarinca
// dolu gozukuyor, Ayse'ninki de hic ses cikarmadigi icin bos olmali")
// sadece KONUSAN kisi dolu ikon aliyor, digerleri (acik ama sessiz DAHIL)
// icleri bos. KIRMIZI capraz cizgili: lider/moderator tarafindan ZORLA
// susturuldu (item.muted). GRI ICI BOS mikrofon: izni var ama kendisi
// henuz ACMAMIS/baglanmamis. BEYAZ ICI BOS mikrofon: acik ama su an
// KONUSMUYOR. BEYAZ dolu + dalgali dolgu (bkz. WaveFillIcon): acik VE
// Ses seviyesi o an KONUSTUGUNU tespit etti (speakingSocketIds).
function micVisual(item: Participant, micOnBySocket: Record<string, boolean>, speakingSocketIds: string[]): MicVisual {
  if (item.muted) return { name: "micOff", color: theme.danger, speaking: false };
  const on = Boolean(micOnBySocket[item.socketId]);
  if (!on) return { name: "micOutline", color: theme.textMuted, speaking: false };
  const speaking = speakingSocketIds.includes(item.socketId);
  return speaking ? { name: "mic", color: "#FFFFFF", speaking } : { name: "micOutline", color: "#FFFFFF", speaking };
}

/** Rave'deki ust bardaki "3" rozetli katilimci ikonuna basinca acilan liste -
 * eskiden ekranda sabit yer kaplayan yatay satirin yerine gecti. */
export default function ParticipantsModal({
  visible,
  onClose,
  participants,
  mySocketId,
  isHost,
  isModerator,
  onMuteParticipant,
  onLongPressParticipant,
  onPressParticipant,
  onToggleOwnMic,
  micOnBySocket,
  speakingSocketIds,
  topOffset,
  fullTopOffset,
  onExpandedChange,
  friendIds,
  onInvite,
  onShowMap,
}: Props) {
  const insets = useSafeAreaInsets();
  // Kutunun alt kenari: pencere yuksekligi yerine bu pencerenin (Modal) GERCEK
  // olculen yuksekligi - Android'de pencere yuksekligi alt/ust cubuklari her
  // zaman saymadigi icin kutu en alta inmiyordu.
  const { height: windowHeight } = useWindowDimensions();
  const [modalHeight, setModalHeight] = useState<number | null>(null);
  const { t } = useTranslation();

  // Asagidaki surukleme mantigi RoomSettingsSheet.tsx ile BIREBIR AYNI -
  // bkz. oradaki yorumlar icin ayrintili aciklama.
  const [manuallyExpanded, setManuallyExpanded] = useState(false);
  const restTopOffset = manuallyExpanded ? fullTopOffset : topOffset;
  // PARMAGI TAKIP: suruklerken kutunun ust kenari parmakla birlikte gider
  // (dragTop), birakinca en yakin hale kisa bir kaymayla oturur.
  const [dragTop, setDragTop] = useState<number | null>(null);
  const effectiveTopOffset = dragTop ?? restTopOffset;
  const dragStartTopRef = useRef(0);
  const sheetBottom = modalHeight ?? windowHeight;
  const dragBoundsRef = useRef({ full: fullTopOffset, half: topOffset, rest: restTopOffset, bottom: sheetBottom });
  dragBoundsRef.current = { full: fullTopOffset, half: topOffset, rest: restTopOffset, bottom: sheetBottom };
  // Yarim halin bu kadar altina cekilip birakilirsa kutu kapanir.
  const CLOSE_DRAG_PX = 80;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Surukleyerek kapatilan kutu yeniden acildiginda normal yerinde baslasin.
  useEffect(() => {
    if (visible) setDragTop(null);
  }, [visible]);
  const settleRafRef = useRef<number | null>(null);
  // onDone verilirse (kapatma) kutu vardigi yerde KALIR ve onDone cagrilir;
  // verilmezse kutu normal duracagi yere oturur.
  const settleDragTop = (from: number, to: number, onDone?: () => void) => {
    const startedAt = Date.now();
    const step = () => {
      const k = Math.min(1, (Date.now() - startedAt) / 150);
      if (k >= 1) {
        settleRafRef.current = null;
        if (onDone) {
          setDragTop(to);
          onDone();
        } else {
          setDragTop(null);
        }
        return;
      }
      setDragTop(from + (to - from) * k);
      settleRafRef.current = requestAnimationFrame(step);
    };
    settleRafRef.current = requestAnimationFrame(step);
  };
  useEffect(() => () => {
    if (settleRafRef.current != null) cancelAnimationFrame(settleRafRef.current);
  }, []);
  useEffect(() => {
    onExpandedChange?.(manuallyExpanded);
  }, [manuallyExpanded, onExpandedChange]);
  const isDraggingHandleRef = useRef(false);
  const finishDrag = (g: { dy: number }) => {
    const b = dragBoundsRef.current;
    const from = Math.max(b.full, Math.min(b.bottom, dragStartTopRef.current + g.dy));
    // Yarim halin de ALTINA yeterince cekildiyse: kutu parmagin biraktigi
    // yerden asagi kayarak KAPANIR.
    if (from > b.half + CLOSE_DRAG_PX) {
      settleDragTop(from, b.bottom, () => {
        isDraggingHandleRef.current = false;
        onCloseRef.current();
      });
      return;
    }
    let expanded = b.rest === b.full && b.full !== b.half;
    if (g.dy < -24) expanded = true;
    else if (g.dy > 24) expanded = false;
    setManuallyExpanded(expanded);
    settleDragTop(from, expanded ? b.full : b.half);
    setTimeout(() => {
      isDraggingHandleRef.current = false;
    }, 50);
  };
  const dragPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_evt, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        isDraggingHandleRef.current = true;
        if (settleRafRef.current != null) cancelAnimationFrame(settleRafRef.current);
        dragStartTopRef.current = dragBoundsRef.current.rest;
      },
      onPanResponderMove: (_evt, g) => {
        const b = dragBoundsRef.current;
        // Ust sinir: tam acik hal. Alt sinir: ekranin en alti (kapanma).
        setDragTop(Math.max(b.full, Math.min(b.bottom, dragStartTopRef.current + g.dy)));
      },
      onPanResponderRelease: (_evt, g) => finishDrag(g),
      onPanResponderTerminate: (_evt, g) => finishDrag(g),
    })
  ).current;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose} statusBarTranslucent>
      <TouchableOpacity
        style={styles.backdrop}
        onLayout={(e) => setModalHeight(e.nativeEvent.layout.height)}
        activeOpacity={1}
        onPress={() => {
          if (!isDraggingHandleRef.current) onClose();
        }}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={[
            styles.sheet,
            {
              top: effectiveTopOffset,
              height: Math.max(0, (modalHeight ?? windowHeight) - effectiveTopOffset),
              paddingBottom: scalePx(14) + insets.bottom,
            },
          ]}
          onPress={() => {}}
        >
          {/* Hap şeklinde sürükleme tutamacı - Ayarlar kutusuyla AYNI
              (bkz. RoomSettingsSheet.tsx dragHandle). */}
          <View style={styles.dragHandleArea} hitSlop={{ bottom: scalePx(12) }} {...dragPanResponder.panHandlers}>
            <View style={styles.dragHandle} />
          </View>
          <View style={styles.content}>
            <View style={styles.titleRow}>
              <View style={styles.titleActions}>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("invite")} onPress={onInvite} hitSlop={8}>
                  {/* Cizgi kalinligi yandaki harita ikonuyla ayni (2.2) - kullanici istegi. */}
                  <Icon name="personAdd" size={22} color={theme.text} strokeWidth={2.2} />
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("showMap")} onPress={onShowMap} hitSlop={8}>
                  <Icon name="locate" size={22} color={theme.text} />
                </TouchableOpacity>
              </View>
            </View>

            <FlatList
              style={styles.list}
              contentContainerStyle={styles.listContent}
              data={participants}
              keyExtractor={(p) => p.socketId}
              renderItem={({ item }) => {
              const isSelf = item.socketId === mySocketId;
              // server/src/rooms.ts canModerate ile AYNI kural: lider
              // herkesi, moderator ise SADECE baska bir moderator/lider
              // OLMAYAN birini susturabilir.
              // Mikrofon izni: kurucu ve liderler, kurucu ve kendileri
              // disindaki herkesin (diger liderler dahil) iznini yonetir
              // (server/src/rooms.ts setParticipantMuted ile AYNI kural).
              const canModerateThisTarget = (isHost || isModerator) && !item.isHost && !isSelf;
              const mic = micVisual(item, micOnBySocket, speakingSocketIds);
              return (
                <View style={styles.row}>
                  <TouchableOpacity
                    style={styles.identityWrap}
                    activeOpacity={isSelf ? 1 : 0.7}
                    onPress={() => !isSelf && onPressParticipant?.(item)}
                    onLongPress={() => !isSelf && onLongPressParticipant(item)}
                  >
                  <View style={styles.avatarWrap}>
                    <Avatar
                      name={item.name}
                      avatarUrl={item.avatarUrl}
                      size={48}
                      isFriend={Boolean(item.userId && friendIds.has(item.userId))}
                    />
                  </View>
                  <View style={styles.nameWrap}>
                    <Text style={styles.name} numberOfLines={1}>
                      {item.name}
                    </Text>
                    {!!item.handle && (
                      <Text style={styles.handle} numberOfLines={1}>
                        @{item.handle}
                      </Text>
                    )}
                  </View>
                  <CountryFlag country={item.country} size={14} />
                  </TouchableOpacity>
                  {/* Rol etiketi + mikrofon + 3 nokta - uc u de SABIT bir
                      piksel miktari kadar saga kaydirilsin diye TEK bir
                      transform'lu grup icine alindi (flex/gap'e birakilsa
                      kardes elemanlarin genislik hesaplamasi degisikligi
                      yutuyordu, goze gorunur bir kayma olmuyordu). */}
                  <View style={styles.trailingGroup}>
                  {/* Rol etiketi - Grup bilgisi ekranindaki (GroupInfoScreen.tsx)
                      KURUCU/YONETICI/UYE yazilariyla AYNI mantik: odanin
                      sahibi (host) burada "KURUCU", moderator ise "LIDER"
                      olarak gosterilir. */}
                  {item.isHost ? (
                    <Text style={styles.roleLabel}>{upper(t("room.participantsRoleHost"))}</Text>
                  ) : item.isModerator ? (
                    <Text style={styles.roleLabel}>{upper(t("room.participantsRoleModerator"))}</Text>
                  ) : (
                    <Text style={styles.roleLabel}>{upper(t("room.participantsRoleMember"))}</Text>
                  )}
                  {/* Mikrofon durumu - HERKES gorur (kim susturulmus/liderin
                      mikrofonu acik mi bilsin diye). Tiklayip degistirmek:
                      KENDI satirimda rolum NE OLURSA OLSUN (lider/moderator/
                      uye) HER ZAMAN kendi mikrofonumu acip kapatirim (bkz.
                      RoomScreen.tsx handleMicPress - acmak izne tabi
                      olabilir, kapatmak her zaman serbest). Baskasinin
                      satirinda ise lider VEYA (hedef moderator/lider
                      degilse) moderator degistirebilir (bkz.
                      server/src/rooms.ts canModerate/setParticipantMuted). */}
                  {isSelf ? (
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("microphone")} style={styles.micBtn} onPress={onToggleOwnMic} hitSlop={8}>
                      <View style={styles.micIconStack}>
                        {mic.speaking ? (
                          <WaveFillIcon size={25} source={MIC_ICON_SOURCE} filledSource={MIC_ICON_FILLED_SOURCE} />
                        ) : (
                          <Icon name={mic.name} size={25} color={mic.color} />
                        )}
                      </View>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("muteParticipant")}
                      style={styles.micBtn}
                      onPress={() => canModerateThisTarget && onMuteParticipant(item.socketId, !item.muted)}
                      disabled={!canModerateThisTarget}
                      hitSlop={8}
                    >
                      <View style={styles.micIconStack}>
                        {mic.speaking ? (
                          <WaveFillIcon size={25} source={MIC_ICON_SOURCE} filledSource={MIC_ICON_FILLED_SOURCE} />
                        ) : (
                          <Icon name={mic.name} size={25} color={mic.color} />
                        )}
                      </View>
                    </TouchableOpacity>
                  )}
                  {/* 3 nokta menusu - Grup bilgisi ekranindaki (GroupInfoScreen.tsx)
                      3 nokta ikonuyla AYNI mantik: odadaki mevcut Profil/
                      Liderlik/Engelle vb. menuyu (ProfileOptionsSheet) acar -
                      eskiden SADECE uzun basinca acilan bu menuye artik acikca
                      dokunarak da erisilebiliyor. Kendi satirimda da gosterilir -
                      kendi uzerimde anlamsiz satirlar (odadan at/engelle vb.)
                      RoomScreen.tsx'teki ProfileOptionsSheet kablamasinda
                      ayiklanir, menu sadece gercekten anlamli olanlari gosterir. */}
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("more")} style={styles.micBtn} onPress={() => onLongPressParticipant(item)} hitSlop={8}>
                    {/* 31: uc noktanin GORUNEN yuksekligi mikrofon ikonununkiyle ayni olsun diye (kullanici istegi). */}
                    <MoreVertical size={31} color={theme.textMuted} />
                  </TouchableOpacity>
                  </View>
                </View>
              );
              }}
            />
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // Katilimcilar paneli artik Ayarlar kutusuyla (RoomSettingsSheet.tsx)
  // AYNI mantikta: tam genislikte, videonun ALT KENARINDAN (top,
  // effectiveTopOffset ile verilir) ekranin altina kadar uzanan bir sheet -
  // koseler SIVRI, surukleyerek tam ekrana genisletilebilir.
  backdrop: { flex: 1, backgroundColor: "transparent" },
  sheet: {
    position: "absolute",
    top: 0,
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    backgroundColor: "#122238",
    paddingTop: 14,
  },
  // Tutamacin GORSEL boyutundan daha genis bir dokunma alani - Ayarlar
  // kutusuyla AYNI (bkz. RoomSettingsSheet.tsx).
  dragHandleArea: { paddingVertical: 7, marginBottom: 2, marginTop: -14 },
  dragHandle: {
    alignSelf: "center",
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  content: { flex: 1, paddingHorizontal: 20 },
  list: { flex: 1 },
  listContent: { paddingTop: 2 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", marginBottom: 4 },
  titleActions: { flexDirection: "row", alignItems: "center", gap: 18 },
  // Kullanici: "profil fotograflarini buyutelim, isimle arasindaki boslugu
  // hafif arttiralim, isimlerin altina handle, mikrofonlari biraz buyutelim".
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  identityWrap: { flex: 1, flexDirection: "row", alignItems: "center", gap: 13 },
  avatarWrap: { position: "relative" },
  nameWrap: { flex: 1 },
  name: { color: theme.text, fontSize: 15, fontWeight: "600" },
  trailingGroup: { flexDirection: "row", alignItems: "center", gap: 10, transform: [{ translateX: 8 }] },
  // GroupInfoScreen.tsx'teki rowRole ile AYNI stil.
  roleLabel: { color: theme.textMuted, fontSize: 12, fontWeight: "600", letterSpacing: 0.4 },
  handle: { color: theme.textMuted, fontSize: 13, marginTop: 2 },
  micBtn: { padding: 4 },
  // Mikrofon ikonuyla AYNI boyutta - SpeakingPulse (dalgalanma) bunu tam
  // dolduracak sekilde cizilir, boylece merkezleme icin ayri bir hesap
  // gerekmiyor (bkz. SpeakingPulse yorumu).
  micIconStack: { width: 25, height: 25, alignItems: "center", justifyContent: "center" },
});

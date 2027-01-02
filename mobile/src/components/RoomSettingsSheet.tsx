import React, { useRef, useState, useEffect } from "react";
import { s as scalePx } from "../utils/screenScale";
import i18n from "../i18n";
import { Modal, View, Text, TouchableOpacity, StyleSheet, ScrollView, useWindowDimensions, PanResponder } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import type { PrivacyLevel, PlaybackMode } from "../services/socket";
import Icon, { IconName } from "./Icon";
import VerticalVolumeBar from "./VerticalVolumeBar";
import Toggle from "./Toggle";
import { theme } from "../theme";
import { upper } from "../utils/upper";

interface Props {
  visible: boolean;
  onClose: () => void;
  isHost: boolean;
  // Mikrofon iznini degistirebilir mi (kurucu VE liderler). Verilmezse isHost.
  canManageMic?: boolean;
  privacy: PrivacyLevel;
  playbackMode: PlaybackMode;
  autoTranslateChat: boolean;
  isAdult: boolean;
  // Hesabimin geneline uygulanan "Yetiskin Icerigini Gizle" tercihi (bkz.
  // ProfileScreen.tsx) - burada da gosterilmesinin tek amaci, bir sey
  // izlerken Profil'e gitmeden (odadan cikmadan) ANINDA ac/kapa yapabilmek;
  // "isAdult"tan FARKLI - o ROOM'un kendisinin isaretlenmesi (sadece host),
  // bu ise BENIM kisisel goruntuleme tercihim (herkes degistirebilir).
  hideAdultContent: boolean;
  onChangePrivacy: (p: PrivacyLevel) => void;
  onChangePlaybackMode: (m: PlaybackMode) => void;
  onToggleAutoTranslate: (v: boolean) => void;
  onToggleAdult: (v: boolean) => void;
  onToggleHideAdultContent: (v: boolean) => void;
  // Odanin mikrofon politikasi (bkz. server/src/rooms.ts micOpenToAll) -
  // KISISEL bir durum DEGIL, SADECE lider degistirebilir (bkz.
  // onSetMicOpenToAll/RoomScreen.tsx setRoomMicLock -> "voice:hostMicOpen").
  micOpenToAll: boolean;
  onSetMicOpenToAll: (open: boolean) => void;
  onLeaveVoice: () => void;
  // Sesli sohbetteki diger katilimcilarin sesi (mikrofon/telefon ikonlari
  // arasindaki cubuk).
  voiceVolume: number;
  onVoiceVolumeChange: (v: number) => void;
  // Surukleme SIRASINDA ses aninda degissin diye (ekrani yeniden cizdirmez).
  onVoiceVolumeLive?: (v: number) => void;
  // Su an izlenen videonun/medyanin sesi - ayri bir cubuk (bkz. RoomScreen.tsx).
  videoVolume: number;
  onVideoVolumeChange: (v: number) => void;
  // Surukleme SIRASINDA ses aninda degissin diye (ekrani yeniden cizdirmez).
  onVideoVolumeLive?: (v: number) => void;
  // Panel videonun ALT KENARINDA baslasin diye (bkz. RoomScreen.tsx
  // topBarHeight + videoNaturalHeight) - video gizlendiginde (videoHidden)
  // bu deger topBarHeight'a duser, panel en yukari kadar cikar.
  topOffset: number;
  // Icerigin boyu HER ZAMAN video gorunurkenki (yarim) kutuya gore
  // hesaplanir: video gizliyken kutu tam ekran acilsa da icerik uzamaz.
  // Verilmezse topOffset kullanilir.
  layoutTopOffset?: number;
  // Panelin "tam ekran" durdugu sabit deger (= topBarHeight, video gizliyse
  // zaten topOffset ile AYNI) - video GORUNURKEN kullanici tutamaci yukari
  // suruklerse panel bu degere kadar genisler (bkz. asagidaki
  // manuallyExpanded/dragPanResponder).
  fullTopOffset: number;
}

// Kaydirici tam sola cekilince dokunma hassasiyeti yuzunden TAM 0 yerine
// 0.00x gibi degerler de gelebiliyor - ikon degisimini "kapali" GORUNEN her
// durumda tetiklemek icin kucuk bir esik kullaniyoruz.
const VOLUME_MUTE_THRESHOLD = 0.02;

// Iki anahtarin yazisi, ustlerindeki "MİKROFON AÇIK" yazisinin M harfiyle
// AYNI hizada baslasin diye soldaki bosluk (olculerek bulundu).
const TOGGLE_LABEL_INDENT = 14.67;

// Metinler Kesif ekranindaki bolum basliklariyla AYNI (kullanici istegi).
function getPrivacyOptions(t: (key: string) => string): { key: PrivacyLevel; icon: IconName; label: string }[] {
  return [
    { key: "open", icon: "worldOpen", label: upper(t("discover.sectionOpen")) },
    { key: "nearby", icon: "radar", label: upper(t("discover.sectionNearby")) },
    { key: "friends", icon: "friendsUsers", label: upper(t("discover.sectionFriends")) },
    { key: "invite", icon: "inviteKey", label: upper(t("discover.sectionInvited")) },
  ];
}


function getPlaybackOptions(t: (key: string) => string): { key: PlaybackMode; icon: IconName; label: string }[] {
  return [
    { key: "leader", icon: "crown", label: t("roomSettings.playbackLeader") },
    { key: "playOnly", icon: "playOnlyControl", label: t("roomSettings.playbackPlayOnly") },
    { key: "autoplay", icon: "autoplayQueue", label: t("roomSettings.playbackAutoplay") },
    { key: "vote", icon: "voteBox", label: t("roomSettings.playbackVote") },
  ];
}


export interface RoomSettingsBodyProps {
  isHost: boolean;
  // Mikrofon iznini degistirebilir mi (kurucu VE liderler). Verilmezse isHost.
  canManageMic?: boolean;
  privacy: PrivacyLevel;
  playbackMode: PlaybackMode;
  autoTranslateChat: boolean;
  hideAdultContent: boolean;
  onChangePrivacy: (p: PrivacyLevel) => void;
  onChangePlaybackMode: (m: PlaybackMode) => void;
  onToggleAutoTranslate: (v: boolean) => void;
  onToggleHideAdultContent: (v: boolean) => void;
  micOpenToAll: boolean;
  onSetMicOpenToAll: (open: boolean) => void;
  voiceVolume: number;
  onVoiceVolumeChange: (v: number) => void;
  // Surukleme SIRASINDA ses aninda degissin diye (ekrani yeniden cizdirmez).
  onVoiceVolumeLive?: (v: number) => void;
  videoVolume: number;
  onVideoVolumeChange: (v: number) => void;
  // Surukleme SIRASINDA ses aninda degissin diye (ekrani yeniden cizdirmez).
  onVideoVolumeLive?: (v: number) => void;
  /** Icerigin altinda BOS kalan yukseklik (odadaki panel olcup verir). Bu
   * bosluk bolum aralarina ve ses cubuklarinin boyuna dagitilir - boylece
   * icerik her telefonda kutuyu en alta kadar doldurur. */
  extraSpace?: number;
}

/** Panelin ICERIGI (gizlilik / kontrol / genel + ses cubuklari + iki
 * anahtar). Ayri bir bilesen, cunku AYNI icerik iki yerde kullaniliyor:
 * odadaki panel (asagidaki RoomSettingsSheet) ve Ayarlar > Oda Ayarlari
 * (bkz. RoomDefaultsScreen.tsx) - ikisi BIREBIR ayni gorunsun diye. */
export function RoomSettingsBody({
  isHost,
  canManageMic,
  privacy,
  playbackMode,
  autoTranslateChat,
  hideAdultContent,
  onChangePrivacy,
  onChangePlaybackMode,
  onToggleAutoTranslate,
  onToggleHideAdultContent,
  micOpenToAll,
  onSetMicOpenToAll,
  voiceVolume,
  onVoiceVolumeChange,
  onVoiceVolumeLive,
  videoVolume,
  onVideoVolumeChange,
  onVideoVolumeLive,
  extraSpace = 0,
}: RoomSettingsBodyProps) {
  const { t } = useTranslation();
  // Fazla yuksekligin yarisi ses cubuklarina (en fazla +220), kalani iki
  // bolum arasina esit olarak gider.
  const barExtra = Math.min(220, Math.max(0, extraSpace) * 0.5);
  const sectionGap = (Math.max(0, extraSpace) - barExtra) / 2;
  const barHeight = 200 + barExtra;
  // Ikon satiri, ustundeki baslik ile altindaki baslik arasinda TAM ortada
  // dursun: bosluk ust ve alta esit bolunur (toplam yukseklik degismez).
  const centeredRow = { marginTop: sectionGap / 2 + scalePx(4), marginBottom: sectionGap / 2 - scalePx(4) };
  const PRIVACY_OPTIONS = getPrivacyOptions(t);
  const PLAYBACK_OPTIONS = getPlaybackOptions(t);
  const micOpen = micOpenToAll;
  return (
    <>
      <Text style={styles.header}>{i18n.t("viewer.privacyHeader")}</Text>

      {/* Deneme: Erişim kutusu (başlık satırı) gizlendi, seçenekler sürekli açık duruyor. */}
      {true && (
        <View style={[styles.optionsRow, centeredRow]}>
          {PRIVACY_OPTIONS.map((opt) => (
            <TouchableOpacity
              key={opt.key}
              style={styles.optionItem}
              onPress={() => {
                onChangePrivacy(opt.key);
              }}
            >
              <Icon name={opt.icon} size={28} color={opt.key === privacy ? theme.text : theme.textMuted} />
              <Text style={[styles.optionLabel, opt.key !== privacy && { color: theme.textMuted }]}>{opt.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Deneme: Kontrol kutusu (başlık satırı) gizlendi, seçenekler sürekli açık duruyor. */}
      <Text style={styles.header}>KONTROL</Text>
      {true && (
        <View style={[styles.optionsRow, centeredRow]}>
          {PLAYBACK_OPTIONS.map((opt) => (
            <TouchableOpacity
              key={opt.key}
              style={styles.optionItem}
              onPress={() => {
                onChangePlaybackMode(opt.key);
              }}
            >
              <Icon name={opt.icon} size={28} color={opt.key === playbackMode ? theme.text : theme.textMuted} />
              <Text style={[styles.optionLabel, opt.key !== playbackMode && { color: theme.textMuted }]}>{opt.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Buradaki mikrofon butonu KISISEL degil, ODA GENELI bir anahtar -
          sadece lider basabilir (bkz. handleMicPress -> voice:hostMicOpen):
          lider kapatinca kendi mikrofonu DISINDAKI acik mikrofonlar
          otomatik susturulur, lider acinca herkes kendi mikrofonunu
          acma IZNINE kavusur (fiziksel olarak baskasinin cihazindaki
          mikrofonu ONAYI olmadan dogrudan acmak mumkun degil). Katilimcilarin
          KENDI mikrofonunu acip kapatmasi icin ayri (VideoControlsOverlay'deki)
          kisisel mikrofon butonu var. */}
      {/* Deneme: Sohbet kutusu (başlık satırı) gizlendi, seçenekler sürekli açık duruyor. */}
      <Text style={styles.header}>GENEL</Text>
      {true && (
        <View style={[styles.optionsRow, { marginTop: scalePx(5) }]}>
          <View style={styles.optionItem} />
          <View style={styles.optionItem} />
          <TouchableOpacity
            style={styles.optionItem}
            disabled={!(canManageMic ?? isHost)}
            onPress={() => {
              if (!micOpen) onSetMicOpenToAll(true);
            }}
          >
            <Icon name="mic" size={28} color={micOpen ? theme.text : theme.textMuted} />
            <Text style={[styles.optionLabel, !micOpen && { color: theme.textMuted }]}>{t("roomSettings.micOnOptionLabel")}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.optionItem}
            disabled={!(canManageMic ?? isHost)}
            onPress={() => {
              if (micOpen) onSetMicOpenToAll(false);
            }}
          >
            <Icon name="micOff" size={28} color={!micOpen ? theme.text : theme.textMuted} />
            <Text style={[styles.optionLabel, micOpen && { color: theme.textMuted }]}>{t("roomSettings.micOffOptionLabel")}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Deneme: ses çubukları yatay kaydırıcı yerine dikey hap (kapsül). */}
      <View style={styles.verticalVolumeRow}>
        <View style={styles.verticalVolumeItem}>
          <VerticalVolumeBar
            height={barHeight}
            value={voiceVolume}
            onValueChange={onVoiceVolumeChange}
            onLiveChange={onVoiceVolumeLive}
            icon={voiceVolume <= VOLUME_MUTE_THRESHOLD ? "phoneOff" : "phoneDevice"}
            muted={voiceVolume <= VOLUME_MUTE_THRESHOLD}
          />
          <Text style={styles.volumeLabel} numberOfLines={2}>{twoLineLabel(t("roomSettings.voiceVolumeLabel"))}</Text>
        </View>
        <View style={styles.verticalVolumeItem}>
          <VerticalVolumeBar
            height={barHeight}
            value={videoVolume}
            onValueChange={onVideoVolumeChange}
            onLiveChange={onVideoVolumeLive}
            icon={videoVolume <= VOLUME_MUTE_THRESHOLD ? "sesKapali1" : "sesAcik1"}
            muted={videoVolume <= VOLUME_MUTE_THRESHOLD}
          />
          <Text style={styles.volumeLabel} numberOfLines={2}>{twoLineLabel(t("roomSettings.videoVolumeLabel"))}</Text>
        </View>
        {/* Deneme: iki toggle küçültülüp ses çubuklarının yanına sıkıştırıldı. */}
        <View style={[styles.compactToggles, { marginTop: scalePx(70) }]}>
          <View style={[styles.compactToggleRow, { marginTop: scalePx(10) }]}>
            <View style={[styles.compactToggleIcon, { width: scalePx(TOGGLE_LABEL_INDENT) }]} />
            <Text
              style={[styles.compactToggleLabel, !autoTranslateChat && { color: theme.textMuted }]}
              numberOfLines={2}
            >
              {upper(t("roomSettings.autoTranslateLabel"))}
            </Text>
            <View style={styles.compactToggleSwitch}>
              <Toggle value={autoTranslateChat} onValueChange={onToggleAutoTranslate} />
            </View>
          </View>
          <View style={[styles.compactToggleRow, { marginTop: scalePx(5) }]}>
            <View style={[styles.compactToggleIcon, { width: scalePx(TOGGLE_LABEL_INDENT) }]} />
            <Text
              style={[styles.compactToggleLabel, !hideAdultContent && { color: theme.textMuted }]}
              numberOfLines={2}
            >
              {upper(t("roomSettings.hideAdultLabel"))}
            </Text>
            <View style={styles.compactToggleSwitch}>
              <Toggle value={hideAdultContent} onValueChange={onToggleHideAdultContent} />
            </View>
          </View>
        </View>
      </View>
    </>
  );
}

// Kutu suruklenirken govde yeniden cizilmesin (sadece kutunun konumu degisir).
const RoomSettingsBodyMemo = React.memo(RoomSettingsBody);

/** Rave'deki oda ici Ayarlar ekranina benzer panel - GIZLILIK/PLAYBACK
 * satirlarina basinca 4 secenek yatay olarak acilir (sadece lider
 * degistirebilir, misafirler sadece mevcut degeri gorur). */
export default function RoomSettingsSheet({
  visible,
  onClose,
  isHost,
  canManageMic,
  privacy,
  playbackMode,
  autoTranslateChat,
  isAdult,
  hideAdultContent,
  onChangePrivacy,
  onChangePlaybackMode,
  onToggleAutoTranslate,
  onToggleAdult,
  onToggleHideAdultContent,
  micOpenToAll,
  onSetMicOpenToAll,
  onLeaveVoice,
  voiceVolume,
  onVoiceVolumeChange,
  onVoiceVolumeLive,
  videoVolume,
  onVideoVolumeChange,
  onVideoVolumeLive,
  topOffset,
  layoutTopOffset,
  fullTopOffset,
}: Props) {
  const insets = useSafeAreaInsets();
  // Kutunun alt kenari: pencere yuksekligi yerine bu pencerenin (Modal) GERCEK
  // olculen yuksekligi - Android'de pencere yuksekligi alt/ust cubuklari her
  // zaman saymadigi icin kutu en alta inmiyordu.
  const { height: windowHeight } = useWindowDimensions();
  const [modalHeight, setModalHeight] = useState<number | null>(null);
  // Icerigi kutuya yaymak icin: kullanilabilir yukseklik - icerigin dogal boyu.
  // bodyChrome = kutunun icerik DISINDAKI sabit kismi (tutamac + bosluklar).
  // Icerik, kutu TAM acilsa bile YARIM haldeki boyunda kalir (buyumez):
  // kullanilabilir yukseklik her zaman yarim hale gore hesaplanir.
  const [bodyChrome, setBodyChrome] = useState<number | null>(null);
  const [bodyNatural, setBodyNatural] = useState<number | null>(null);
  const halfSheetHeight = Math.max(0, (modalHeight ?? windowHeight) - (layoutTopOffset ?? topOffset));
  const extraSpace = bodyChrome != null && bodyNatural != null ? Math.max(0, Math.floor(halfSheetHeight - bodyChrome - bodyNatural)) : 0;

  // Video gorunurken (topOffset > fullTopOffset, yani "yarim ekran" tabani)
  // kullanici tutamaci yukari/asagi surukleyerek paneli tam ekrana
  // genisletebilir/geri daraltabilir - video gizliyse (topOffset zaten
  // fullTopOffset'e esit) bunun bir etkisi olmaz, panel HER ZAMAN tam kalir.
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
  // Suruklemenin HEMEN ardindan web'de dogan "click" olayi (RN-web'in
  // Pressability'si PanResponder ile ayni anda tetiklenince) arka plandaki
  // TouchableOpacity'nin onPress'ine (onClose) kadar sizip paneli
  // KAPATABILIYOR - bu bayrak o tek tikı yutmak icin (bkz. backdrop onPress).
  const isDraggingHandleRef = useRef(false);
  // onPanResponderRelease ve onPanResponderTerminate'in ikisi de ayni
  // (evt, gestureState) imzasina sahip - hangisi tetiklenirse tetiklensin
  // ayni dy esigine gore karar veriyoruz.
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
          {/* Hap şeklinde sürükleme tutamacı - yukarı çekince tam ekrana
              genişler, aşağı itince yarım ekrana döner (bkz. yukarıdaki
              manuallyExpanded/dragPanResponder). */}
          <View style={styles.dragHandleArea} hitSlop={{ bottom: scalePx(14) }} {...dragPanResponder.panHandlers}>
            <View style={styles.dragHandle} />
          </View>
          <ScrollView
            showsVerticalScrollIndicator={false}
            onLayout={(e) => {
              // Suruklenirken olcme: kutunun boyu o an degisiyor.
              if (dragTop != null) return;
              const sheetHeight = Math.max(0, (modalHeight ?? windowHeight) - restTopOffset);
              const chrome = Math.round(sheetHeight - e.nativeEvent.layout.height);
              setBodyChrome((prev) => (prev != null && Math.abs(prev - chrome) < 2 ? prev : chrome));
            }}
          >
            <View
              onLayout={(e) => {
                // Dogal (bosluk eklenmemis) icerik yuksekligi = olculen - eklenen.
                const natural = Math.round(e.nativeEvent.layout.height - extraSpace);
                setBodyNatural((prev) => (prev != null && Math.abs(prev - natural) < 2 ? prev : natural));
              }}
            >
            <RoomSettingsBodyMemo
              extraSpace={extraSpace}
              isHost={isHost}
              canManageMic={canManageMic}
              privacy={privacy}
              playbackMode={playbackMode}
              autoTranslateChat={autoTranslateChat}
              hideAdultContent={hideAdultContent}
              onChangePrivacy={onChangePrivacy}
              onChangePlaybackMode={onChangePlaybackMode}
              onToggleAutoTranslate={onToggleAutoTranslate}
              onToggleHideAdultContent={onToggleHideAdultContent}
              micOpenToAll={micOpenToAll}
              onSetMicOpenToAll={onSetMicOpenToAll}
              voiceVolume={voiceVolume}
              onVoiceVolumeChange={onVoiceVolumeChange}
              onVoiceVolumeLive={onVoiceVolumeLive}
              videoVolume={videoVolume}
              onVideoVolumeChange={onVideoVolumeChange}
              onVideoVolumeLive={onVideoVolumeLive}
            />
            </View>
          </ScrollView>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

// Ses yazilari HER ZAMAN iki satir: ustte "SOHBET" / "VIDEO", altta "SESI"
// (kullanici istegi - iki yazi ayni bicimde dursun). Son bosluktan bolunur.
function twoLineLabel(label: string): string {
  const i = label.trim().lastIndexOf(" ");
  return i < 0 ? label : label.slice(0, i) + "\n" + label.slice(i + 1);
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "transparent" },
  // Panel artik sabit bir yuzde yukseklik yerine, videonun ALT KENARINDAN
  // (topOffset, inline style ile verilir) ekranin gercek altina kadar
  // uzaniyor - koseler de video ile ayni hizada SIVRI (yuvarlatma yok).
  sheet: {
    position: "absolute",
    top: 0,
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    backgroundColor: "#122238",
    paddingTop: 14,
    paddingBottom: 14,
  },
  // Tutamacin GORSEL boyutundan daha genis bir dokunma alani - yukari/asagi
  // surukleme (bkz. dragPanResponder) parmagin tam o 5px'lik cizgiye
  // denk gelmesini beklemesin diye.
  dragHandleArea: {
    paddingVertical: 7,
    marginBottom: 2,
    marginTop: -14,
  },
  // Panelin en üstünde, hap şeklinde bir sürükleme tutamacı.
  dragHandle: {
    alignSelf: "center",
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  // DIKKAT: yatay padding artik "sheet"te DEGIL, her satirin KENDI
  // stilinde - boylece asagidaki ayirici cizgiler (borderTopWidth) sheet'in
  // TAM kenarina kadar uzaniyor, sadece icerik (yazi/ikon) ortalanmis kaliyor.
  header: { color: "#FFFFFF", fontSize: 12, fontWeight: "700", letterSpacing: 1, marginBottom: 8, paddingHorizontal: 20, paddingLeft: 34 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 20,
    gap: 10,
  },
  rowText: { flex: 1 },
  rowLabel: { color: theme.text, fontSize: 17, fontWeight: "700" },
  rowDesc: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
  rowValue: { alignItems: "center", width: 70, gap: 4 },
  rowValueLabel: { color: theme.textMuted, fontSize: 9, fontWeight: "700", textAlign: "center" },
  optionsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  // 78: "YAKINDAKİLER" tek kelime oldugu icin alt satira bolunmeden sigsin.
  optionItem: { alignItems: "center", width: 78, gap: 6 },
  optionItemDisabled: { opacity: 0.4 },
  optionLabel: { color: theme.text, fontSize: 9, fontWeight: "700", textAlign: "center" },
  volumeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 16,
    paddingHorizontal: 20,
  },
  volumeRowNoTopBorder: { paddingTop: 0 },
  volumeLabel: {
    color: theme.textMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
    textAlign: "center",
    // Yazi cubugun altinda ORTALI durur. Eskiden iki yandan 20 px dolgu
    // vardi; 70 px'lik kutuda yaziya 30 px kaliyor, yazi harf harf
    // kiriliyor ve iki yazi farkli satir sayisina dustugu icin cubuklar
    // da birbirine gore kayiyordu. Yukseklik sabit (2 satir).
    lineHeight: 14,
    height: 28,
    width: 88,
  },
  volumeSlider: { flex: 1 },
  verticalVolumeRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "flex-start",
    gap: 20,
    paddingHorizontal: 20,
    paddingTop: 4,
    marginTop: -81,
  },
  verticalVolumeItem: { alignItems: "center", gap: 10, width: 70 },
  translateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 16,
    paddingHorizontal: 20,
  },
  translateLabelRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  translateLabel: { color: theme.text, fontSize: 14, fontWeight: "600" },
  // Deneme: "Sohbeti otomatik çevir" / "Yetişkin içeriğini gizle" küçültülüp
  // ses çubuklarının yanındaki boş alana sıkıştırıldı.
  compactToggles: { flex: 1, minWidth: 0, gap: 12, justifyContent: "flex-start", alignSelf: "flex-start", marginTop: 65 },
  compactToggleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  compactToggleIcon: { marginLeft: -5 },
  compactToggleLabel: {
    flex: 1,
    minWidth: 0,
    color: theme.text,
    fontSize: 9,
    fontWeight: "700",
  },
  compactToggleSwitch: { transform: [{ scale: 0.6 }] },
});

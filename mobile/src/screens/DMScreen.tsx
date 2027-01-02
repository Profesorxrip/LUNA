import DragToCloseSheet from "../components/DragToCloseSheet";
import AnimatedEmoji from "../components/AnimatedEmoji";
import GifFromVideoSheet from "../components/GifFromVideoSheet";
import { useVoiceSegments } from "../hooks/useVoiceSegments";
import BackIcon from "../components/BackIcon";
import { s as scalePx } from "../utils/screenScale";
import { useMessageBarBottomPad } from "../hooks/useMessageBarBottomPad";
import LiveRecordWave, { RECORD_WAVE_KEEP } from "../components/LiveRecordWave";
import UploadIndicator from "../components/UploadIndicator";
import { setUploadProgress as setMsgUploadProgress, clearUploadProgress, isUploadCancelled, subscribeUploadCancel, cancelUpload } from "../utils/uploadProgress";
import { useAndroidBack } from "../utils/androidBack";
import { a11y } from "../utils/a11y";
import { st } from "../utils/safeTop";
import { openReport } from "../components/ReportSheet";
import { randomFileToken } from "../utils/randomFileToken";
import React, { useEffect, useRef, useState } from "react";
import { registerBottomBar } from "../utils/bottomBarAnchor";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Animated,
  PanResponder,
  Keyboard,
  Linking,
} from "react-native";
import Spinner from "../components/Spinner";
import { RotateCw, Square } from "../scaled/lucide";
import { uploadChatImage, uploadChatFile } from "../utils/chatImageUpload";
import { withOnceSeconds } from "../utils/viewOnce";
import QuickReactionBar from "../components/QuickReactionBar";
import { LinearGradient } from "expo-linear-gradient";
import ChatWallpaper from "../components/ChatWallpaper";
import { useOlderMessages } from "../utils/olderMessages";
import Svg, { Path } from "../scaled/svg";
import { MaterialCommunityIcons, MaterialIcons, Ionicons, SimpleLineIcons, FontAwesome6 } from "@expo/vector-icons";
import { LockClosedIcon } from "../scaled/heroOutline";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import { useAudioRecorder, useAudioRecorderState, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } from "expo-audio";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Image as ImageIcon, CircleArrowDown, MoreVertical, Phone, Laugh, Paperclip, Smile, Camera, Send, MapPin, FileText as FileTextIcon, Trash2, Search, Clock, Bell, BellOff, TriangleAlert, X, Copy, Pin, PinOff, ChevronUp, Pause, Play, BarChart2, Music, User as UserIcon, Pencil } from "../scaled/lucide";
import { useJumpToBottom } from "../utils/jumpToBottom";
import { useDraft, dmDraftKey } from "../utils/draft";
import LinkPreviewCard from "../components/LinkPreviewCard";
import ChatJumpButton from "../components/ChatJumpButton";
import * as Clipboard from "expo-clipboard";
import { theme } from "../theme";
import { useTranslation } from "react-i18next";
import { onReconnected } from "../services/connection";
import { getSocket, DMMessage, DMReply, DMPinnedMessage } from "../services/socket";
import { supabase } from "../services/supabase";
import Icon from "../components/Icon";
import { VoiceOnceRingIcon, VoiceOnceFilledIcon, VideoLineIcon } from "../components/CustomIcons";
import ReplyPreviewContent from "../components/ReplyPreviewContent";
import { showAlert } from "../components/CustomAlert";
import LoadingView from "../components/LoadingView";
import SendMediaSheet from "../components/SendMediaSheet";
import SendVideoSheet from "../components/SendVideoSheet";
import GalleryPickerModal, { type GalleryPickedAsset } from "../components/GalleryPickerModal";
import LocationPickerModal, { type PickedLocation } from "../components/LocationPickerModal";
import FilePreviewModal from "../components/FilePreviewModal";
import { getRecentFiles, addRecentFile, type PickedFileAsset, type RecentFileEntry } from "../utils/recentFiles";
import { getRecentMusic, addRecentMusic } from "../utils/recentMusic";
import CameraFilmstrip, { type FilmstripPickedAsset } from "../components/CameraFilmstrip";
import { uriToArrayBuffer } from "../utils/uriToArrayBuffer";
import { uploadWithProgress } from "../utils/uploadWithProgress";
import { dayKey, formatDayLabel, formatLastSeen, formatMessageTime } from "../utils/time";
import ChatInfoPill from "../components/ChatInfoPill";
import ChatTypingBubble from "../components/ChatTypingBubble";
import { useTypingEmitter, useTypingUsers } from "../utils/typing";

import { upper } from "../utils/upper";
import { splitLinks, isEmojiOnly, isEmojiRun } from "../utils/messageText";
import { formatDuration } from "../utils/format";
import ChatImageBubble from "../components/ChatImageBubble";
import PhotoGridBubble from "../components/PhotoGridBubble";
import VideoMessageBubble from "../components/VideoMessageBubble";
import PhotoViewerModal from "../components/PhotoViewerModal";
import VideoViewerModal from "../components/VideoViewerModal";
import VoiceMessageBubble from "../components/VoiceMessageBubble";
import LocationMessageBubble from "../components/LocationMessageBubble";
import FileMessageBubble from "../components/FileMessageBubble";
import ContactMessageBubble from "../components/ContactMessageBubble";
import PollComposerModal from "../components/PollComposerModal";
import EmojiKeyboardPanel, { PANEL_HEIGHT as EMOJI_PANEL_BASE_HEIGHT } from "../components/EmojiKeyboardPanel";
import { getCustomStickers, addCustomSticker, CustomSticker } from "../utils/customStickers";
import { getCustomGifs, addCustomGif, CustomGif, gifUploadInfo, GIF_MAX_VIDEO_SECONDS } from "../utils/customGifs";
import { videoToGif } from "../utils/videoToGif";
import PollMessageBubble from "../components/PollMessageBubble";
import MusicMessageBubble from "../components/MusicMessageBubble";
import StickerMessageBubble from "../components/StickerMessageBubble";
import ReactionDetailsSheet from "../components/ReactionDetailsSheet";
import GifMessageBubble from "../components/GifMessageBubble";
import CallMessageBubble from "../components/CallMessageBubble";
import FriendsScreen, { splitForwardTargets } from "./FriendsScreen";
import { toInAppLink } from "../utils/profileLink";
import { richNodes, emojiNodes } from "../components/RichText";
import Avatar from "../components/Avatar";

function formatRecordingTime(ms: number): string {
  const totalSec = Math.floor(Math.max(0, ms) / 1000);
  const mm = Math.floor(totalSec / 60);
  const ss = totalSec % 60;
  return `${mm}:${ss.toString().padStart(2, "0")}`;
}

// Toplu secimle art arda gonderilen fotograflar sunucuya/diziye hala AYRI
// birer mesaj olarak dusuyor (bkz. sendPickedImage) - sadece GORUNUMDE tek
// bir izgara balonuna toplanabilsinler diye "duz fotograf" sayilan ardisik
// mesajlar burada gruplanir (ayni gonderen, sesli/konum/dosya DEGIL, medyasi
// var).
function isPlainPhotoMessage(m: DMMessage): boolean {
  return m.kind !== "voice" && m.kind !== "location" && m.kind !== "file" && m.kind !== "video" && m.kind !== "sticker" && !!m.mediaUrl;
}

type DMDisplayItem = { type: "single"; message: DMMessage } | { type: "photoGroup"; id: string; fromUserId: string; createdAt: number; photos: DMMessage[] };

function groupConsecutivePhotos(list: DMMessage[]): DMDisplayItem[] {
  const result: DMDisplayItem[] = [];
  let i = 0;
  while (i < list.length) {
    const m = list[i];
    if (isPlainPhotoMessage(m)) {
      let j = i + 1;
      while (j < list.length && isPlainPhotoMessage(list[j]) && list[j].fromUserId === m.fromUserId) {
        const hasRealCaption = !!list[j].text && list[j].text !== "📷 Fotoğraf";
        j++;
        if (hasRealCaption) break;
      }
      const run = list.slice(i, j);
      if (run.length > 1) {
        const last = run[run.length - 1];
        result.push({ type: "photoGroup", id: `${m.id}-group`, fromUserId: m.fromUserId, createdAt: last.createdAt, photos: run });
        i = j;
        continue;
      }
    }
    result.push({ type: "single", message: m });
    i++;
  }
  return result;
}

function getExpiryOptions(t: (key: string) => string): { label: string; ms: number | null }[] {
  return [
    { label: t("dm.expiryOff"), ms: null },
    { label: t("dm.expiry1Hour"), ms: 60 * 60 * 1000 },
    { label: t("dm.expiry1Day"), ms: 24 * 60 * 60 * 1000 },
    { label: t("dm.expiry1Week"), ms: 7 * 24 * 60 * 60 * 1000 },
  ];
}

export interface DMPeer {
  userId: string;
  name: string;
  handle?: string;
  // Sohbet listesinden acilirken o andaki okunmamis mesaj sayisi.
  unreadCount?: number;
}

export interface DmInfoOpenParams {
  peerAvatarUrl: string | null;
  muted: boolean;
  mediaMessages: DMMessage[];
  // Ataç ikonunun actigi "Dosyalar" sekmesi icin - foto DISINDAKI
  // (sesli mesaj/konum/genel dosya) mesajlar. mediaMessages'tan AYRI
  // tutuluyor cunku DmInfoScreen'in iki sekmesi ayri listeler.
  fileMessages: DMMessage[];
  // "Dosyalar" satirindaki "Sohbette Göster" ikonu icin - DMScreen'in
  // KENDI scrollToMessage'ini tasir (bkz. asagidaki fonksiyon).
  onShowInChat: (messageId: string) => void;
  onToggleMute: () => void;
}

interface Props {
  peer: DMPeer;
  onBack: () => void;
  onOpenInfo?: (info: DmInfoOpenParams) => void;
  // Ustteki telefon ikonuna basilinca - GERCEK sesli arama baslatmak icin
  // (bkz. useCallEngine.ts) peer'in avatarini (asagida zaten fetch'lenmis
  // olan peerAvatarUrl state'i) de iletiyoruz, cagiran taraf tekrar
  // sorgulamak zorunda kalmasin diye.
  onStartVoiceCall?: (peerAvatarUrl: string | null) => void;
  // Basliktaki kamera tusu: dogrudan GORUNTULU arama baslatir (WhatsApp'taki
  // gibi sesli ve goruntulu arama icin iki ayri tus var).
  onStartVideoCall?: (peerAvatarUrl: string | null) => void;
}

const ACCENT = "#0EA5E9";
// Kullanicinin istegi: kendi mesaj balonumun rengi orijinal canli mavinin
// (ACCENT) biraz matlastirilmis/dusuk doygunluklu hali - diger yerlerde
// (tikler, saat, basliktaki vurgu rengi) hala ACCENT kullanilmaya devam
// ediyor, sadece balonun kendisi matlasiyor.
const BUBBLE_MINE_COLOR = "#2E799E";
// Oda sohbetindeki (RoomScreen.tsx) kaydirarak yanitlama ile AYNI esikler.
const REPLY_SWIPE_TRIGGER = 48;
const REPLY_SWIPE_MAX = 64;
// Artik App.tsx'teki paylasilan AppBackground (degrade) arkada duruyor.
const BG = "transparent";
const TEXT = "#F5F0E6";
const MUTED = "#9A8F80";

// WhatsApp'taki gibi balonun kosesinden fiskiran, yumusak egrili kuyruk -
// keskin kirik cizgili ucgen yerine tek bir bezier egrisiyle ciziliyor.
// "mine": sag-ust kosede, disariya dogru; "theirs": ayna simetrisiyle sol-ust.
function BubbleTail({ color, mine }: { color: string; mine: boolean }) {
  // Ust kenar TAMAMEN YATAY/DUZ (balonun ust kenariyla ayni hizada, x
  // ekseninde duz bir cizgi) - kullanicinin istedigi "duz ust kisim".
  // Sadece disariya fiskiran uc (B) ve alta balonun yan kenarina birlesen
  // kose (C) hafifce yuvarlatilmis; govde 1 birim balonun uzerine
  // bindirilip (bkz. bubbleTailSvgMine/Theirs) centik/bosluk engelleniyor.
  const d = mine
    ? "M0,0 L5.2,0 Q7,0 6.093,1.556 L0.605,10.963 Q0,12 0,10.8 L0,0 Z"
    : "M7,0 L1.8,0 Q0,0 0.907,1.556 L6.395,10.963 Q7,12 7,10.8 L7,0 Z";
  return (
    <Svg
      width={7}
      height={12}
      viewBox="0 0 7 12"
      style={[styles.bubbleTailSvg, mine ? styles.bubbleTailSvgMine : styles.bubbleTailSvgTheirs]}
    >
      <Path d={d} fill={color} />
    </Svg>
  );
}

interface DMBubbleRowProps {
  // Basili tutunca acilan "kim ne tepki verdi" paneli icin (bkz.
  // ReactionDetailsSheet.tsx - oda ekraniyla AYNI bilesen).
  reactionGroups: { emoji: string; reactors: { fromName: string; fromAvatarUrl?: string | null }[] }[];
  item: DMMessage;
  isMine: boolean;
  groupedWithPrev: boolean;
  seen: boolean;
  onTap: () => void;
  onReply: () => void;
  onReport: () => void;
  // Foto izleyicideki "Sohbette Göster" icin - bkz. asagidaki
  // PhotoViewerModal/VideoViewerModal/ChatImageBubble/VideoMessageBubble
  // onShowInChat kullanimi.
  onShowInChat?: () => void;
  // Yanitla'dan (kaydirma hareketi onReply'i DOGRUDAN cagirir) AYRI - basili
  // tutunca Yanitla/Kopyala/Sabitle/Ilet/Sil secenekli menuyu acar.
  onLongPress: () => void;
  // Tek-gorunumluk sesli mesaj ilk kez dinlenmesi BITINCE cagirilir - bkz.
  // asagidaki VoiceMessageBubble onPlay/viewOnceUnplayed kullanimi.
  onConsumeVoiceOnce?: (messageId: string) => void;
  // Tek-gorunumluk foto/video/gif ilk kez TAM EKRAN acildiginda cagirilir -
  // bkz. asagidaki openViewOnceMedia kullanimi.
  onConsumeMediaOnce?: (messageId: string) => void;
  // Anket balonunda bir secenege dokununca (bkz. asagidaki PollMessageBubble
  // onVote kullanimi) - DMScreen.tsx votePoll'a yonlendirir.
  onVotePoll?: (messageId: string, optionIndex: number) => void;
}

// Oda sohbetindeki (RoomScreen.tsx -> ChatBubbleRow) ile AYNI mantik: kendi
// mesajimizi SAGDAN SOLA, karsidakinin mesajini SOLDAN SAGA kaydirinca
// yanitlama (reply) tetikleniyor. Satir translateX ile kaydirilirken
// kenarda bir "reply" ikonu belirip bosalan tarafi gosteriyor.
// Tepki rozetleri balonun altinda yan yana durur. Kisa mesajda (tek harf
// gibi) balon rozetlerden dar kaldigi icin rozetler disari tasiyordu;
// balona, rozetlerin sigacagi kadar en az genislik verilir.
function reactionMinWidth(count: number): number {
  return count > 0 ? 16 + count * 31 + (count - 1) * 2 : 0;
}

// Yuklenemeyen fotografa dokununca yeniden denemek icin: ekran kendi
// islevini buraya baglar (balon satiri ayri bir bilesen).
let retryLocalUpload: (localId: string) => void = () => {};

function DMBubbleRow({ reactionGroups, item, isMine, groupedWithPrev, seen, onTap, onReply, onReport, onShowInChat, onLongPress, onConsumeVoiceOnce, onConsumeMediaOnce, onVotePoll }: DMBubbleRowProps) {
  const { t, i18n } = useTranslation();
  const translateX = useRef(new Animated.Value(0)).current;
  // Sesli mesajin sure etiketi - VoiceMessageBubble artik kendi icinde cizmiyor,
  // gonderim saatiyle AYNI alt satirda gosterebilelim diye buraya tasindi.
  const [voiceTimeLabel, setVoiceTimeLabel] = useState("0:00");
  const [reactionSheetVisible, setReactionSheetVisible] = useState(false);
  // GroupChatScreen.tsx'teki AYNI mantik (bkz. orada GroupBubbleRow): tek-
  // gorunumluk foto/video HENUZ acilmadiysa sohbette GERCEK icerik hic
  // gosterilmez - sadece tur + "1" rozetli bir satir. Dokununca GERCEK
  // mediaUrl'i YEREL state'e (consumption sonrasi item.mediaUrl undefined
  // olsa bile) yakalayip tam ekran acar VE ayni anda tuketimi bildirir.
  const [viewOnceViewerUri, setViewOnceViewerUri] = useState<{ uri: string; kind: "photo" | "video"; caption?: string } | null>(null);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_evt, g) => {
        const raw = isMine ? Math.min(0, g.dx) : Math.max(0, g.dx);
        translateX.setValue(Math.max(-REPLY_SWIPE_MAX, Math.min(REPLY_SWIPE_MAX, raw)));
      },
      onPanResponderRelease: (_evt, g) => {
        const raw = isMine ? Math.min(0, g.dx) : Math.max(0, g.dx);
        if (Math.abs(raw) >= REPLY_SWIPE_TRIGGER) onReply();
        Animated.spring(translateX, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
      },
    })
  ).current;

  const replyHintOpacity = translateX.interpolate({
    inputRange: isMine ? [-REPLY_SWIPE_TRIGGER, 0] : [0, REPLY_SWIPE_TRIGGER],
    outputRange: isMine ? [1, 0] : [0, 1],
    extrapolate: "clamp",
  });

  // Kullanici: "O fotoğraf gibi video gibi mesaj balonunun içinde değil o
  // büyüklüklerde değil" - GIF, cikartmanin AKSINE sade bir "sticker" degil,
  // foto/video ile AYNI mesaj balonu (renk/dolgu/kuyruk) ve AYNI boyut
  // (280, borderRadius 8) icinde gosterilmeli - bkz. asagidaki bubble
  // stilleri ve GifMessageBubble.
  const isGifSticker = item.kind === "sticker" && !!item.stickerId?.startsWith("gif-");
  // GroupChatScreen.tsx'teki AYNI isimli degiskenler/mantik - bkz. orada.
  // Kullanici istegi: foto/video/gif ACILDIKTAN sonraki ikon+yazi GRI olsun.
  const mediaConsumedColor = "#9A9A9A";
  // Duz yazi mesaji (medya/kart/tek emoji DEGIL) - saat yazinin son
  // satirina oturur (bkz. metaInlineSpacer / metaRowInline).
  const isPlainText =
    !item.deletedForEveryone && !item.mediaUrl && (!item.kind || item.kind === "text") && !!item.text && !isEmojiOnly(item.text);
  // Saat (+ tik) kadar yer tutan gorunmez parca - yazinin sonuna eklenir.
  // Duz yazi mesajindaki ILK baglanti icin onizleme karti (bkz. LinkPreviewCard.tsx).
  const firstLinkUrl = isPlainText ? splitLinks(item.text).find((part) => part.url)?.url ?? null : null;
  // Duzenlenmis mesajda "düzenlendi" yazisi kadar da yer acilir.
  const editedLabel = item.editedAt && !item.deletedForEveryone ? t("chat.edited") : "";
  const metaSpacer =
    "\u00A0\u00A0\u00A0" +
    (editedLabel ? editedLabel + "\u00A0\u00A0" : "") +
    formatMessageTime(item.createdAt, i18n.language) +
    (isMine ? "\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0" : "");
  const hasReaction = !!(item.myReaction || item.peerReaction);
  const isViewOnceBadgeRow = !!item.viewOnce && (item.kind === "photo" || item.kind === "video" || isGifSticker);
  // Balonun fotograf/video/GIF balonu olup olmadigi (asagidaki bubblePhotoPad
  // kosuluyla AYNI) - sutun siniri bu balonlarda kaldirilir.
  const isPhotoBubble =
    !item.deletedForEveryone &&
    item.kind !== "voice" &&
    item.kind !== "location" &&
    item.kind !== "file" &&
    item.kind !== "poll" &&
    item.kind !== "contact" &&
    item.kind !== "music" &&
    item.kind !== "call" &&
    (item.kind !== "sticker" || isGifSticker) &&
    !!(item.mediaUrl || isGifSticker) &&
    !isViewOnceBadgeRow;
  const isVoiceConsumedBadgeRow = item.kind === "voice" && !!item.viewOnce && !!item.viewOnceConsumed;
  function openViewOnceMedia() {
    // Henuz gonderilmedi: acilmaz (yuklenemediyse dokunmak yeniden dener).
    if (item.uploadState) return;
    if (!item.mediaUrl) return;
    const caption = hasMediaCaption ? item.text : undefined;
    if (item.kind === "video") {
      setViewOnceViewerUri({ uri: item.mediaUrl, kind: "video", caption });
    } else if (item.kind === "photo" || isGifSticker) {
      setViewOnceViewerUri({ uri: item.mediaUrl, kind: "photo", caption });
    } else {
      return;
    }
    onConsumeMediaOnce?.(item.id);
  }

  // Kullanici: "medyanın altına gelen mesajlar ve mesaj süreleri çok yamuk
  // duruyor doğal mesajdaki gibi durmuyor" - bir alt yazi (caption) VARKEN
  // saatin GORSELIN uzerine (bkz. metaRowPhotoOverlay - position:absolute,
  // sadece caption'SIZ foto/video/GIF icin dogru) BINMESI, alt yaziyla AYNI
  // satira denk gelip "yamuk" gorunuyordu - caption varken saat normal
  // metaRow (duz akis, metnin ALTINDA, duz mesajdaki gibi) kullanmali.
  const hasMediaCaption =
    !item.deletedForEveryone &&
    item.kind !== "voice" &&
    item.kind !== "location" &&
    item.kind !== "music" &&
    item.kind !== "sticker" &&
    !!item.mediaUrl &&
    !!item.text &&
    item.text !== "📷 Fotoğraf" &&
    // Videonun yazisi da fotograftaki gibi balonun altinda gosterilir.
    item.text !== "🎥 Video" &&
    item.text !== "🎬 Video" &&
    !(item.kind === "file" && item.text === `📎 ${item.fileName}`);

  return (
    <Animated.View
      style={[
        styles.messageRow,
        isMine ? styles.messageRowMine : styles.messageRowTheirs,
        !groupedWithPrev && styles.messageRowNewGroup,
        { transform: [{ translateX }] },
      ]}
      {...pan.panHandlers}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.replyHint, isMine ? { right: scalePx(-26) } : { left: scalePx(-26) }, { opacity: replyHintOpacity }]}
      >
        <View style={{ transform: [{ scaleX: -1 }] }}><Icon name="undoArrow" size={16} color={MUTED} /></View>
      </Animated.View>
      <TouchableOpacity activeOpacity={0.7} onPress={item.uploadState ? (item.uploadState === "failed" ? () => retryLocalUpload(item.id) : undefined) : onTap} onLongPress={item.deletedForEveryone || item.uploadState ? undefined : onLongPress} style={[styles.bubbleWrap, isPhotoBubble && styles.bubbleWrapPhoto, hasReaction && styles.bubbleWrapWithReaction]}>
          <View
            style={[
              styles.bubble,
              ((item.myReaction ? 1 : 0) + (item.peerReaction ? 1 : 0)) > 0 && { minWidth: reactionMinWidth(((item.myReaction ? 1 : 0) + (item.peerReaction ? 1 : 0))) },
              (isPlainText || item.deletedForEveryone) && styles.bubblePlainTextPad,
              isMine ? styles.bubbleMine : styles.bubbleTheirs,
              !groupedWithPrev && (isMine ? styles.bubbleMineFirst : styles.bubbleTheirsFirst),
              item.kind === "voice" && !isVoiceConsumedBadgeRow && styles.bubbleVoicePad,
              item.kind === "location" && styles.bubbleLocationPad,
              item.kind === "file" && styles.bubbleFilePad,
              item.kind === "call" && styles.bubbleCallPad,
              item.kind === "poll" && styles.bubblePollPad,
              item.kind === "contact" && styles.bubbleContactPad,
              item.kind === "music" && styles.bubbleMusicPad,
              (item.kind !== "voice" &&
                item.kind !== "location" &&
                item.kind !== "file" &&
                item.kind !== "poll" &&
                item.kind !== "contact" &&
                item.kind !== "music" &&
                item.kind !== "call" &&
                (item.kind !== "sticker" || isGifSticker) &&
                // Kullanici: bundle edilmis (hazir paket) GIF'lerde mediaUrl
                // YOK - sadece stickerId tasinir (bkz. sendSticker). isGifSticker
                // zaten "bu mesaj kesinlikle gosterilecek bir GIF" demek, o
                // yuzden mediaUrl sartina ALTERNATIF olarak kabul edilir.
                (item.mediaUrl || isGifSticker) &&
                !isViewOnceBadgeRow &&
                styles.bubblePhotoPad),
              // Kullanici: "WhatsApp/Telegram'daki gibi" cikartmalar - GERCEK
              // bir mesaj balonu renk/kenarligi OLMADAN serbest/saydam
              // gorunmeli, bu yuzden digerlerinin aksine bubbleMine/
              // bubbleTheirs arka plani buradan SONRA ezilerek kaldiriliyor.
              // GIF'ler (kullanicinin "foto/video gibi mesaj balonunun
              // içinde olmalı" istegiyle) bu kaldirmadan MUAF - normal
              // balon rengini/dolgusunu/kuyrugunu KORUR.
              item.kind === "sticker" && !isGifSticker && styles.bubbleStickerNoBg,
            ]}
          >
            {!groupedWithPrev && (item.kind !== "sticker" || isGifSticker) && (
              <BubbleTail color={isMine ? BUBBLE_MINE_COLOR : "#1E293B"} mine={isMine} />
            )}
            {item.isForwarded && !item.deletedForEveryone && (
              <View style={styles.forwardedRow}>
                <Icon name="undoArrow" size={12} color={isMine ? "rgba(255,255,255,0.75)" : MUTED} />
                <Text style={[styles.forwardedText, { color: isMine ? "rgba(255,255,255,0.75)" : MUTED }]}>{t("dm.forwardedLabel")}</Text>
              </View>
            )}
            {item.replyTo && !item.deletedForEveryone && (
              <View style={styles.replyQuote}>
                <ReplyPreviewContent
                  fromName={item.replyTo.fromName}
                  text={item.replyTo.text}
                  kind={item.replyTo.kind}
                  mediaUrl={item.replyTo.mediaUrl}
                  viewOnce={item.replyTo.viewOnce}
                  stickerId={item.replyTo.stickerId}
                  variant="bubble"
                />
              </View>
            )}
            {item.deletedForEveryone ? (
              <View style={styles.deletedRow}>
                <Trash2 size={13} color={isMine ? "rgba(255,255,255,0.6)" : MUTED} style={styles.deletedIcon} />
                <Text style={[styles.deletedText, { color: isMine ? "rgba(255,255,255,0.6)" : MUTED }]}>
                  {t("dm.deletedMessage")}
                  <Text style={styles.metaInlineSpacerUpright}>{metaSpacer}</Text>
                </Text>
              </View>
            ) : item.kind === "voice" && item.viewOnce && item.viewOnceConsumed ? (
              <View style={[styles.viewOnceUnopenedRow, isMine && styles.viewOnceUnopenedRowMineShift]}>
                <View style={styles.viewOnceUnopenedIconWrap}>
                  <VoiceOnceRingIcon size={40} color={mediaConsumedColor} />
                </View>
                <Text style={[styles.viewOnceUnopenedText, { color: mediaConsumedColor }]}>{t("dm.kindVoice")}</Text>
                <View style={[styles.metaRowRight, styles.viewOnceUnopenedTime]}>
                  <Text style={styles.metaTime}>{formatMessageTime(item.createdAt, i18n.language)}</Text>
                  {isMine && (
                    <MaterialIcons name={item.uploadState === "failed" ? "error-outline" : item.uploadState ? "schedule" : seen ? "done-all" : "done"} size={scalePx(16)} color={seen ? "#FFFFFF" : "rgba(255,255,255,0.65)"} />
                  )}
                </View>
              </View>
            ) : item.kind === "voice" && item.mediaUrl ? (
              <VoiceMessageBubble uploadId={item.uploadState === "uploading" ? item.id : undefined}
                uri={item.mediaUrl}
                durationMs={item.durationMs}
                onTimeLabel={setVoiceTimeLabel}
                onPlay={item.viewOnce ? () => onConsumeVoiceOnce?.(item.id) : undefined}
                viewOnceUnplayed={!!item.viewOnce}
              />
            ) : item.kind === "location" && item.latitude != null && item.longitude != null ? (
              <LocationMessageBubble latitude={item.latitude} longitude={item.longitude} />
            ) : item.kind === "file" && item.mediaUrl ? (
              <FileMessageBubble uploadId={item.uploadState === "uploading" ? item.id : undefined}
                uri={item.mediaUrl}
                fileName={item.fileName || item.text}
                fileSize={item.fileSize}
                mimeType={item.mimeType}
              />
            ) : item.kind === "contact" && item.sharedUserName ? (
              <ContactMessageBubble name={item.sharedUserName} handle={item.sharedUserHandle} avatarUrl={item.sharedUserAvatarUrl} />
            ) : item.kind === "poll" && item.pollQuestion && item.pollOptions ? (
              <PollMessageBubble
                question={item.pollQuestion}
                options={item.pollOptions}
                optionImages={item.pollOptionImages}
                votes={item.pollVotes ?? new Array(item.pollOptions.length).fill(0)}
                myVote={item.myPollVote ?? null}
                onVote={(optionIndex) => onVotePoll?.(item.id, optionIndex)}
              />
            ) : item.kind === "music" && item.mediaUrl ? (
              <MusicMessageBubble uploadId={item.uploadState === "uploading" ? item.id : undefined} uri={item.mediaUrl} title={item.fileName || item.text} />
            ) : isGifSticker && item.viewOnce && item.viewOnceConsumed ? (
              <View style={[styles.viewOnceUnopenedRow, isMine && styles.viewOnceUnopenedRowMineShift]}>
                <View style={styles.viewOnceUnopenedIconWrap}>
                  <VoiceOnceRingIcon size={40} color={mediaConsumedColor} />
                </View>
                <Text style={[styles.viewOnceUnopenedText, { color: mediaConsumedColor }]}>{t("dm.kindGif")}</Text>
                <View style={[styles.metaRowRight, styles.viewOnceUnopenedTime]}>
                  <Text style={styles.metaTime}>{formatMessageTime(item.createdAt, i18n.language)}</Text>
                  {isMine && (
                    <MaterialIcons name={item.uploadState === "failed" ? "error-outline" : item.uploadState ? "schedule" : seen ? "done-all" : "done"} size={scalePx(16)} color={seen ? "#FFFFFF" : "rgba(255,255,255,0.65)"} />
                  )}
                </View>
              </View>
            ) : isGifSticker && item.viewOnce && item.mediaUrl ? (
              <TouchableOpacity activeOpacity={0.7} onPress={openViewOnceMedia} style={[styles.viewOnceUnopenedRow, isMine && styles.viewOnceUnopenedRowMineShift]}>
                <View style={styles.viewOnceUnopenedIconWrap}>
                  {item.uploadState === "uploading" ? <View style={{ width: scalePx(40), height: scalePx(40), alignItems: "center", justifyContent: "center" }}><UploadIndicator id={item.id} size={22} color="#FFFFFF" /></View> : <VoiceOnceRingIcon size={40} color={isMine ? "#FFFFFF" : TEXT} />}
                </View>
                <Text style={[styles.viewOnceUnopenedText, { color: isMine ? "#FFFFFF" : TEXT }]}>{t("dm.kindGif")}</Text>
                <View style={[styles.metaRowRight, styles.viewOnceUnopenedTime]}>
                  <Text style={styles.metaTime}>{formatMessageTime(item.createdAt, i18n.language)}</Text>
                  {isMine && (
                    <MaterialIcons name={item.uploadState === "failed" ? "error-outline" : item.uploadState ? "schedule" : seen ? "done-all" : "done"} size={scalePx(16)} color={seen ? "#FFFFFF" : "rgba(255,255,255,0.65)"} />
                  )}
                </View>
              </TouchableOpacity>
            ) : item.kind === "sticker" && item.stickerId?.startsWith("gif-") ? (
              <GifMessageBubble stickerId={item.stickerId ?? null} mediaUrl={item.mediaUrl ?? null} />
            ) : item.kind === "sticker" ? (
              <StickerMessageBubble stickerId={item.stickerId ?? null} mediaUrl={item.mediaUrl ?? null} />
            ) : item.kind === "video" && item.viewOnce && item.viewOnceConsumed ? (
              <View style={[styles.viewOnceUnopenedRow, isMine && styles.viewOnceUnopenedRowMineShift]}>
                <View style={styles.viewOnceUnopenedIconWrap}>
                  <VoiceOnceRingIcon size={40} color={mediaConsumedColor} />
                </View>
                <Text style={[styles.viewOnceUnopenedText, { color: mediaConsumedColor }]}>{t("dm.kindVideo")}</Text>
                <View style={[styles.metaRowRight, styles.viewOnceUnopenedTime]}>
                  <Text style={styles.metaTime}>{formatMessageTime(item.createdAt, i18n.language)}</Text>
                  {isMine && (
                    <MaterialIcons name={item.uploadState === "failed" ? "error-outline" : item.uploadState ? "schedule" : seen ? "done-all" : "done"} size={scalePx(16)} color={seen ? "#FFFFFF" : "rgba(255,255,255,0.65)"} />
                  )}
                </View>
              </View>
            ) : item.kind === "video" && item.viewOnce && item.mediaUrl ? (
              <TouchableOpacity activeOpacity={0.7} onPress={openViewOnceMedia} style={[styles.viewOnceUnopenedRow, isMine && styles.viewOnceUnopenedRowMineShift]}>
                <View style={styles.viewOnceUnopenedIconWrap}>
                  {item.uploadState === "uploading" ? <View style={{ width: scalePx(40), height: scalePx(40), alignItems: "center", justifyContent: "center" }}><UploadIndicator id={item.id} size={22} color="#FFFFFF" /></View> : <VoiceOnceRingIcon size={40} color={isMine ? "#FFFFFF" : TEXT} />}
                </View>
                <Text style={[styles.viewOnceUnopenedText, { color: isMine ? "#FFFFFF" : TEXT }]}>{t("dm.kindVideo")}</Text>
                <View style={[styles.metaRowRight, styles.viewOnceUnopenedTime]}>
                  <Text style={styles.metaTime}>{formatMessageTime(item.createdAt, i18n.language)}</Text>
                  {isMine && (
                    <MaterialIcons name={item.uploadState === "failed" ? "error-outline" : item.uploadState ? "schedule" : seen ? "done-all" : "done"} size={scalePx(16)} color={seen ? "#FFFFFF" : "rgba(255,255,255,0.65)"} />
                  )}
                </View>
              </TouchableOpacity>
            ) : item.kind === "video" && item.mediaUrl ? (
              <VideoMessageBubble caption={item.text && item.text !== "🎥 Video" && item.text !== "🎬 Video" ? item.text : undefined} uploadId={item.uploadState === "uploading" ? item.id : undefined}
                uri={item.mediaUrl}
                size={280}
                borderRadius={5}
                senderName={item.fromName}
                sentAt={item.createdAt}
                onReply={onReply}
                onReport={onReport}
                onShowInChat={onShowInChat}
              />
            ) : item.kind === "call" ? (
              <CallMessageBubble isVideo={!!item.callIsVideo} status={item.callStatus || "completed"} durationMs={item.durationMs ?? null} />
            ) : item.kind === "photo" && item.viewOnce && item.viewOnceConsumed ? (
              <View style={[styles.viewOnceUnopenedRow, isMine && styles.viewOnceUnopenedRowMineShift]}>
                <View style={styles.viewOnceUnopenedIconWrap}>
                  <VoiceOnceRingIcon size={40} color={mediaConsumedColor} />
                </View>
                <Text style={[styles.viewOnceUnopenedText, { color: mediaConsumedColor }]}>{t("dm.kindPhoto")}</Text>
                <View style={[styles.metaRowRight, styles.viewOnceUnopenedTime]}>
                  <Text style={styles.metaTime}>{formatMessageTime(item.createdAt, i18n.language)}</Text>
                  {isMine && (
                    <MaterialIcons name={item.uploadState === "failed" ? "error-outline" : item.uploadState ? "schedule" : seen ? "done-all" : "done"} size={scalePx(16)} color={seen ? "#FFFFFF" : "rgba(255,255,255,0.65)"} />
                  )}
                </View>
              </View>
            ) : item.kind === "photo" && item.viewOnce && item.mediaUrl ? (
              <TouchableOpacity activeOpacity={0.7} onPress={openViewOnceMedia} style={[styles.viewOnceUnopenedRow, isMine && styles.viewOnceUnopenedRowMineShift]}>
                <View style={styles.viewOnceUnopenedIconWrap}>
                  {item.uploadState === "uploading" ? <View style={{ width: scalePx(40), height: scalePx(40), alignItems: "center", justifyContent: "center" }}><UploadIndicator id={item.id} size={22} color="#FFFFFF" /></View> : <VoiceOnceRingIcon size={40} color={isMine ? "#FFFFFF" : TEXT} />}
                </View>
                <Text style={[styles.viewOnceUnopenedText, { color: isMine ? "#FFFFFF" : TEXT }]}>{t("dm.kindPhoto")}</Text>
                <View style={[styles.metaRowRight, styles.viewOnceUnopenedTime]}>
                  <Text style={styles.metaTime}>{formatMessageTime(item.createdAt, i18n.language)}</Text>
                  {isMine && (
                    <MaterialIcons name={item.uploadState === "failed" ? "error-outline" : item.uploadState ? "schedule" : seen ? "done-all" : "done"} size={scalePx(16)} color={seen ? "#FFFFFF" : "rgba(255,255,255,0.65)"} />
                  )}
                </View>
              </TouchableOpacity>
            ) : item.mediaUrl ? (
              <ChatImageBubble
                uri={item.mediaUrl}
                isAdult={item.isAdult}
                size={280}
                borderRadius={5}
                senderName={item.fromName}
                sentAt={item.createdAt}
                onReply={onReply}
                onReport={onReport}
                onShowInChat={onShowInChat}
              />
            ) : (
              isEmojiOnly(item.text) ? (
                <Text style={styles.bubbleTextEmojiOnly}>{emojiNodes(item.text || "", 44)}</Text>
              ) : isEmojiRun(item.text || "") ? (
              <View style={styles.emojiRunRow}>
                <Text style={styles.emojiRunText}>{emojiNodes(item.text || "", 24)}</Text>
                <Text style={styles.metaInlineSpacer}>{metaSpacer}</Text>
              </View>
              ) : (
                <>
                {!!firstLinkUrl && <LinkPreviewCard url={firstLinkUrl} isMine={isMine} onLongPress={onLongPress} />}
                <Text style={styles.bubbleText}>
                  {splitLinks(item.text).map((part, i) =>
                    part.url ? (
                      <Text
                        key={i}
                        style={[styles.bubbleLink, isMine && styles.bubbleLinkMine]}
                        onPress={() => Linking.openURL(toInAppLink(part.url!)).catch(() => {})}
                      >
                        {part.text}
                      </Text>
                    ) : (
                      richNodes(part.text, i)
                    )
                  )}
                  {/* WhatsApp duzeni: saat ayri bir satirda degil, yazinin SON
                      satirinin sag ucunda durur. Bunun icin yazinin sonuna saat
                      (+ tik) kadar yer tutan GORUNMEZ bir parca eklenir; gercek
                      saat bu boslugun uzerine oturur (bkz. metaRowInline).
                      Son satirda yer yoksa bosluk kendiliginden alt satira
                      iner, saat de onunla birlikte. */}
                  <Text style={styles.metaInlineSpacer}>{metaSpacer}</Text>
                </Text>
                </>
              )
            )}
            {!item.deletedForEveryone &&
              item.kind !== "voice" &&
              item.kind !== "location" &&
              item.kind !== "music" &&
              item.kind !== "sticker" &&
              // Tek gonderimlik medyanin yazisi balonda GORUNMEZ; yalnizca
              // acilinca izleme ekraninda gorunur.
              !item.viewOnce &&
              item.mediaUrl &&
              item.text &&
              item.text !== "📷 Fotoğraf" &&
              item.text !== "🎥 Video" &&
              item.text !== "🎬 Video" &&
              !(item.kind === "file" && item.text === `📎 ${item.fileName}`) && (
                <Text style={styles.mediaCaption}>
                  {item.text}
                  <Text style={styles.metaInlineSpacer}>{metaSpacer}</Text>
                </Text>
              )}
            {!isViewOnceBadgeRow && !isVoiceConsumedBadgeRow && (
              <View
                style={[
                  styles.metaRow,
                  (isPlainText || item.deletedForEveryone || hasMediaCaption) && styles.metaRowInline,
                  item.kind === "voice" && styles.metaRowVoice,
                  (item.kind !== "voice" &&
                    item.kind !== "location" &&
                    item.kind !== "file" &&
                    item.kind !== "music" &&
                    (item.kind !== "sticker" || isGifSticker) &&
                    (item.mediaUrl || isGifSticker) &&
                    !hasMediaCaption &&
                    styles.metaRowPhotoOverlay),
                  item.kind === "call" && styles.metaRowCallOverlay,
                  item.kind === "music" && styles.metaRowMusicOverlay,
                  item.kind === "poll" && styles.metaRowPollOverlay,
                  item.kind === "contact" && styles.metaRowContactOverlay,
                  item.kind === "file" && !hasMediaCaption && styles.metaRowFileOverlay,
                  item.kind === "sticker" && !isGifSticker && styles.metaRowStickerOverlay,
                ]}
              >
                {item.kind === "voice" && <Text style={styles.voiceMetaTime}>{voiceTimeLabel}</Text>}
                <View style={styles.metaRowRight}>
                  {!!editedLabel && <Text style={styles.metaTime}>{editedLabel}</Text>}
                  <Text style={styles.metaTime}>{formatMessageTime(item.createdAt, i18n.language)}</Text>
                  {isMine && item.kind !== "call" && (
                    <MaterialIcons
                      // Henuz gonderilmedi: tik yerine saat.
                      name={item.uploadState === "failed" ? "error-outline" : item.uploadState ? "schedule" : seen ? "done-all" : "done"}
                      size={scalePx(16)}
                      color={seen ? "#FFFFFF" : "rgba(255,255,255,0.65)"}
                    />
                  )}
                </View>
              </View>
            )}
          </View>
          {/* Gonderilmekte olan fotograf: sol alt kosede yukleme isareti;
              yuklenemediyse ayni yerde "yeniden dene". */}
          {!!item.uploadState && isPhotoBubble && (
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.7}
              onPress={() => (item.uploadState === "failed" ? retryLocalUpload(item.id) : cancelUpload(item.id))}
              hitSlop={10}
              style={styles.uploadBadge}
            >
              {item.uploadState === "failed" ? <RotateCw size={24} color="#FFFFFF" strokeWidth={2.2} /> : <UploadIndicator id={item.id} size={40} color="#FFFFFF" />}
            </TouchableOpacity>
          )}
          {hasReaction && (
            <View style={[styles.reactionBadgeRow, isMine ? styles.reactionBadgeRowMine : styles.reactionBadgeRowTheirs]}>
              {item.peerReaction && (
                <TouchableOpacity activeOpacity={0.7} style={styles.reactionBadgeChip} onLongPress={() => setReactionSheetVisible(true)}>
                  <LinearGradient colors={["#2C5478", "#152F42"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                  <AnimatedEmoji emoji={item.peerReaction} size={15} />
                </TouchableOpacity>
              )}
              {item.myReaction && (
                <TouchableOpacity activeOpacity={0.7} style={styles.reactionBadgeChip} onLongPress={() => setReactionSheetVisible(true)}>
                  <LinearGradient colors={["#2C5478", "#152F42"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                  <AnimatedEmoji emoji={item.myReaction} size={15} />
                </TouchableOpacity>
              )}
            </View>
          )}
      </TouchableOpacity>
      <ReactionDetailsSheet visible={reactionSheetVisible} groups={reactionGroups} onClose={() => setReactionSheetVisible(false)} />
      <PhotoViewerModal
        uri={viewOnceViewerUri?.kind === "photo" ? viewOnceViewerUri.uri : null}
        onClose={() => setViewOnceViewerUri(null)}
        senderName={item.fromName}
        sentAt={item.createdAt}
        onReply={onReply}
        onShowInChat={onShowInChat}
        onReport={onReport}
        hideForward
        hideDownload
        caption={viewOnceViewerUri?.caption}
      />
      <VideoViewerModal
        uri={viewOnceViewerUri?.kind === "video" ? viewOnceViewerUri.uri : null}
        onClose={() => setViewOnceViewerUri(null)}
        senderName={item.fromName}
        sentAt={item.createdAt}
        onReply={onReply}
        onShowInChat={onShowInChat}
        onReport={onReport}
        hideForward
        hideDownload
        caption={viewOnceViewerUri?.caption}
      />
    </Animated.View>
  );
}

/** Rave'in gercek DM (ozelden mesaj) ekraninin yapisinin bir kopyasi -
 * baslik/avatar/uc nokta menusu, sol/sag balonlar, alinti (reply) onizlemesi,
 * "gorundu" cift tik'i ve alt aksiyon cubugu (etiket/medya/sesli mesaj) -
 * LUNA'nin siyah/yesil temasiyla. */
export default function DMScreen({ peer, onBack, onOpenInfo, onStartVoiceCall, onStartVideoCall }: Props) {
  const { t, i18n } = useTranslation();
  const socket = getSocket();
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DMMessage[]>([]);
  // Baglanti kopup geri gelince: kopukken gelen mesajlar kacmasin diye son
  // mesajlar yeniden alinir ve listeyle birlestirilir (daha eski sayfalar ve
  // gonderilmekte olanlar korunur).
  useEffect(
    () =>
      onReconnected(() => {
        socket.emit("dm:open", { withUserId: peer.userId }, (res: any) => {
          if (!res?.ok || !Array.isArray(res.messages)) return;
          const fresh: any[] = res.messages;
          const freshIds = new Set(fresh.map((m) => m.id));
          const oldest = fresh.length ? fresh[0].createdAt : Infinity;
          setMessages((prev) => [
            ...prev.filter((m) => !freshIds.has(m.id) && m.createdAt < oldest && !String(m.id).startsWith("local-")),
            ...fresh,
            ...prev.filter((m) => !freshIds.has(m.id) && String(m.id).startsWith("local-")),
          ]);
          setPinnedMessages(res.pinned || []);
        });
      }),
    []
  );
  // Okunmamis mesaj cizgisi: sohbet listesinden gelen okunmamis sayisi kadar
  // GELEN mesaj sondan geriye sayilir; cizgi ilkinin ustune konur ve ekrandan
  // cikana kadar durur.
  const [unreadDivider, setUnreadDivider] = useState<{ id: string; count: number } | null>(null);
  const unreadDividerDoneRef = useRef(false);
  useEffect(() => {
    if (unreadDividerDoneRef.current || !myUserId || messages.length === 0) return;
    unreadDividerDoneRef.current = true;
    const want = peer.unreadCount || 0;
    if (want <= 0) return;
    let seen = 0;
    let firstId: string | null = null;
    for (let i = messages.length - 1; i >= 0 && seen < want; i--) {
      const m = messages[i];
      if (m.fromUserId === myUserId) break;
      seen++;
      firstId = m.id;
    }
    if (firstId) setUnreadDivider({ id: firstId, count: seen });
  }, [messages, myUserId]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState("");
  // Mesaj kutusu yazdikca buyur (oda ekraniyla AYNI): 10 satira kadar, sonrasi kutunun icinde kaydirilir.
  // Olculer stillerde ekran olcegiyle carpiliyor (bkz. utils/screenScale.ts);
  // buradaki hesap da ayni oranla yapilmali.
  const [chatTextHeight, setChatTextHeight] = useState(scalePx(CHAT_LINE_HEIGHT));
  const chatInputHeight = Math.min(CHAT_MAX_LINES, Math.max(1, Math.round(chatTextHeight / scalePx(CHAT_LINE_HEIGHT)))) * scalePx(CHAT_LINE_HEIGHT) + scalePx(CHAT_INPUT_PAD) * 2 - scalePx(CHAT_CLIP_INSET) * 2;
  const chatHasText = input.length > 0;
  const [replyingTo, setReplyingTo] = useState<DMReply | null>(null);
  // Yanitlarken medya gonderme: medya gonderilirken o anki yanit alinir
  // (mesaj cubugundaki yanit seridi kapanir) ve mesaj gittikten hemen sonra
  // sunucuda mesaja baglanir (bkz. dm:attachReply).
  const replyingToRef = useRef<DMReply | null>(null);
  replyingToRef.current = replyingTo;
  function takeReply(): DMReply | null {
    const reply = replyingToRef.current;
    if (reply) {
      replyingToRef.current = null;
      setReplyingTo(null);
    }
    return reply;
  }
  function attachReply(message: { id: string } | null | undefined, reply: DMReply | null | undefined) {
    if (!message?.id || !reply) return;
    socket.emit("dm:attachReply", { withUserId: peer.userId, messageId: message.id, replyTo: reply }, (res: any) => {
      if (res?.ok) setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, replyTo: res.replyTo ?? reply } : m)));
    });
  }
  const [seenUpTo, setSeenUpTo] = useState(0);
  const [menuVisible, setMenuVisible] = useState(false);
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [expiryVisible, setExpiryVisible] = useState(false);
  const [expiresAfterMs, setExpiresAfterMs] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [reportVisible, setReportVisible] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [nowTick, setNowTick] = useState(Date.now());
  const [pendingImages, setPendingImages] = useState<string[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [videoQueue, setVideoQueue] = useState<{ uri: string; mimeType?: string | null }[]>([]);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState(0);
  const [attachSheetVisible, setAttachSheetVisible] = useState(false);
  const [emojiPanelVisible, setEmojiPanelVisible] = useState(false);
  const messageBarBottomPad = useMessageBarBottomPad(emojiPanelVisible);
  const [customStickers, setCustomStickers] = useState<CustomSticker[]>([]);
  const [creatingSticker, setCreatingSticker] = useState(false);
  const [customGifs, setCustomGifs] = useState<CustomGif[]>([]);
  const [creatingGif, setCreatingGif] = useState(false);
  const [gifVideoUri, setGifVideoUri] = useState<string | null>(null);
  const [galleryPickerVisible, setGalleryPickerVisible] = useState(false);
  // Kullanici: "Cihazın galerisi niye açılsın galeriden seç sayfamız var
  // bizim" - "Çıkartma oluştur"/"Kendi GIF'ini ekle" de ("Galeriden Seç"
  // ile AYNI sekilde) OS'in kendi galerisi yerine uygulama ICI
  // GalleryPickerModal'i acmali (bkz. asagida createSticker/createGif).
  // Bu alan, tek bir GalleryPickerModal'in SONUCUNU (handleGalleryPickerConfirm)
  // hangi akisa (normal ekleme/cikartma/gif) yonlendirecegini belirler.
  const [galleryPickerMode, setGalleryPickerMode] = useState<"default" | "sticker" | "gif">("default");
  const [locationPickerVisible, setLocationPickerVisible] = useState(false);
  const [quickCaptureActive, setQuickCaptureActive] = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [quickCameraReady, setQuickCameraReady] = useState(false);
  const [quickCameraFacing, setQuickCameraFacing] = useState<"back" | "front">("back");
  const [quickCameraFlash, setQuickCameraFlash] = useState<"off" | "on">("off");
  const [capturingQuickPhoto, setCapturingQuickPhoto] = useState(false);
  // Kullanici: "...bu fotoğraf çekme ekranı bir de video çekme ekranı
  // ayarlasak" - alt bosluga Fotograf/Video mod secici eklendi, deklansor
  // moda gore ya ANLIK fotograf cekiyor ya da expo-camera'nin GERCEK
  // recordAsync/stopRecording API'siyle video kaydediyor (web'de
  // recordAsync HIC YOK - sadece native'de calisir, bkz. ExpoCamera.web.tsx).
  const [quickCameraMode, setQuickCameraMode] = useState<"photo" | "video">("photo");
  const [isRecordingVideo, setIsRecordingVideo] = useState(false);
  const [recordingElapsedSec, setRecordingElapsedSec] = useState(0);
  const recordingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cameraReadyRef = useRef(false);
  const cameraRef = useRef<CameraView>(null);
  // Dosya (pdf/zip/vb.) gonderme - foto ile AYNI "chat-media" bucket'ina
  // yukleme deseni, ama kendi onizleme/caption ekrani yok, secilince
  // DOGRUDAN gonderilir.
  const [sendingFile, setSendingFile] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<PickedFileAsset[]>([]);
  const [fileCaption, setFileCaption] = useState("");
  const [filePreviewVisible, setFilePreviewVisible] = useState(false);
  const [fileUploadProgress, setFileUploadProgress] = useState(0);
  const [recentFiles, setRecentFiles] = useState<RecentFileEntry[]>([]);
  const [recentSelectionMode, setRecentSelectionMode] = useState(false);
  const [selectedRecentUris, setSelectedRecentUris] = useState<string[]>([]);
  // "Müzik" ek menusu - Dosya'daki (recentFiles/recentSelectionMode/
  // selectedRecentUris) ile AYNI desen, ama KENDI "Son Müzikler" listesinde
  // (bkz. recentMusic.ts - dosya recents'iyla KARISMASIN diye ayri).
  const [recentMusic, setRecentMusic] = useState<RecentFileEntry[]>([]);
  const [musicSelectionMode, setMusicSelectionMode] = useState(false);
  const [selectedMusicUris, setSelectedMusicUris] = useState<string[]>([]);
  // Sesli mesaj kaydi - expo-audio'nun kendi "ne kadar surdu" sayacini
  // (useAudioRecorderState) kullaniyoruz, kendi zamanlayicimizi KURMUYORUZ.
  // isMeteringEnabled: kilitli kayit cubugundaki ses dalgasi ARTIK SAHTE
  // bir desen degil - recorderState.metering (gercek mikrofon seviyesi,
  // dBFS) 200ms'de bir okunup asagidaki waveHistoryRef'e biriktiriliyor.
  const audioRecorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const recorderState = useAudioRecorderState(audioRecorder, 200);
  // Son WAVE_BAR_COUNT kadar gercek metering ornegi (0..1 normalize edilmis) -
  // her yeni recorderState tick'inde (durationMillis degisince) bir deger
  // eklenip en eskisi atiliyor, boylece cubuklar soldan saga dogru GERCEK
  // ses seviyesini gosterir. Render govdesinde dogrudan ref mutasyonu -
  // recorderState zaten her 200ms'de bir re-render tetikledigi icin ayri
  // bir state/effect'e gerek yok.
  const WAVE_BAR_COUNT = 40;
  const waveHistoryRef = useRef<number[]>([]);
  const lastMeteringTickRef = useRef(-1);
  // Eklenen toplam ornek sayisi - dalga akici kaysin diye (bkz. LiveRecordWave).
  const waveSeqRef = useRef(0);
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [sendingVoice, setSendingVoice] = useState(false);
  // WhatsApp tarzi "basili tutarak kaydet" - parmak YUKARI kaydirilinca
  // kayit kilitlenir (parmagi kaldirmak kaydi KESMEZ, elden serbest devam
  // eder), SOLA kaydirilinca (kilitlenmeden once) kayit iptal olur.
  const [recordingLocked, setRecordingLocked] = useState(false);
  // Kilitli moddayken duraklat/devam et - expo-audio'nun kendi pause()/
  // record() cagrilari (bkz. handlePauseResumeRecording).
  // Duraklat -> dinle -> devam et (bkz. hooks/useVoiceSegments.ts).
  const voiceSeg = useVoiceSegments(audioRecorder);
  const recordingPaused = voiceSeg.paused;
  // "Tek gorunumluk" sesli mesaj anahtari - kilitli kayit cubugundaki "1"
  // rozetiyle acilip kapatiliyor, gonderirken mesaja eklenir.
  const [voiceOnceView, setVoiceOnceView] = useState(false);
  // Mikrofon dugmesindeki surukleme - kilit ikonu YUKARI, iptal ipucu SOLA
  // kayar (bkz. asagidaki micPan). PanResponder callback'leri her zaman ILK
  // render'daki closure'i gordugu icin "kilitlendi mi" bilgisini STATE
  // yerine ref'te tutuyoruz (recordingLocked state'i gecikmeli olabilir).
  const recordDragX = useRef(new Animated.Value(0)).current;
  const recordDragY = useRef(new Animated.Value(0)).current;
  const recordLockedRef = useRef(false);
  const LOCK_DRAG_THRESHOLD = 70;
  const CANCEL_DRAG_THRESHOLD = 90;
  const micPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        // Web'de parmak/fare yukari surukleyince araya giren metin
        // (orn. "Mesaj yazin...") secilmeye baslayip tarayicinin kendi
        // surukle-sec davranisina kayiyor - bu da PanResponder'in
        // yakalamasini (responder) koparip kaydi erken iptal ediyordu.
        // Surukleme bitene kadar TUM sayfada secimi kapatiyoruz.
        if (Platform.OS === "web" && typeof document !== "undefined") {
          (document.body.style as any).userSelect = "none";
        }
        recordLockedRef.current = false;
        recordDragX.setValue(0);
        recordDragY.setValue(0);
        startVoiceRecording();
      },
      onPanResponderMove: (_evt, g) => {
        if (recordLockedRef.current) return;
        recordDragX.setValue(Math.min(0, g.dx));
        recordDragY.setValue(Math.min(0, g.dy));
        if (-g.dy > LOCK_DRAG_THRESHOLD) {
          recordLockedRef.current = true;
          setRecordingLocked(true);
          Animated.spring(recordDragX, { toValue: 0, useNativeDriver: true }).start();
          Animated.spring(recordDragY, { toValue: 0, useNativeDriver: true }).start();
        }
      },
      onPanResponderRelease: (_evt, g) => {
        if (Platform.OS === "web" && typeof document !== "undefined") {
          (document.body.style as any).userSelect = "";
        }
        if (recordLockedRef.current) return;
        Animated.spring(recordDragX, { toValue: 0, useNativeDriver: true }).start();
        Animated.spring(recordDragY, { toValue: 0, useNativeDriver: true }).start();
        if (-g.dx > CANCEL_DRAG_THRESHOLD) cancelVoiceRecording();
        else sendVoiceRecording();
      },
      onPanResponderTerminate: () => {
        if (Platform.OS === "web" && typeof document !== "undefined") {
          (document.body.style as any).userSelect = "";
        }
        Animated.spring(recordDragX, { toValue: 0, useNativeDriver: true }).start();
        Animated.spring(recordDragY, { toValue: 0, useNativeDriver: true }).start();
        if (!recordLockedRef.current) cancelVoiceRecording();
      },
    })
  ).current;
  const recordCancelHintOpacity = recordDragX.interpolate({
    inputRange: [-CANCEL_DRAG_THRESHOLD, -10, 0],
    outputRange: [0, 1, 1],
    extrapolate: "clamp",
  });
  // Ayarlar ekranindaki "Hizli Tepki" tercihi - bir mesaja CIFT TIKLAYINCA
  // gonderilecek emoji budur (bkz. ProfileScreen.tsx default_reaction_emoji).
  const [quickReactionEmoji, setQuickReactionEmoji] = useState("❤️");
  // Mesaj gecmisi avatar URL'ini TASIMIYOR (dm_messages satirlari sadece
  // gonderi anindaki isim/metni saklar) - bu yuzden iki tarafin GUNCEL profil
  // fotografini ayrica, konusma bazinda bir kez cekip her mesajda kullaniyoruz
  // (RoomScreen.tsx'teki ChatAvatar ile AYNI Avatar bileseni).
  const [myAvatarUrl, setMyAvatarUrl] = useState<string | null>(null);
  const [peerAvatarUrl, setPeerAvatarUrl] = useState<string | null>(null);
  const lastTapRef = useRef<Record<string, number>>({});
  const listRef = useRef<FlatList<DMDisplayItem>>(null);
  // Klavye acilinca liste kisalir; son mesaj mesaj barinin ARKASINDA kalmasin
  // diye liste en alta kaydirilir (eskiden oldugu yerde kaliyordu).
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", () => {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 60);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 300);
    });
    return () => sub.remove();
  }, []);
  // "Yaziyor..." (bkz. utils/typing.ts) - gonderen ve alan taraf.
  const typingEmitter = useTypingEmitter((isTyping) => getSocket().emit("dm:typing", { withUserId: peer.userId, isTyping }));
  const { typing: typingUsers, setTyping: setTypingUser, clearTyping: clearTypingUser } = useTypingUsers(peer.userId);
  const peerTyping = !!typingUsers[peer.userId];
  // Basliktaki "cevrimici / son gorulme" (bkz. server "dm:presence"). Karsi
  // taraf gizlediyse (ya da ben gizlediysem) visible=false gelir, o zaman
  // eskisi gibi kullanici adi gosterilir.
  const [presence, setPresence] = useState<{ visible: boolean; online: boolean; lastSeenAt: number | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    setPresence(null);
    const fetchPresence = () => {
      getSocket().emit("dm:presence", { userId: peer.userId }, (res: any) => {
        if (!cancelled && res?.ok) setPresence({ visible: !!res.visible, online: !!res.online, lastSeenAt: res.lastSeenAt ?? null });
      });
    };
    fetchPresence();
    const interval = setInterval(fetchPresence, 30_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [peer.userId]);
  useEffect(() => {
    const s = getSocket();
    function handleTyping({ fromUserId, isTyping }: { fromUserId: string; isTyping: boolean }) {
      if (fromUserId !== peer.userId) return;
      setTypingUser(peer.userId, peer.name, !!isTyping);
      // Yazdigina gore su an cevrimici - 30 sn'lik yoklamayi beklemeden guncelle.
      if (isTyping) setPresence((prev) => (prev && prev.visible && !prev.online ? { ...prev, online: true } : prev));
    }
    s.on("dm:typing", handleTyping);
    return () => {
      s.off("dm:typing", handleTyping);
    };
  }, [peer.userId]);
  // "Yaziyor" balonu belirince, kullanici zaten alttaysa balon gorunsun.
  useEffect(() => {
    if (peerTyping && older.isNearBottom()) setTimeout(() => listRef.current?.scrollToOffset({ offset: 999999, animated: true }), 60);
  }, [peerTyping]);

  // Eski mesajlari sayfa sayfa yukleme (bkz. utils/olderMessages.ts).
  // "En alta in" dugmesi + yeni mesaj sayaci (bkz. utils/jumpToBottom.ts).
  const jump = useJumpToBottom(listRef, peer.userId);
  const older = useOlderMessages<DMMessage>({
    listRef,
    chatKey: peer.userId,
    oldestId: messages.length ? messages[0].id : null,
    fetchOlder: (beforeMessageId) =>
      new Promise((resolve) => {
        getSocket().emit("dm:loadOlder", { beforeMessageId }, (res: any) => resolve(res?.ok ? { messages: res.messages || [], hasMore: !!res.hasMore } : null));
      }),
    onPrepend: (olderMessages) =>
      setMessages((prev) => {
        const known = new Set(prev.map((m) => m.id));
        return [...olderMessages.filter((m) => !known.has(m.id)), ...prev];
      }),
  });
  // "Sohbette Göster" - kayan listede henuz olcum alinmamis bir mesaja
  // scrollToIndex basarisiz olursa (bkz. FlatList'in onScrollToIndexFailed'i)
  // asagida yaklasik bir offset'e gidip TEKRAR denemek icin hangi mesaji
  // ariyoruz onu hatirliyoruz.
  const pendingScrollMessageId = useRef<string | null>(null);
  const muteStorageKey = `dm_muted_${peer.userId}`;
  // Basili tutma menusu (Yanitla/Kopyala/Sabitle/Ilet/Sil) - bkz.
  // 0037_dm_message_actions.sql. "Sabitleme" burada BIRDEN FAZLA mesaj
  // ayni anda sabit olabilir (headerdaki "sohbeti sabitle" ile KARISTIRMAYIN).
  const [actionMenuMessage, setActionMenuMessage] = useState<DMMessage | null>(null);
  // Coklu secim: bir mesaj basili tutulup secildikten sonra (ust cubuk secim
  // haline gecer) baska mesajlara DOKUNMAK onlari da secime ekler/cikarir.
  const [extraSelected, setExtraSelected] = useState<DMMessage[]>([]);
  // Ilet ile birden fazla mesaj secildiyse ilkinden sonrakiler.
  const [forwardMore, setForwardMore] = useState<DMMessage[]>([]);
  const [pinnedMessages, setPinnedMessages] = useState<DMPinnedMessage[]>([]);
  // Banner her zaman AYNI mesaji degil, sohbetteki konumuna gore SIRAYLA
  // farkli bir sabitlenmis mesaji gosterir (WhatsApp'daki gibi): bu index
  // "orderedPins" (sohbetteki konumuna gore eskiden-yeniye siralanmis) icinde
  // su an GOSTERILEN mesaji isaret eder - baslangicta EN SONuncusu (en
  // yeni). Banner'a her basista o mesaja gidilir VE index bir ONCEKI
  // (daha eski) sabitlenmis mesaja kaydirilir, en basa gelince en yeniye
  // sarar - kullanicinin istegi.
  const [pinnedCursor, setPinnedCursor] = useState(0);
  const [forwardTarget, setForwardTarget] = useState<DMMessage | null>(null);
  const [contactPickerVisible, setContactPickerVisible] = useState(false);
  const [pollComposerVisible, setPollComposerVisible] = useState(false);
  const [sendingPoll, setSendingPoll] = useState(false);
  // "Dosya" (document picker, genel dosya) ile "Müzik" (document picker,
  // sadece ses) AYNI FilePreviewModal'i (onizleme + mesaj kutusu) paylasir -
  // confirmSendFile'in hangi RPC'yi ("dm:sendFile" / "dm:sendMusic")
  // cagiracagini bu belirler (bkz. openFilePreview/openMusicPicker).
  const [pendingAttachKind, setPendingAttachKind] = useState<"file" | "music">("file");

  // Sabitlenen mesaj SAYISI degistikce (yeni sabitleme/kaldirma) gosterge
  // en yeniye (son indekse) sifirlanir.
  useEffect(() => {
    setPinnedCursor(Math.max(0, pinnedMessages.length - 1));
  }, [pinnedMessages.length]);

  useEffect(() => {
    getCustomStickers().then(setCustomStickers);
    getCustomGifs().then(setCustomGifs);
  }, []);

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      if (cancelled || !data.user) return;
      setMyUserId(data.user.id);
      supabase
        .from("profiles")
        .select("default_reaction_emoji, avatar_url")
        .eq("id", data.user.id)
        .maybeSingle()
        .then(({ data: profile }) => {
          if (cancelled) return;
          if (profile?.default_reaction_emoji) setQuickReactionEmoji(profile.default_reaction_emoji);
          if (profile?.avatar_url) setMyAvatarUrl(profile.avatar_url);
        });
      supabase
        .from("profiles")
        .select("avatar_url")
        .eq("id", peer.userId)
        .maybeSingle()
        .then(({ data: profile }) => {
          if (!cancelled && profile?.avatar_url) setPeerAvatarUrl(profile.avatar_url);
        });
      socket.emit("dm:open", { withUserId: peer.userId }, (res: any) => {
        if (res?.ok) {
          setMessages(res.messages);
          older.setInitialHasMore(!!res.hasMore);
          setExpiresAfterMs(res.expiresAfterMs ?? null);
          setPinnedMessages(res.pinned || []);
        }
        setLoading(false);
      });
    });
    AsyncStorage.getItem(muteStorageKey).then((v) => {
      if (!cancelled) setMuted(v === "1");
    });
    return () => {
      cancelled = true;
    };
  }, [peer.userId]);

  useEffect(() => {
    function handleMessage({ fromUserId, message }: { fromUserId: string; message: DMMessage }) {
      if (fromUserId !== peer.userId) return;
      clearTypingUser(peer.userId); // mesaji geldi - "yaziyor" balonu kalksin
      jump.noteIncoming(); // yukaridaysam "en alta in" sayaci artsin
      setMessages((prev) => [...prev, message]);
    }
    // Arama bitince sunucunun KENDI tarafimizdan ("ben" o olayi tetikledim -
    // kapattim/reddettim/vazgectim) olusturdugu kayit mesaji - normal
    // "dm:message" fromUserId'si her zaman KARSI tarafi varsaydigi icin
    // (bkz. yukarisi) bu durumda isemiyor, bu yuzden ayri bir event (bkz.
    // server/src/index.ts logCallMessage). toUserId, bu mesajin HANGI DM
    // konusmasina ait oldugunu (karsi tarafi) belirtir.
    function handleOwnMessage({ toUserId, message }: { toUserId: string; message: DMMessage }) {
      if (toUserId !== peer.userId) return;
      // Ayni mesaj iki kez eklenmesin (baska cihazimdan gonderdigim mesaj
      // da buraya gelir - bkz. server mirrorOwnDm).
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
    }
    function handleSeen({ byUserId, at }: { byUserId: string; at: number }) {
      if (byUserId !== peer.userId) return;
      setSeenUpTo(at);
    }
    function handleExpiry({ byUserId, ms, withUserId }: { byUserId: string; ms: number | null; withUserId?: string }) {
      // withUserId: ayari BEN baska bir cihazimdan degistirdim (bkz. server).
      if (byUserId !== peer.userId && withUserId !== peer.userId) return;
      setExpiresAfterMs(ms);
    }
    function handleReaction({
      fromUserId,
      messageId,
      emoji,
      withUserId,
    }: {
      fromUserId: string;
      messageId: string;
      emoji: string | null;
      withUserId?: string;
    }) {
      // Tepkiyi BEN baska bir cihazimdan verdiysem (withUserId dolu gelir)
      // kendi tepkim olarak islenir.
      if (withUserId) {
        if (withUserId !== peer.userId) return;
        setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, myReaction: emoji } : m)));
        return;
      }
      if (fromUserId !== peer.userId) return;
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, peerReaction: emoji } : m)));
    }
    // Asagidaki uc event (deletedForEveryone/pinned/unpinned) "withUserId"
    // TASIMIYOR - sunucu her iki tarafa da (ben dahil) yayinliyor, bu
    // ekranin ILGILI konusmaya ait olup olmadigi dogal olarak "bu messageId
    // benim mesajlarimda var mi" kontroluyle anlasiliyor (yoksa zaten no-op).
    // "Benden sil" baska bir cihazimda yapildi - burada da kaybolsun.
    function handleDeletedForMe({ messageId }: { messageId: string }) {
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      setPinnedMessages((prev) => prev.filter((p) => p.message.id !== messageId));
    }
    function handleReplyAttached({ messageId, replyTo }: { messageId: string; replyTo: DMReply }) {
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, replyTo } : m)));
    }
    function handleDeletedForEveryone({ messageId }: { messageId: string }) {
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, deletedForEveryone: true } : m)));
    }
    function handlePinned({ messageId }: { messageId: string; pinnedBy: string; pinnedAt: number }) {
      const full = messagesRef.current.find((m) => m.id === messageId);
      if (!full) return;
      setPinnedMessages((prev) =>
        prev.some((p) => p.message.id === messageId) ? prev : [...prev, { message: full, pinnedBy: "", pinnedAt: Date.now() }]
      );
    }
    function handleUnpinned({ messageId }: { messageId: string }) {
      setPinnedMessages((prev) => prev.filter((p) => p.message.id !== messageId));
    }
    // deletedForEveryone/pinned/unpinned ile AYNI gerekce (withUserId yok,
    // sunucu her iki tarafa da yayinliyor) - bkz. consume_dm_voice_once RPC.
    function handleVoiceOnceConsumed({ messageId }: { messageId: string }) {
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, viewOnceConsumed: true, mediaUrl: undefined } : m)));
    }
    // handleVoiceOnceConsumed ile AYNI mantik, sadece foto/video icin -
    // bkz. consume_dm_media_once RPC (0039_dm_media_view_once.sql).
    function handleMediaOnceConsumed({ messageId }: { messageId: string }) {
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, viewOnceConsumed: true, mediaUrl: undefined } : m)));
    }
    // Karsi taraf (ya da kendi baska bir cihazimiz) ankete oy verince/
    // degistirince - GUNCEL oy sayilarini GERCEK ZAMANLI yansitir (bkz.
    // server/src/index.ts "dm:votePoll").
    function handlePollVote({ messageId, votes }: { messageId: string; votes: number[] }) {
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, pollVotes: votes } : m)));
    }
    socket.on("dm:message", handleMessage);
    socket.on("dm:message:self", handleOwnMessage);
    socket.on("dm:seen", handleSeen);
    socket.on("dm:expiry", handleExpiry);
    socket.on("dm:reaction", handleReaction);
    socket.on("dm:message:deletedForEveryone", handleDeletedForEveryone);
    socket.on("dm:message:replyAttached", handleReplyAttached);
    socket.on("dm:message:deletedForMe", handleDeletedForMe);
    socket.on("dm:message:pinned", handlePinned);
    socket.on("dm:message:unpinned", handleUnpinned);
    socket.on("dm:message:voiceOnceConsumed", handleVoiceOnceConsumed);
    socket.on("dm:message:mediaOnceConsumed", handleMediaOnceConsumed);
    socket.on("dm:pollVote", handlePollVote);
    function handleEdited({ message }: { message: DMMessage }) {
      applyEditedMessage(message);
    }
    socket.on("dm:message:edited", handleEdited);
    return () => {
      socket.off("dm:message:edited", handleEdited);
      socket.off("dm:message", handleMessage);
      socket.off("dm:message:self", handleOwnMessage);
      socket.off("dm:seen", handleSeen);
      socket.off("dm:expiry", handleExpiry);
      socket.off("dm:reaction", handleReaction);
      socket.off("dm:message:deletedForEveryone", handleDeletedForEveryone);
      socket.off("dm:message:replyAttached", handleReplyAttached);
      socket.off("dm:message:deletedForMe", handleDeletedForMe);
      socket.off("dm:message:pinned", handlePinned);
      socket.off("dm:message:unpinned", handleUnpinned);
      socket.off("dm:message:voiceOnceConsumed", handleVoiceOnceConsumed);
      socket.off("dm:pollVote", handlePollVote);
      socket.off("dm:message:mediaOnceConsumed", handleMediaOnceConsumed);
    };
  }, [peer.userId]);

  const messagesRef = useRef<DMMessage[]>([]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    // Yukari kaydirinca BASA eklenen eski sayfa da messages.length'i
    // degistirir - o durumda en alta INILMEZ (bkz. utils/olderMessages.ts).
    if (older.isPrepending()) return;
    // Yukarida eski mesajlari okurken KARSIDAN gelen mesaj beni en alta
    // atmaz ("en alta in" dugmesindeki sayac artar); kendi mesajimda inilir.
    const last = messages[messages.length - 1];
    if (last && last.fromUserId !== myUserId && jump.isAway()) return;
    if (messages.length) listRef.current?.scrollToEnd({ animated: true });
  }, [messages.length]);

  // Sohbet ilk açıldığında en eski mesajda kalmasın: mesajlar yüklendikten
  // sonraki ilk 1.5 sn boyunca liste boyutu her değiştiğinde (satırlar
  // ölçüldükçe, resimler yüklendikçe) animasyonsuz olarak en alta inilir.
  const initialScrollUntilRef = useRef(0);
  useEffect(() => {
    initialScrollUntilRef.current = 0;
  }, [peer.userId]);
  useEffect(() => {
    if (!loading && messages.length && initialScrollUntilRef.current === 0) {
      initialScrollUntilRef.current = Date.now() + 1500;
    }
  }, [loading, messages.length]);

  // Kilitli kayit cubugu acilinca (85px'ten 150px'e buyudugu icin) son
  // mesaj onun ALTINDA kalabiliyordu. IKI AYRI SORUN vardi: (1) cubuk
  // BUYUDUGU anda hemen kaydirinca layout henuz yeni yukseklige gore
  // yeniden olculmemis oluyordu, (2) scrollToEnd() - GERCEK olcumle
  // dogrulandi - contentContainerStyle'daki paddingBottom'u (5) HESABA
  // KATMIYOR, her zaman tam o kadar KISA kaliyor (son mesaj kutunun degil,
  // padding'in bitimine kadar kayiyor - yani bosluk hep "gorunmuyormus"
  // gibi kaliyordu). scrollToOffset'e COK BUYUK bir deger vermek, FlatList'i
  // kendi GERCEK (padding dahil) max kaydirma miktarina kirpmaya zorluyor.
  useEffect(() => {
    if (!recordingLocked) return;
    const delays = [0, 16, 50, 120, 250];
    const timeouts = delays.map((ms) =>
      setTimeout(() => listRef.current?.scrollToOffset({ offset: 999999, animated: false }), ms)
    );
    return () => timeouts.forEach(clearTimeout);
  }, [recordingLocked]);

  // Suresi dolan mesajlar ("Sure sonu" ayari) ekranda da zamanla kaybolsun
  // diye periyodik olarak "simdi"yi tazeliyoruz - filtreleme render sirasinda yapiliyor.
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);

  function placeholder(label: string) {
    showAlert(label, t("profile.comingSoon"));
  }

  // ---- Mesaj duzenleme (sadece kendi duz metin mesajim, ilk 15 dakika -
  // sunucu da ayni kurali uygular, bkz. 0068 edit_dm_message).
  const [editingMessage, setEditingMessage] = useState<DMMessage | null>(null);
  // Yarim kalan yazi sohbetten cikinca kaybolmaz (bkz. utils/draft.ts).
  useDraft(dmDraftKey(peer.userId), input, setInput, !editingMessage);
  function applyEditedMessage(message: DMMessage) {
    setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, text: message.text, editedAt: message.editedAt } : m)));
    setPinnedMessages((prev) =>
      prev.map((p) => (p.message.id === message.id ? { ...p, message: { ...p.message, text: message.text, editedAt: message.editedAt } } : p))
    );
  }
  function canEdit(message: DMMessage) {
    return (
      message.fromUserId === myUserId &&
      (!message.kind || message.kind === "text") &&
      !message.mediaUrl &&
      !message.deletedForEveryone &&
      Date.now() - message.createdAt < 15 * 60 * 1000
    );
  }
  function startEdit(message: DMMessage) {
    closeActionMenu();
    setReplyingTo(null);
    setEditingMessage(message);
    setInput(message.text);
  }
  function cancelEdit() {
    setEditingMessage(null);
    setInput("");
  }

  // Sunucu "blocked" derse (karsi taraf sadece arkadaslarindan mesaj aliyor
  // ya da beni engellemis) ham kelime yerine anlasilir bir aciklama goster.
  function sendErrorText(raw: unknown, fallback: string): string {
    if (raw === "blocked") return t("dm.cannotMessageBody");
    return typeof raw === "string" && raw ? raw : fallback;
  }

  function sendMessage() {
    if (!input.trim() || !myUserId) return;
    typingEmitter.stopTyping();
    const text = input.trim();
    if (editingMessage) {
      const target = editingMessage;
      setEditingMessage(null);
      setInput("");
      if (text === target.text) return;
      socket.emit("dm:editMessage", { withUserId: peer.userId, messageId: target.id, text }, (res: any) => {
        if (!res?.ok || !res.message) {
          showAlert(t("chat.editFailedTitle"), res?.error === "too_late" ? t("chat.editTooLate") : t("dm.genericSendErrorBody"));
          return;
        }
        applyEditedMessage(res.message);
      });
      return;
    }
    const replyTo = replyingTo;
    socket.emit("dm:send", { toUserId: peer.userId, text, replyTo }, (res: any) => {
      if (res?.ok) {
        setMessages((prev) => [...prev, res.message]);
        return;
      }
      // Gonderilemedi (orn. karsi taraf sadece arkadaslarindan mesaj kabul
      // ediyor ya da beni engellemis): sessizce kaybolmasin - nedenini soyle
      // ve yazilan metni geri koy.
      showAlert(t("dm.cannotMessageTitle"), res?.error === "blocked" ? t("dm.cannotMessageBody") : t("dm.genericSendErrorBody"));
      setInput((current) => (current ? current : text));
    });
    setInput("");
    setReplyingTo(null);
  }

  // Kullanici: "Galeri sayfası oluşturmalıyız" - uygulama ICI kendi galeri
  // izgara ekranimiz (GalleryPickerModal) her yerde ("Galeriden Seç" ve
  // hizli kamera ekranindaki galeri ikonu) OS'in kendi galerisi yerine
  // acilir. expo-media-library web'de cihaz galerisini LISTELEYEMEDIGI
  // icin (sadece native'de calisir) web'de eski ImagePicker akisina
  // duseriz.
  function pickImage() {
    if (Platform.OS === "web") {
      pickImageViaOsLibrary();
      return;
    }
    setAttachSheetVisible(false);
    setGalleryPickerVisible(true);
  }

  async function pickImageViaOsLibrary() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAlert(t("dm.permissionRequiredTitle"), t("dm.permissionRequiredBody"));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images", "videos"],
      quality: 0.7,
      allowsMultipleSelection: true,
      selectionLimit: 10,
    });
    if (result.canceled || !result.assets?.length) return;
    setAttachSheetVisible(false);
    const videos = result.assets.filter((a) => a.type === "video");
    const images = result.assets.filter((a) => a.type !== "video");
    if (images.length) setPendingImages((prev) => [...prev, ...images.map((a) => a.uri)]);
    if (videos.length) setVideoQueue((prev) => [...prev, ...videos.map((a) => ({ uri: a.uri, mimeType: a.mimeType }))]);
  }

  function handleGalleryPickerConfirm(picked: GalleryPickedAsset[]) {
    setGalleryPickerVisible(false);
    if (galleryPickerMode === "sticker") {
      setGalleryPickerMode("default");
      if (picked[0]) uploadCustomSticker(picked[0].uri);
      return;
    }
    if (galleryPickerMode === "gif") {
      setGalleryPickerMode("default");
      if (picked[0]) addGifFromPick(picked[0].uri, picked[0].type === "video", picked[0].duration ?? 0);
      return;
    }
    const videos = picked.filter((a) => a.type === "video");
    const images = picked.filter((a) => a.type === "image");
    if (images.length) setPendingImages((prev) => [...prev, ...images.map((a) => a.uri)]);
    if (videos.length) setVideoQueue((prev) => [...prev, ...videos.map((a) => ({ uri: a.uri, mimeType: a.mimeType }))]);
  }

  // Kullanici: "ikon dışında kutuya basınca kamerayı açsa" - bu ANLIK çekim
  // yolu, expo-camera'nin KENDI (OS kamera uygulamasini ACMADAN, sheet
  // icinde) CameraView'iyla tam kontrollu (deklansor/on-arka/flas) bir
  // ekran acar.
  async function startQuickCapture() {
    if (!cameraPermission?.granted) {
      const res = await requestCameraPermission();
      if (!res.granted) {
        showAlert(t("dm.permissionRequiredTitle"), t("dm.cameraPermissionRequiredBody"));
        return;
      }
    }
    cameraReadyRef.current = false;
    setQuickCameraReady(false);
    setQuickCameraFacing("back");
    setQuickCameraFlash("off");
    setCapturingQuickPhoto(false);
    setQuickCameraMode("photo");
    setIsRecordingVideo(false);
    setRecordingElapsedSec(0);
    if (recordingIntervalRef.current) {
      clearInterval(recordingIntervalRef.current);
      recordingIntervalRef.current = null;
    }
    setAttachSheetVisible(false);
    setQuickCaptureActive(true);
  }

  function handleQuickCameraReady() {
    cameraReadyRef.current = true;
    setQuickCameraReady(true);
  }

  function toggleQuickCameraFacing() {
    setQuickCameraFacing((f) => (f === "back" ? "front" : "back"));
  }

  function handleQuickGalleryPress() {
    setQuickCaptureActive(false);
    pickImage();
  }

  // Kamera ekranindaki son fotograf/video seridinde (CameraFilmstrip) bir
  // kucuk resme dokununca - GalleryPickerModal'daki tek tiklama ile AYNI
  // davranis, o TEK ogeyi dogrudan duzenleme/gonderme ekranina gotursun.
  function handleFilmstripPickAsset(asset: FilmstripPickedAsset) {
    setQuickCaptureActive(false);
    handleGalleryPickerConfirm([{ uri: asset.uri, type: asset.type, mimeType: asset.type === "video" ? "video/mp4" : "image/jpeg" }]);
  }

  function toggleQuickCameraFlash() {
    setQuickCameraFlash((f) => (f === "off" ? "on" : "off"));
  }

  function handleQuickShutterPress() {
    if (quickCameraMode === "video") {
      handleQuickVideoShutterPress();
    } else {
      handleQuickPhotoShutterPress();
    }
  }

  // expo-camera web'de "onCameraReady" ilk kareden ONCE de tetiklenebiliyor
  // ("not enough camera data" hatasi) - birkac deneme ile bekliyoruz.
  async function handleQuickPhotoShutterPress() {
    if (capturingQuickPhoto || !quickCameraReady) return;
    setCapturingQuickPhoto(true);
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const photo = await cameraRef.current?.takePictureAsync({ quality: 0.7 });
        if (photo?.uri) {
          setQuickCaptureActive(false);
          setCapturingQuickPhoto(false);
          setAttachSheetVisible(false);
          setPendingImages((prev) => [...prev, photo.uri]);
          return;
        }
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
    setCapturingQuickPhoto(false);
  }

  // Ilk basis KAYDI baslatir (recordAsync - sadece "stopRecording()"
  // cagrildiginda ya da maxDuration'a ulasinca COZULEN bir Promise), ikinci
  // basis kaydi durdurur. Web'de recordAsync HIC YOK (expo-camera'nin
  // ExpoCamera.web.tsx dosyasinda tanimli degil) - bu yuzden SADECE
  // native'de calisir.
  async function handleQuickVideoShutterPress() {
    if (!quickCameraReady) return;
    if (isRecordingVideo) {
      cameraRef.current?.stopRecording();
      return;
    }
    setIsRecordingVideo(true);
    setRecordingElapsedSec(0);
    if (recordingIntervalRef.current) clearInterval(recordingIntervalRef.current);
    recordingIntervalRef.current = setInterval(() => {
      setRecordingElapsedSec((s) => s + 1);
    }, 1000);
    try {
      const video = await cameraRef.current?.recordAsync({ maxDuration: 60 });
      if (video?.uri) {
        setQuickCaptureActive(false);
        setAttachSheetVisible(false);
        setVideoQueue((prev) => [...prev, { uri: video.uri, mimeType: "video/mp4" }]);
      }
    } catch {
      // kayit basarisiz/iptal - ekran acik kalir, kullanici tekrar deneyebilir
    } finally {
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }
      setIsRecordingVideo(false);
    }
  }

  function removePendingImage(index: number) {
    setPendingImages((prev) => prev.filter((_, i) => i !== index));
  }
  function replacePendingImage(index: number, uri: string) {
    setPendingImages((prev) => prev.map((u, i) => (i === index ? uri : u)));
  }

  // "chat-media" bucket'ina (avatars/gallery ile ayni desen, bkz.
  // 0015_chat_media.sql) kendi klasorune sirayla yukler, GERCEK toplam
  // yukleme yuzdesini hesaplar (bkz. utils/uploadWithProgress.ts), ardindan
  // her biri icin "dm:sendImage" emit eder - yazi (caption) sadece SON
  // fotografa ekleniyor.
  // --- Fotograf gonderme (WhatsApp duzeni; oda ekraniyla AYNI) -----------
  // "Gonder"e basilir basilmaz fotograf sohbete DUSER (cihazdaki dosyadan),
  // kosesinde yukleme isareti doner; onizleme hemen kapanir. Yukleme bitince
  // sunucudan gelen gercek mesaj ayni yerde yerini alir. Yuklenemezse
  // fotograf KAYBOLMAZ: kendiliginden 3 kez denenir, yine olmazsa balonda
  // "yeniden dene" isareti kalir, dokununca tekrar dener.
  const localImagesRef = useRef(new Map<string, { uri: string; caption?: string; viewOnce: boolean; onceSeconds?: number; reply?: DMReply | null }>());

  async function finishLocalImage(localId: string, upload: Promise<string>) {
    try {
      const mediaUrl = await upload;
      const job = localImagesRef.current.get(localId);
      if (!job) return;
      const res: any = await new Promise((resolve) =>
        socket.emit("dm:sendImage", { toUserId: peer.userId, mediaUrl: withOnceSeconds(mediaUrl, job.onceSeconds), caption: job.caption, viewOnce: job.viewOnce }, resolve)
      );
      if (!res?.ok || !res.message) throw new Error(res?.error || "send-failed");
      attachReply(res.message, job.reply);
      localImagesRef.current.delete(localId);
      setMessages((prev) => prev.filter((m) => m.id !== res.message.id).map((m) => (m.id === localId ? res.message : m)));
    } catch {
      setMessages((prev) => prev.map((m) => (m.id === localId ? { ...m, uploadState: "failed" as const } : m)));
    }
  }

  function retryLocalImage(localId: string) {
    const job = localImagesRef.current.get(localId);
    if (!job) return;
    setMessages((prev) => prev.map((m) => (m.id === localId ? { ...m, uploadState: "uploading" as const } : m)));
    finishLocalImage(localId, uploadChatImage(job.uri, (f) => setMsgUploadProgress(localId, f), localId));
  }

  // --- Video / dosya / muzik / sesli mesaj: fotografla AYNI duzen ---------
  // Gonderilir gonderilmez sohbete duser, yukleme arka planda surer; bitince
  // gercek mesaj yerini alir. Yuklenemezse kaybolmaz, dokununca yeniden
  // dener (yuklenmis dosya ikinci kez YUKLENMEZ, yalnizca gonderim denenir).
  const localJobsRef = useRef(new Map<string, () => Promise<any>>());
  // Yukleme halkasindaki IPTAL carpisi: yukleme kesilir (bkz.
  // utils/uploadProgress.ts), bekleyen is silinir, balon sohbetten kalkar.
  useEffect(
    () =>
      subscribeUploadCancel((localId) => {
        localJobsRef.current.delete(localId);
        localImagesRef.current.delete(localId);
        setMessages((prev) => prev.filter((m) => m.id !== localId));
      }),
    []
  );
  async function runLocalJob(localId: string) {
    const run = localJobsRef.current.get(localId);
    if (!run) return;
    try {
      const message = await run();
      localJobsRef.current.delete(localId);
      clearUploadProgress(localId);
      setMessages((prev) => (message ? prev.filter((m) => m.id !== message.id).map((m) => (m.id === localId ? message : m)) : prev.filter((m) => m.id !== localId)));
    } catch {
      setMessages((prev) => prev.map((m) => (m.id === localId ? { ...m, uploadState: "failed" as const } : m)));
    }
  }
  function sendLocal(fields: Record<string, unknown>, uri: string, ext: string, contentType: string, event: string, payload: Record<string, unknown>) {
    const reply = takeReply();
    const localId = `local-${Date.now()}-${randomFileToken()}`;
    let mediaUrl: string | null = null;
    localJobsRef.current.set(localId, async () => {
      if (!mediaUrl) mediaUrl = await uploadChatFile(uri, ext, contentType, (f) => setMsgUploadProgress(localId, f), localId);
      if (isUploadCancelled(localId)) throw new Error("upload_cancelled");
      const res: any = await new Promise((resolve) => socket.emit(event, { toUserId: peer.userId, mediaUrl, ...payload }, resolve));
      if (!res?.ok) throw new Error(res?.error || "send-failed");
      attachReply(res.message, reply);
      return res.message;
    });
    setMessages((prev) => [...prev, { id: localId, uploadState: "uploading", fromUserId: myUserId, fromName: "", text: "", replyTo: reply, createdAt: Date.now(), expiresAt: null, mediaUrl: uri, ...fields } as (typeof prev)[number]]);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 60);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 350);
    return runLocalJob(localId);
  }
  function retryLocalAny(localId: string) {
    if (localImagesRef.current.has(localId)) return retryLocalImage(localId);
    if (!localJobsRef.current.has(localId)) return;
    setMessages((prev) => prev.map((m) => (m.id === localId ? { ...m, uploadState: "uploading" as const } : m)));
    runLocalJob(localId);
  }
  retryLocalUpload = retryLocalAny;

  // Yazi (caption) sadece SON fotografa eklenir.
  async function sendPickedImage(caption: string, viewOnce: boolean, onceSeconds?: number) {
    if (!pendingImages.length || !myUserId) return;
    const uris = pendingImages;
    setPendingImages([]);
    const now = Date.now();
    const ids = uris.map((_, i) => `local-${now}-${i}-${randomFileToken()}`);
    // Yanit, gonderilen ilk fotografa baglanir.
    const imageReply = takeReply();
    uris.forEach((uri, i) =>
      localImagesRef.current.set(ids[i], { uri, caption: i === uris.length - 1 ? caption || undefined : undefined, viewOnce, onceSeconds, reply: i === 0 ? imageReply : null })
    );
    setMessages((prev) => [
      ...prev,
      ...uris.map(
        (uri, i) =>
          ({
            id: ids[i],
            uploadState: "uploading",
            fromUserId: myUserId,
            fromName: "",
            text: i === uris.length - 1 ? caption || "" : "",
            mediaUrl: uri,
            kind: "photo",
            viewOnce: viewOnce || undefined,
            replyTo: null,
            createdAt: now + i,
            expiresAt: null,
          }) as (typeof prev)[number]
      ),
    ]);
    // Yeni dusen fotograf gorunsun: onizleme kapanirken liste olcumu
    // gecikebildigi icin en alta kaydirma acikca (iki kez) yapilir.
    setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 60);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 350);
    // Yuklemeler AYNI ANDA baslar; sohbete secildikleri sirayla gonderilir.
    const uploads = uris.map((uri, i) => uploadChatImage(uri, (f) => setMsgUploadProgress(ids[i], f), ids[i]));
    uploads.forEach((u) => u.catch(() => {}));
    for (let i = 0; i < ids.length; i++) await finishLocalImage(ids[i], uploads[i]);
  }

  // Video - SendVideoSheet'te onizlenip (kirpma/sessize alma/hiz secenekleri
  // AYARLANDIKTAN sonra) gonderiliyor. Gercek dosya kesme/transcode YOK
  // (ffmpeg gibi bir kutuphane bu projede yok) - trim/mute/speed, mesajla
  // birlikte METADATA olarak gonderiliyor; oynatma tarafinda (alici/izleyici)
  // uygulanmasi ayri bir backend/oynatici guncellemesi gerektiriyor.
  async function sendPickedVideo(
    uri: string,
    mimeType: string | null | undefined,
    caption: string,
    meta: {
      muted: boolean;
      speed: number;
      trimStartMs: number;
      trimEndMs: number;
      rotationDeg: number;
      cropRegion: { x: number; y: number; width: number; height: number } | null;
      viewOnce: boolean;
      isGif: boolean;
    }
  ) {
    if (!myUserId) return;
    setUploadingVideo(true);
    setVideoUploadProgress(0);
    try {
      // "GIF" dugmesi acikken video GERCEK bir .gif dosyasina cevrilir
      // (bkz. ../utils/videoToGif.ts) ve emoji panelinden gonderilen
      // GIF'lerle AYNI turde (sticker + "gif-custom") gonderilir; boylece
      // karsi tarafta kendiliginden oynayan, sessiz bir GIF olarak gorunur.
      if (meta.isGif) {
        const gifUrl = await videoToGif(uri, meta, (pct) => setVideoUploadProgress(pct));
        await new Promise<void>((resolve, reject) => {
          socket.emit("dm:sendSticker", { toUserId: peer.userId, stickerId: "gif-custom", mediaUrl: gifUrl }, (res: any) => {
            if (res?.ok && res.message) {
              setMessages((prev) => [...prev, res.message]);
              resolve();
            } else reject(new Error(res?.error || t("dm.genericSendErrorBody")));
          });
        });
        setCustomGifs(await addCustomGif(gifUrl));
        setVideoQueue((prev) => prev.slice(1));
        return;
      }
      // Onizleme HEMEN kapanir; video sohbete duser, yukleme arkada surer.
      const ext = uri.split(".").pop()?.toLowerCase().split("?")[0] || "mp4";
      const contentType = mimeType || (ext === "mov" ? "video/quicktime" : "video/mp4");
      void sendLocal({ kind: "video", text: caption || "", viewOnce: meta.viewOnce || undefined }, uri, ext, contentType, "dm:sendVideo", {
            caption: caption || undefined,
            muted: meta.muted,
            speed: meta.speed,
            trimStartMs: meta.trimStartMs,
            trimEndMs: meta.trimEndMs,
            rotationDeg: meta.rotationDeg,
            cropRegion: meta.cropRegion,
            viewOnce: meta.viewOnce,
          });
      setVideoQueue((prev) => prev.slice(1));
    } catch (err: any) {
      showAlert(t("dm.sendFailedTitle"), err?.message || "Video gönderilirken bir hata oluştu.");
    } finally {
      setUploadingVideo(false);
      setVideoUploadProgress(0);
    }
  }

  // Kullanici: "konum için profesyonel şekilde seçebildiğimiz bir sayfa" -
  // ataç menüsundeki "Konum" satiri artik dogrudan GPS'i gondermiyor,
  // LocationPickerModal'i aciyor (harita uzerinde pin surukleyerek/arama
  // yaparak konum SECILIR). Gercek gonderim, kullanici o ekranda "Bu
  // Konumu Gönder"e basinca burasi cagrilir. RoomScreen'in surekli
  // guncellenen oda haritasiyla (room:location) KARISTIRILMASIN - bu
  // kalici, TEK SEFERLIK bir mesaj.
  function openLocationPicker() {
    setAttachSheetVisible(false);
    setLocationPickerVisible(true);
  }

  function handleLocationPickerConfirm(loc: PickedLocation) {
    setLocationPickerVisible(false);
    socket.emit(
      "dm:sendLocation",
      { toUserId: peer.userId, latitude: loc.latitude, longitude: loc.longitude },
      (res: any) => {
        if (res?.ok && res.message) setMessages((prev) => [...prev, res.message]);
        else if (!res?.ok) showAlert(t("dm.sendFailedTitle"), sendErrorText(res?.error, t("dm.genericSendErrorBody")));
      }
    );
  }

  // Kullanici: "dosyalarımız gözüksün altalta birde dahili depolama tuşu
  // olsun" - "Dosya" ekrani iki secenek sunuyor: (1) bu cihazda daha once
  // secilmis dosyalarin yerel listesi (Son Dosyalar - recentFiles.ts,
  // AsyncStorage'da saklanir); (2) "Dahili Depolama" butonu - cihazin
  // GERCEK sistem dosya tarayicisini (DocumentPicker) acar.
  //
  // Kullanici: "Basılı tutunca seçsin galerideki gibi... toplu
  // yollayabilelim" - GalleryPickerModal ile AYNI desen: Son Dosyalar
  // satirina TEK dokunus o dosyayi DOGRUDAN onizlemeye gotursun (eskisi
  // gibi), UZUN basis coklu SECIM modunu acip isaretler; basliktaki
  // gonder oku secilenleri onizlemeye tasir, oradan TOPLU gonderilir.
  function openFilePreview() {
    setAttachSheetVisible(false);
    setPendingAttachKind("file");
    setPendingFiles([]);
    setRecentSelectionMode(false);
    setSelectedRecentUris([]);
    setFilePreviewVisible(true);
    getRecentFiles().then(setRecentFiles);
  }

  // Kullanici: "Müzik için müzik seçme ekranıda yapalım aynı dosya ekranı
  // gibi çalışsın" - "Müzik" ek menusu artik Dosya ile BIREBIR AYNI akis:
  // Dahili Depolama (ses dosyasi filtreli) + Son Müzikler listesi, uzun
  // basis coklu secim + dogrudan gonderim (bkz. asagidaki pickMusicFile/
  // handlePressRecentMusic/confirmMusicSelection).
  function openMusicPicker() {
    setAttachSheetVisible(false);
    setPendingAttachKind("music");
    setPendingFiles([]);
    setMusicSelectionMode(false);
    setSelectedMusicUris([]);
    setFilePreviewVisible(true);
    getRecentMusic().then(setRecentMusic);
  }

  function pickFile() {
    DocumentPicker.getDocumentAsync({ multiple: false }).then((result) => {
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      setPendingFiles([{ uri: asset.uri, name: asset.name, size: asset.size, mimeType: asset.mimeType }]);
      setFileCaption("");
      addRecentFile({ uri: asset.uri, name: asset.name, size: asset.size, mimeType: asset.mimeType }).then(setRecentFiles);
    });
  }

  function pickMusicFile() {
    DocumentPicker.getDocumentAsync({ type: "audio/*", multiple: false }).then((result) => {
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      setPendingFiles([{ uri: asset.uri, name: asset.name, size: asset.size, mimeType: asset.mimeType }]);
      setFileCaption("");
      addRecentMusic({ uri: asset.uri, name: asset.name, size: asset.size, mimeType: asset.mimeType }).then(setRecentMusic);
    });
  }

  function toggleRecentSelection(uri: string) {
    setSelectedRecentUris((prev) => {
      const next = prev.includes(uri) ? prev.filter((u) => u !== uri) : [...prev, uri];
      if (next.length === 0) setRecentSelectionMode(false);
      return next;
    });
  }

  function handlePressRecent(file: RecentFileEntry) {
    if (recentSelectionMode) {
      toggleRecentSelection(file.uri);
      return;
    }
    setPendingFiles([{ uri: file.uri, name: file.name, size: file.size, mimeType: file.mimeType }]);
    setFileCaption("");
  }

  function handleLongPressRecent(file: RecentFileEntry) {
    if (!recentSelectionMode) setRecentSelectionMode(true);
    toggleRecentSelection(file.uri);
  }

  function exitRecentSelection() {
    setRecentSelectionMode(false);
    setSelectedRecentUris([]);
  }

  // Kullanici: "Hiç çoklu seçim dosyasını buraya yönlendirmeseydik direk
  // yolluyordu ne güzel" - onizleme ekranina yonlendirme GERI ALINDI:
  // secim modunda gonder okuna basinca secili dosyalar yine onizlemeye
  // UGRAMADAN dogrudan yuklenip gonderiliyor (bkz. sendFilesDirect).
  function confirmRecentSelection() {
    const chosen = recentFiles
      .filter((f) => selectedRecentUris.includes(f.uri))
      .map((f) => ({ uri: f.uri, name: f.name, size: f.size, mimeType: f.mimeType }));
    if (!chosen.length) return;
    sendFilesDirect(chosen);
  }

  async function sendFilesDirect(filesToSend: PickedFileAsset[]) {
    if (!filesToSend.length || !myUserId) return;
    setFilePreviewVisible(false);
    setPendingFiles([]);
    setRecentSelectionMode(false);
    setSelectedRecentUris([]);
    // Her dosya hemen sohbete duser, yukleme arka planda surer.
    for (const asset of filesToSend) {
      const ext = asset.name.split(".").pop()?.toLowerCase() || "bin";
      const info = { fileName: asset.name, fileSize: asset.size, mimeType: asset.mimeType };
      void sendLocal({ kind: "file", ...info }, asset.uri, ext, asset.mimeType || "application/octet-stream", "dm:sendFile", info);
    }
  }

  function toggleMusicSelection(uri: string) {
    setSelectedMusicUris((prev) => {
      const next = prev.includes(uri) ? prev.filter((u) => u !== uri) : [...prev, uri];
      if (next.length === 0) setMusicSelectionMode(false);
      return next;
    });
  }

  function handlePressRecentMusic(file: RecentFileEntry) {
    if (musicSelectionMode) {
      toggleMusicSelection(file.uri);
      return;
    }
    setPendingFiles([{ uri: file.uri, name: file.name, size: file.size, mimeType: file.mimeType }]);
    setFileCaption("");
  }

  function handleLongPressRecentMusic(file: RecentFileEntry) {
    if (!musicSelectionMode) setMusicSelectionMode(true);
    toggleMusicSelection(file.uri);
  }

  function exitMusicSelection() {
    setMusicSelectionMode(false);
    setSelectedMusicUris([]);
  }

  // Dosya'daki confirmRecentSelection/sendFilesDirect ile AYNI mantik -
  // secili parcalar onizlemeye UGRAMADAN dogrudan yuklenip gonderilir,
  // sadece "dm:sendMusic" kullanilir.
  function confirmMusicSelection() {
    const chosen = recentMusic
      .filter((f) => selectedMusicUris.includes(f.uri))
      .map((f) => ({ uri: f.uri, name: f.name, size: f.size, mimeType: f.mimeType }));
    if (!chosen.length) return;
    sendMusicFilesDirect(chosen);
  }

  async function sendMusicFilesDirect(filesToSend: PickedFileAsset[]) {
    if (!filesToSend.length || !myUserId) return;
    setFilePreviewVisible(false);
    setPendingFiles([]);
    setMusicSelectionMode(false);
    setSelectedMusicUris([]);
    // Her dosya hemen sohbete duser, yukleme arka planda surer.
    for (const asset of filesToSend) {
      const ext = asset.name.split(".").pop()?.toLowerCase() || "bin";
      const info = { fileName: asset.name, fileSize: asset.size, mimeType: asset.mimeType };
      void sendLocal({ kind: "music", ...info }, asset.uri, ext, asset.mimeType || "application/octet-stream", "dm:sendMusic", info);
    }
  }

  function cancelPendingFile() {
    if (sendingFile) return;
    setFilePreviewVisible(false);
    setPendingFiles([]);
    setFileCaption("");
    setRecentSelectionMode(false);
    setSelectedRecentUris([]);
    setMusicSelectionMode(false);
    setSelectedMusicUris([]);
  }

  // Kullanici: "dosyaların gözüktüğü dosya seçtiğimiz ekranı [dedim]" -
  // onizlemedeyken geri ok artik dogrudan TUM ekrani KAPATMIYOR, once
  // Dahili Depolama/Son Dosyalar LISTESINE donuyor (iki asamali geri).
  function backToFileList() {
    if (sendingFile) return;
    setPendingFiles([]);
    setFileCaption("");
  }

  async function confirmSendFile() {
    const asset = pendingFiles[0];
    if (!asset || !myUserId) return;
    const isMusic = pendingAttachKind === "music";
    const caption = fileCaption.trim() || undefined;
    // Onizleme HEMEN kapanir; dosya sohbete duser, yukleme arkada surer.
    setFilePreviewVisible(false);
    setPendingFiles([]);
    setFileCaption("");
    setPendingAttachKind("file");
    const ext = asset.name.split(".").pop()?.toLowerCase() || "bin";
    const info = { fileName: asset.name, fileSize: asset.size, mimeType: asset.mimeType };
    void sendLocal({ kind: isMusic ? "music" : "file", ...info, text: caption || "" }, asset.uri, ext, asset.mimeType || "application/octet-stream", isMusic ? "dm:sendMusic" : "dm:sendFile", { ...info, caption });
  }

  // Mikrofon dugmesi: TIKLAYINCA kayit baslar (composer yerine kayit cubugu
  // gosterilir, bkz. asagidaki JSX), cop kutusuyla vazgecilir, gonder
  // ikonuyla "chat-media"ya yuklenip dm:sendVoice ile gonderilir.
  async function startVoiceRecording() {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      showAlert(t("dm.permissionRequiredTitle"), t("dm.micPermissionRequiredBody"));
      return;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await audioRecorder.prepareToRecordAsync();
    audioRecorder.record();
    waveHistoryRef.current = [];
    waveSeqRef.current = 0;
    lastMeteringTickRef.current = -1;
    setVoiceRecording(true);
    setRecordingLocked(false);
    voiceSeg.begin();
    setVoiceOnceView(false);
  }

  async function cancelVoiceRecording() {
    await voiceSeg.cancel();
    setVoiceRecording(false);
    setRecordingLocked(false);
  }

  // Kilitli (elden serbest) moddayken kayda ara ver / devam et - expo-audio
  // sesi diskte TUTUYOR, pause() sonrasi record() ile KALDIGI YERDEN devam
  // ediyor (yeni bir dosya ACMIYOR).
  function pauseResumeRecording() {
    if (voiceSeg.paused) void voiceSeg.resume();
    else void voiceSeg.pause(recorderState.durationMillis);
  }

  async function sendVoiceRecording() {
    const viewOnce = voiceOnceView;
    // Duraklatilip devam edilmis kayitta parcalar tek dosyada birlesir.
    const parts = await voiceSeg.finish(recorderState.durationMillis);
    setVoiceRecording(false);
    setRecordingLocked(false);
    if (parts.length === 0 || !myUserId) return;
    setVoiceOnceView(false);
    // Sesli mesaj hemen sohbete duser, yukleme arka planda surer.
    for (const part of parts) {
      void sendLocal({ kind: "voice", durationMs: part.durationMs, viewOnce: viewOnce || undefined }, part.uri, "m4a", "audio/m4a", "dm:sendVoice", { durationMs: part.durationMs, viewOnce });
    }
  }

  // Tek-gorunumluk sesli mesaj ilk kez oynatilmaya baslandiginda (bkz.
  // VoiceMessageBubble onPlay) cagrilir - sunucuya "tuket" der, basarili
  // olursa HEM alici HEM gonderen sokete yayinlanan "dm:message:
  // voiceOnceConsumed" ile mesaj listesi guncellenir (bkz. yukaridaki
  // handleVoiceOnceConsumed). consumedOnceRef, ag gecikmesi sirasinda
  // ayni mesaja TEKRAR tiklanirsa birden fazla istek atilmasini onler.
  const consumedOnceRef = useRef<Set<string>>(new Set());
  function handleConsumeVoiceOnce(messageId: string) {
    if (consumedOnceRef.current.has(messageId)) return;
    consumedOnceRef.current.add(messageId);
    socket.emit("dm:consumeVoiceOnce", { withUserId: peer.userId, messageId }, (res: any) => {
      if (!res?.ok) consumedOnceRef.current.delete(messageId);
    });
  }

  // handleConsumeVoiceOnce ile AYNI mantik (ayni consumedOnceRef'i paylasir -
  // mesaj id'leri zaten tum turler arasinda benzersiz), sadece foto/video
  // ilk kez TAM EKRAN acildiginda (bkz. ChatImageBubble/VideoMessageBubble
  // onOpen) cagirilir.
  function handleConsumeMediaOnce(messageId: string) {
    if (consumedOnceRef.current.has(messageId)) return;
    consumedOnceRef.current.add(messageId);
    socket.emit("dm:consumeMediaOnce", { withUserId: peer.userId, messageId }, (res: any) => {
      if (!res?.ok) consumedOnceRef.current.delete(messageId);
    });
  }

  function insertEmoji(emoji: string) {
    setInput((prev) => prev + emoji);
  }

  // Etiket (cikartma/sticker) sekmesi - WhatsApp/Telegram'daki gibi birine
  // basmak metne EKLEMEZ, dogrudan kendi basina bir mesaj olarak GONDERIR.
  // Bundle edilmis hazir paket cikartmalari icin yuklenecek bir medya YOK,
  // sadece stickerId tasinir (bkz. ../data/stickerPacks.ts). "Çıkartma
  // oluştur" ile eklenmis kisisel bir cikartma ise zaten DAHA ONCE
  // yuklenip gercek bir URL kazandigi icin (bkz. createSticker) mediaUrl
  // olarak gonderilir.
  function sendSticker(stickerId: string | null, mediaUrl: string | null) {
    if (!myUserId) return;
    setEmojiPanelVisible(false);
    const reply = takeReply();
    socket.emit("dm:sendSticker", { toUserId: peer.userId, stickerId: stickerId ?? undefined, mediaUrl: mediaUrl ?? undefined }, (res: any) => {
      if (res?.ok && res.message) {
        setMessages((prev) => [...prev, res.message]);
        attachReply(res.message, reply);
      }
      else if (!res?.ok) showAlert(t("dm.sendFailedTitle"), sendErrorText(res?.error, t("dm.genericSendErrorBody")));
    });
  }

  // "Çıkartma oluştur" - kullanicinin KENDI yukledigi bir gorsel, bundle
  // edilmis hazir paketlerin aksine HER istemcide mevcut DEGILDIR, bu
  // yuzden fotograf/dosya gondermedeki (bkz. confirmSendFile) AYNI sekilde
  // chat-media bucket'ina yuklenip GERCEK bir public URL kazanir - boylece
  // karsi taraf da gorebilir. Yuklendikten sonra kisisel "Benim
  // Çıkartmalarım" listesine (bkz. ../utils/customStickers.ts) eklenir,
  // tekrar tekrar gonderilebilsin diye tekrar yuklenmesi GEREKMEZ.
  async function uploadCustomSticker(uri: string) {
    if (!myUserId) return;
    setCreatingSticker(true);
    try {
      const arrayBuffer = await uriToArrayBuffer(uri);
      const ext = uri.split(".").pop()?.toLowerCase().split("?")[0] || "png";
      const path = `${myUserId}/${Date.now()}-sticker-${randomFileToken()}.${ext}`;
      await uploadWithProgress("chat-media", path, arrayBuffer, ext === "png" ? "image/png" : "image/jpeg", () => {});
      const { data: publicUrlData } = supabase.storage.from("chat-media").getPublicUrl(path);
      const next = await addCustomSticker(publicUrlData.publicUrl);
      setCustomStickers(next);
    } catch (err: any) {
      showAlert(t("dm.sendFailedTitle"), sendErrorText(err?.message, t("dm.genericSendErrorBody")));
    } finally {
      setCreatingSticker(false);
    }
  }

  // Kullanici: "Cihazın galerisi niye açılsın galeriden seç sayfamız var
  // bizim" - "Galeriden Seç" (pickImage) ile AYNI platform ayrimi:
  // native'de uygulama ICI GalleryPickerModal'i acar (bkz. galleryPickerMode
  // + handleGalleryPickerConfirm), web'de GalleryPickerModal GERCEK foto
  // listeleyemedigi icin (bkz. GalleryPickerModal.tsx ustundeki not) eski
  // ImagePicker.launchImageLibraryAsync akisina duser.
  async function createSticker() {
    if (!myUserId || creatingSticker) return;
    if (Platform.OS !== "web") {
      setGalleryPickerMode("sticker");
      setGalleryPickerVisible(true);
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAlert(t("dm.permissionRequiredTitle"), t("dm.permissionRequiredBody"));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9 });
    if (result.canceled || !result.assets?.[0]) return;
    uploadCustomSticker(result.assets[0].uri);
  }

  // "Kendi GIF'ini ekle" - createSticker ile AYNI akis (uygulama ICI
  // GalleryPickerModal, bkz. yukarisi), tek fark: kalite SIKISTIRMA
  // UYGULANMAZ (quality: 1, allowsEditing yok) - JPEG/PNG'nin aksine bir
  // GIF'in kare kare animasyonu sikistirma/yeniden kodlama sirasinda
  // bozulabilir, bu yuzden dosya oldugu gibi yuklenir.
  async function uploadCustomGif(uri: string, isVideo = false) {
    if (!myUserId) return;
    setCreatingGif(true);
    try {
      const arrayBuffer = await uriToArrayBuffer(uri);
      const { ext, contentType } = gifUploadInfo(uri, isVideo);
      const path = `${myUserId}/${Date.now()}-gif-${randomFileToken()}.${ext}`;
      await uploadWithProgress("chat-media", path, arrayBuffer, contentType, () => {});
      const { data: publicUrlData } = supabase.storage.from("chat-media").getPublicUrl(path);
      const next = await addCustomGif(publicUrlData.publicUrl);
      setCustomGifs(next);
    } catch (err: any) {
      showAlert(t("dm.sendFailedTitle"), sendErrorText(err?.message, t("dm.genericSendErrorBody")));
    } finally {
      setCreatingGif(false);
    }
  }

  async function createGif() {
    if (!myUserId || creatingGif) return;
    if (Platform.OS !== "web") {
      setGalleryPickerMode("gif");
      setGalleryPickerVisible(true);
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAlert(t("dm.permissionRequiredTitle"), t("dm.permissionRequiredBody"));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images", "videos"], quality: 1 });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    addGifFromPick(asset.uri, asset.type === "video", (asset.duration ?? 0) / 1000);
  }
  // Videodan GIF: kisa video sessiz ve surekli donen bir klip olarak eklenir.
  function addGifFromPick(uri: string, isVideo: boolean, durationSeconds: number) {
    // Uzun video reddedilmez: onizleme ekrani acilir, kullanici en fazla
    // 15 saniyelik bolumu secer (bkz. components/GifFromVideoSheet.tsx).
    if (isVideo && durationSeconds > GIF_MAX_VIDEO_SECONDS) {
      setGifVideoUri(uri);
      return;
    }
    uploadCustomGif(uri, isVideo);
  }

  function startReply(message: DMMessage, quickText?: string) {
    if (typeof quickText !== "string") setEditingMessage(null);
    const reply = {
      text: message.text,
      fromName: message.fromUserId === myUserId ? t("dm.you") : message.fromName,
      kind: message.kind,
      // Tek-gorunumlukse GERCEK mediaUrl'i cevaba HIC koymuyoruz (sizdirmamak
      // icin) - ReplyPreviewContent sadece "viewOnce" bayragina bakip rozet+
      // tur etiketi gosteriyor, gercek icerige ihtiyaci yok.
      mediaUrl: message.viewOnce ? undefined : message.mediaUrl,
      viewOnce: message.viewOnce,
      stickerId: message.stickerId,
    };
    // Fotograf izleme ekranindaki yanit kutusundan gelen metin: mesaj
    // cubuguna ugramadan DOGRUDAN bu mesaja yanit olarak gonderilir.
    if (typeof quickText === "string" && quickText.trim()) {
      socket.emit("dm:send", { toUserId: peer.userId, text: quickText.trim(), replyTo: reply }, (res: any) => {
        if (res?.ok) setMessages((prev) => [...prev, res.message]);
        else showAlert(t("dm.cannotMessageTitle"), res?.error === "blocked" ? t("dm.cannotMessageBody") : t("dm.genericSendErrorBody"));
      });
      return;
    }
    setReplyingTo(reply);
  }

  // Basili tutma menusu (Yanitla/Kopyala/Sabitle/Ilet/Sil) - bkz.
  // 0037_dm_message_actions.sql.
  function openActionMenu(message: DMMessage) {
    if (message.deletedForEveryone) return;
    setActionMenuMessage(message);
  }
  // Android GERI tusu: acik bir panel varsa once ONU kapat; hicbiri acik
  // degilse tus her zamanki gibi ekrandan cikar.
  const backTargetOpen =
    quickCaptureActive ||
    emojiPanelVisible ||
    Boolean(actionMenuMessage) ||
    searchVisible ||
    Boolean(editingMessage) ||
    attachSheetVisible ||
    galleryPickerVisible ||
    locationPickerVisible ||
    filePreviewVisible ||
    contactPickerVisible ||
    pollComposerVisible ||
    menuVisible;
  useAndroidBack(backTargetOpen, () => {
    if (quickCaptureActive) setQuickCaptureActive(false);
    else if (emojiPanelVisible) setEmojiPanelVisible(false);
    else if (actionMenuMessage) closeActionMenu();
    else if (pollComposerVisible) setPollComposerVisible(false);
    else if (filePreviewVisible) setFilePreviewVisible(false);
    else if (locationPickerVisible) setLocationPickerVisible(false);
    else if (galleryPickerVisible) setGalleryPickerVisible(false);
    else if (contactPickerVisible) setContactPickerVisible(false);
    else if (attachSheetVisible) setAttachSheetVisible(false);
    else if (menuVisible) setMenuVisible(false);
    else if (searchVisible) {
      setSearchVisible(false);
      setSearchQuery("");
    } else if (editingMessage) cancelEdit();
  });

  function closeActionMenu() {
    setActionMenuMessage(null);
    setExtraSelected([]);
  }
  async function handleCopy(message: DMMessage) {
    closeActionMenu();
    await Clipboard.setStringAsync(message.text || "");
  }
  function handleDeleteForMe(message: DMMessage) {
    closeActionMenu();
    showAlert(t("dm.deleteForMeConfirmTitle"), t("dm.deleteForMeConfirmBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("dm.actionDeleteForMe"),
        style: "destructive",
        onPress: () => {
          socket.emit("dm:deleteMessage", { withUserId: peer.userId, messageId: message.id, forEveryone: false }, (res: any) => {
            if (res?.ok) {
              setMessages((prev) => prev.filter((m) => m.id !== message.id));
              setPinnedMessages((prev) => prev.filter((p) => p.message.id !== message.id));
            }
          });
        },
      },
    ]);
  }
  function handleDeleteForEveryone(message: DMMessage) {
    closeActionMenu();
    showAlert(t("dm.deleteForEveryoneConfirmTitle"), t("dm.deleteForEveryoneConfirmBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("dm.actionDeleteForEveryone"),
        style: "destructive",
        onPress: () => {
          socket.emit("dm:deleteMessage", { withUserId: peer.userId, messageId: message.id, forEveryone: true }, () => {});
        },
      },
    ]);
  }
  function handlePinToggle(message: DMMessage) {
    closeActionMenu();
    const isPinned = pinnedMessages.some((p) => p.message.id === message.id);
    if (isPinned) {
      socket.emit("dm:unpinMessage", { withUserId: peer.userId, messageId: message.id }, () => {});
    } else {
      socket.emit("dm:pinMessage", { withUserId: peer.userId, messageId: message.id }, () => {});
    }
  }
  // Foto izleyicideki (PhotoViewerModal.tsx) "İlet" ile AYNI ekran:
  // FriendsScreen'i inviteMode + hideInviteExtras ile bir kisi secici olarak
  // acar - kendi arkadas listesini/arama/coklu secimini kendisi yonetir,
  // biz sadece secilen kisilere forwardTarget'i gonderiyoruz.
  function openForwardPicker(message: DMMessage) {
    closeActionMenu();
    setForwardTarget(message);
  }
  function forwardToUsers(ids: string[]) {
    const { userIds, groupIds } = splitForwardTargets(ids);
    if (!forwardTarget || ids.length === 0) return;
    // Coklu secimde mesajlar sirayla iletilir.
    const list = [forwardTarget, ...forwardMore];
    const sendNext = (i: number) => {
      if (i >= list.length) {
        setForwardTarget(null);
        setForwardMore([]);
        return;
      }
      socket.emit("dm:forwardMessage", { toUserIds: userIds, toGroupIds: groupIds, message: list[i] }, () => sendNext(i + 1));
    };
    sendNext(0);
  }

  // "Kişi" ek menusu - aramaya kisi eklerken kullanilan AYNI FriendsScreen
  // (inviteMode + hideInviteExtras, bkz. asagidaki Modal), burada secilen
  // HER arkadas kendi kisi karti olarak bu sohbete (peer'a) gonderilir.
  function openContactPicker() {
    setAttachSheetVisible(false);
    setContactPickerVisible(true);
  }
  function sendContacts(userIds: string[]) {
    if (!userIds.length) return;
    setContactPickerVisible(false);
    userIds.forEach((sharedUserId) => {
      socket.emit("dm:sendContact", { toUserId: peer.userId, sharedUserId }, (res: any) => {
        if (res?.ok && res.message) setMessages((prev) => [...prev, res.message]);
        else if (!res?.ok) showAlert(t("dm.sendFailedTitle"), sendErrorText(res?.error, t("dm.genericSendErrorBody")));
      });
    });
  }

  // "Anket" ek menusu.
  function openPollComposer() {
    setAttachSheetVisible(false);
    setPollComposerVisible(true);
  }
  // Kullanici: "Ama o ankette fotoğraf ekleme özelliğide vardı" - secenek
  // fotograflari (varsa) gondermeden ONCE "chat-media" bucket'ina (foto
  // mesajlariyla AYNI desen) yukleniyor, sonuc URL'leri "dm:sendPoll"a
  // optionImages olarak gidiyor.
  async function sendPoll(question: string, options: string[], optionImages: (string | null)[]) {
    if (!myUserId || sendingPoll) return;
    setSendingPoll(true);
    try {
      const uploadedImages: (string | null)[] = [];
      for (const uri of optionImages) {
        if (!uri) {
          uploadedImages.push(null);
          continue;
        }
        const arrayBuffer = await uriToArrayBuffer(uri);
        const ext = uri.split(".").pop()?.toLowerCase() || "jpg";
        const path = `${myUserId}/${Date.now()}-poll-${randomFileToken()}.${ext}`;
        await uploadWithProgress("chat-media", path, arrayBuffer, "image/jpeg", () => {});
        const { data: publicUrlData } = supabase.storage.from("chat-media").getPublicUrl(path);
        uploadedImages.push(publicUrlData.publicUrl);
      }
      const hasImages = uploadedImages.some((u) => u !== null);
      socket.emit(
        "dm:sendPoll",
        { toUserId: peer.userId, question, options, optionImages: hasImages ? uploadedImages : undefined },
        (res: any) => {
          if (res?.ok && res.message) {
            setMessages((prev) => [...prev, res.message]);
            setPollComposerVisible(false);
          } else if (!res?.ok) {
            showAlert(t("dm.sendFailedTitle"), sendErrorText(res?.error, t("dm.genericSendErrorBody")));
          }
        }
      );
    } catch (err: any) {
      showAlert(t("dm.sendFailedTitle"), sendErrorText(err?.message, t("dm.genericSendErrorBody")));
    } finally {
      setSendingPoll(false);
    }
  }
  // Bir anket secenegine dokununca - KENDI ekranimizi iyimser (optimistic)
  // guncelliyoruz, sunucudan gelen ack'teki GERCEK sayilarla (digerinin
  // ayni anda verdigi oyu da yansitir) ustune yaziyoruz; karsi tarafa
  // "dm:pollVote" ile GERCEK ZAMANLI iletilir (bkz. yukaridaki handlePollVote).
  function votePoll(messageId: string, optionIndex: number) {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId || !m.pollOptions) return m;
        const prevVote = m.myPollVote;
        if (prevVote === optionIndex) return m;
        const votes = [...(m.pollVotes ?? new Array(m.pollOptions.length).fill(0))];
        if (prevVote != null) votes[prevVote] = Math.max(0, votes[prevVote] - 1);
        votes[optionIndex] = (votes[optionIndex] ?? 0) + 1;
        return { ...m, myPollVote: optionIndex, pollVotes: votes };
      })
    );
    socket.emit("dm:votePoll", { withUserId: peer.userId, messageId, optionIndex }, (res: any) => {
      if (res?.ok && res.votes) setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, pollVotes: res.votes } : m)));
    });
  }

  // Medya listesinden (fotograf izleyicideki "Sohbette Göster") ana sohbette
  // o mesaja kaydirir.
  function scrollToMessage(id: string) {
    const index = displayItems.findIndex((d) => (d.type === "single" ? d.message.id === id : d.photos.some((p) => p.id === id)));
    if (index === -1) return;
    pendingScrollMessageId.current = id;
    listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
  }

  // Bir mesaja CIFT TIKLAYINCA Ayarlar'da secilen hizli tepki emojisini
  // gonderir/geri alir (ayni emojiye ikinci cift-tik tepkiyi kaldirir).
  function handleMessageTap(message: DMMessage) {
    if (actionMenuMessage) {
      // Secim modu: dokunmak mesaji secime ekler / secimden cikarir.
      if (message.deletedForEveryone) return;
      if (message.id === actionMenuMessage.id) {
        if (extraSelected.length > 0) {
          setActionMenuMessage(extraSelected[0]);
          setExtraSelected(extraSelected.slice(1));
        } else closeActionMenu();
      } else {
        setExtraSelected((prev) => (prev.some((m) => m.id === message.id) ? prev.filter((m) => m.id !== message.id) : [...prev, message]));
      }
      return;
    }
    const now = Date.now();
    const last = lastTapRef.current[message.id] || 0;
    lastTapRef.current[message.id] = now;
    if (now - last > 300) return;
    const next = message.myReaction === quickReactionEmoji ? null : quickReactionEmoji;
    setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, myReaction: next } : m)));
    socket.emit("dm:react", { withUserId: peer.userId, messageId: message.id, emoji: next });
  }

  // Basili tutunca cikan hizli tepki kutusu: ayni emojiye tekrar basmak
  // tepkiyi geri alir (cift tiklamayla AYNI kayit yolu).
  function reactWithEmoji(message: DMMessage, emoji: string) {
    const next = message.myReaction === emoji ? null : emoji;
    setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, myReaction: next } : m)));
    socket.emit("dm:react", { withUserId: peer.userId, messageId: message.id, emoji: next });
  }

  function chooseExpiry(ms: number | null) {
    socket.emit("dm:setExpiry", { withUserId: peer.userId, ms }, (res: any) => {
      if (res?.ok) setExpiresAfterMs(ms);
    });
    setExpiryVisible(false);
  }

  async function toggleMute() {
    const next = !muted;
    setMuted(next);
    // Bildirimi GERCEKTEN susturan ayar sunucuda (bkz. DMListScreen toggleMuted).
    getSocket().emit("dm:setMuted", { userId: peer.userId, muted: next }, () => {});
    if (next) await AsyncStorage.setItem(muteStorageKey, "1");
    else await AsyncStorage.removeItem(muteStorageKey);
  }

  // Butun "Bildir" dugmeleri ortak sikayet penceresini acar (sebep secimi).
  function openPeerReport() {
    openReport({ targetUserId: peer.userId, targetName: peer.name, contextType: "dm", contextId: peer.userId });
  }

  function submitReport() {
    const reason = reportReason.trim();
    if (!reason) return;
    socket.emit("report:submit", { targetUserId: peer.userId, reason }, (res: any) => {
      if (res?.ok) showAlert(t("dm.reportSentTitle"), t("dm.reportSentBody"));
      else showAlert(t("dm.reportFailedTitle"), t("dm.reportFailedBody"));
    });
    setReportReason("");
    setReportVisible(false);
  }

  const notExpired = messages.filter((m) => !m.expiresAt || m.expiresAt > nowTick);
  const visibleMessages =
    searchVisible && searchQuery.trim()
      ? notExpired.filter((m) => m.text.toLowerCase().includes(searchQuery.trim().toLowerCase()))
      : notExpired;
  const displayItems = groupConsecutivePhotos(visibleMessages);
  const mediaMessages = notExpired.filter((m) => !!m.mediaUrl && m.kind !== "voice" && m.kind !== "file" && m.kind !== "sticker");
  // Uye bilgisi ekranindaki ataç ikonunun actigi "Dosyalar" sekmesi icin -
  // bkz. DmInfoOpenParams.fileMessages.
  const fileMessages = notExpired.filter((m) => m.kind === "voice" || m.kind === "location" || m.kind === "file");
  const expiryOptions = getExpiryOptions(t);
  const expiryLabel = expiryOptions.find((o) => o.ms === expiresAfterMs)?.label ?? t("dm.expiryOff");

  const menuItems: { label: string; icon: React.ReactNode; danger?: boolean; onPress: () => void }[] = [
    { label: t("dm.menuSearch"), icon: <Icon name="search" size={16} color={TEXT} />, onPress: () => setSearchVisible(true) },
    { label: t("dm.menuExpiry"), icon: <Clock size={16} color={TEXT} />, onPress: () => setExpiryVisible(true) },
    {
      label: muted ? t("dm.menuUnmute") : t("dm.menuMute"),
      icon: muted ? <Bell size={16} color={TEXT} /> : <BellOff size={16} color={TEXT} />,
      onPress: toggleMute,
    },
    { label: t("dm.menuReport"), icon: <TriangleAlert size={16} color={theme.danger} />, danger: true, onPress: openPeerReport },
  ];

  // Basili tutma menusunun icerigi - mesaja gore degisir: "Herkesten Sil"
  // sadece kendi mesajimizda, "Ilet" aramalarda (kind="call") gorunmuyor.
  // Ust bardaki secim-modu ikonlari - bkz. asagidaki header render'i. Tek
  // bir Sil ikonu var (iki ayri cop kutusu yerine): kendi mesajimizsa
  // "benden/herkesten" secimini SORAN bir onay (handleDeleteTap), degilse
  // dogrudan "benden sil" onayi.
  function handleDeleteTap(message: DMMessage) {
    closeActionMenu();
    const isMine = message.fromUserId === myUserId;
    if (!isMine) {
      handleDeleteForMe(message);
      return;
    }
    showAlert(t("dm.deleteChooseTitle"), t("dm.deleteChooseBody"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("dm.actionDeleteForMe"), style: "destructive", onPress: () => handleDeleteForMe(message) },
      { text: t("dm.actionDeleteForEveryone"), style: "destructive", onPress: () => handleDeleteForEveryone(message) },
    ]);
  }
  const actionMenuItems: { label: string; icon: React.ReactNode; danger?: boolean; onPress: () => void }[] = (() => {
    const m = actionMenuMessage;
    if (!m) return [];
    if (extraSelected.length > 0) {
      // Birden fazla mesaj secili: yalnizca hepsine uygulanabilen islemler.
      const all = [m, ...extraSelected].sort((a, b) => a.createdAt - b.createdAt);
      return [
        {
          label: t("dm.actionCopy"),
          icon: <Copy size={21} color={TEXT} />,
          onPress: () => {
            closeActionMenu();
            Clipboard.setStringAsync(all.map((x) => x.text || "").filter(Boolean).join("\n")).catch(() => {});
          },
        },
        {
          label: t("dm.actionForward"),
          icon: <Icon name="undoArrow" size={21} color={TEXT} />,
          onPress: () => {
            const list = all.filter((x) => (x.kind as string) !== "call" && (x.kind as string) !== "system");
            closeActionMenu();
            if (list.length === 0) return;
            setForwardMore(list.slice(1));
            setForwardTarget(list[0]);
          },
        },
        {
          label: t("dm.actionDeleteForMe"),
          icon: <Trash2 size={21} color="#FF4D4F" />,
          danger: true,
          onPress: () => {
            closeActionMenu();
            showAlert(t("dm.deleteForMeConfirmTitle"), t("dm.deleteForMeConfirmBody"), [
              { text: t("common.cancel"), style: "cancel" },
              {
                text: t("dm.actionDeleteForMe"),
                style: "destructive",
                onPress: () =>
                  all.forEach((x) =>
                    socket.emit("dm:deleteMessage", { withUserId: peer.userId, messageId: x.id, forEveryone: false }, (res: any) => {
                      if (res?.ok) {
                        setMessages((prev) => prev.filter((y) => y.id !== x.id));
                        setPinnedMessages((prev) => prev.filter((pm) => pm.message.id !== x.id));
                      }
                    })
                  ),
              },
            ]);
          },
        },
      ];
    }
    const isPinned = pinnedMessages.some((p) => p.message.id === m.id);
    // Ikon boyutu ust bardaki sesli arama (Phone) ikonuyla AYNI (25) olsun
    // diye. Yanitla/Ilet, foto izleyicideki (PhotoViewerModal) ile AYNI ikon:
    // "undoArrow" (dogal yonu saga - Ilet), yatayda ters cevrilince Yanitla.
    const items: { label: string; icon: React.ReactNode; danger?: boolean; onPress: () => void }[] = [
      {
        label: t("dm.actionReply"),
        icon: (
          <View style={{ transform: [{ scaleX: -1 }] }}>
            <Icon name="undoArrow" size={21} color={TEXT} />
          </View>
        ),
        // Foto izleyicideki Yanitla ile AYNI: cevap cubugunu acar VE secim
        // modundan (digerleri gibi) cikar - eskiden sadece startReply
        // cagrilip secim modu ACIK kaliyordu.
        onPress: () => {
          startReply(m);
          closeActionMenu();
        },
      },
      { label: t("dm.actionCopy"), icon: <Copy size={21} color={TEXT} />, onPress: () => handleCopy(m) },
      {
        label: isPinned ? t("dm.actionUnpin") : t("dm.actionPin"),
        icon: isPinned ? <PinOff size={21} color={TEXT} /> : <Pin size={21} color={TEXT} />,
        onPress: () => handlePinToggle(m),
      },
    ];
    if (canEdit(m)) items.splice(1, 0, { label: t("chat.actionEdit"), icon: <Pencil size={20} color={TEXT} />, onPress: () => startEdit(m) });
    if (m.kind !== "call") {
      items.push({ label: t("dm.actionForward"), icon: <Icon name="undoArrow" size={21} color={TEXT} />, onPress: () => openForwardPicker(m) });
    }
    items.push({ label: t("dm.actionDeleteForMe"), icon: <Trash2 size={21} color={theme.danger} />, danger: true, onPress: () => handleDeleteTap(m) });
    return items;
  })();

  // Kilitli kayit cubugundaki ses dalgasi icin GERCEK mikrofon seviyesi
  // (recorderState.metering, dBFS - isMeteringEnabled ile acildi) her yeni
  // tick'te (durationMillis degisince) biriktiriliyor. -60dB..0dB araligi
  // 0..1'e, oradan da 4..18px cubuk yuksekligine esleniyor.
  if (voiceRecording && recorderState.durationMillis !== lastMeteringTickRef.current) {
    lastMeteringTickRef.current = recorderState.durationMillis;
    const db = typeof recorderState.metering === "number" ? recorderState.metering : -60;
    const norm = Math.max(0, Math.min(1, (db + 60) / 60));
    waveHistoryRef.current = [...waveHistoryRef.current, norm].slice(-RECORD_WAVE_KEEP);
    waveSeqRef.current += 1;
  }
  const waveHeights = Array.from({ length: WAVE_BAR_COUNT }, (_, i) => {
    const idx = waveHistoryRef.current.length - WAVE_BAR_COUNT + i;
    const norm = idx >= 0 ? waveHistoryRef.current[idx] : 0;
    return 4 + norm * 14;
  });

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <ChatWallpaper top={st(92)} />
      <View style={styles.header}>
        {actionMenuMessage ? (
          <>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("back")} onPress={closeActionMenu} hitSlop={10} style={{ marginTop: scalePx(1) }}>
              <BackIcon color="#FFFFFF" />
            </TouchableOpacity>
            <View style={styles.headerSelectionCount}>
              <Text style={styles.headerSelectionCountText}>{1 + extraSelected.length}</Text>
            </View>
            {actionMenuItems.map((item) => (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={item.label} key={item.label} onPress={item.onPress} hitSlop={10}>
                {item.icon}
              </TouchableOpacity>
            ))}
          </>
        ) : (
          <>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.back")} onPress={onBack} hitSlop={10} style={{ marginTop: scalePx(1) }}>
              <BackIcon color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.headerProfileTouch}
              activeOpacity={0.75}
              disabled={!onOpenInfo}
              onPress={() =>
                onOpenInfo?.({ peerAvatarUrl, muted, mediaMessages, fileMessages, onShowInChat: scrollToMessage, onToggleMute: toggleMute })
              }
            >
              <View style={{ marginLeft: scalePx(-1) }}>
                <Avatar name={peer.name} avatarUrl={peerAvatarUrl} size={38} />
              </View>
              <View style={styles.headerTextBlock}>
                <View style={styles.headerNameRow}>
                  {/* Uzun isim alt satirlara tasip basligi buyutmesin - tek satir, sonu "..." */}
                  <Text style={[styles.headerName, { flexShrink: 1 }]} numberOfLines={1}>
                    {peer.name}
                  </Text>
                </View>
                {/* Isim altindaki satir - oncelik sirasi: "yazıyor…" > "çevrimiçi"
                    > "son görülme ..." > (gizliyse / bilinmiyorsa) kullanici adi. */}
                {peerTyping ? (
                  <Text style={[styles.headerHandle, styles.headerStatusActive]} numberOfLines={1}>
                    {t("chat.typing")}
                  </Text>
                ) : presence?.visible && presence.online ? (
                  <Text style={[styles.headerHandle, styles.headerStatusActive]} numberOfLines={1}>
                    {t("chat.online")}
                  </Text>
                ) : presence?.visible && presence.lastSeenAt ? (
                  <Text style={styles.headerHandle} numberOfLines={1}>
                    {formatLastSeen(presence.lastSeenAt, i18n.language, t)}
                  </Text>
                ) : peer.handle ? (
                  <Text style={styles.headerHandle} numberOfLines={1}>
                    @{peer.handle}
                  </Text>
                ) : null}
              </View>
            </TouchableOpacity>
            {!!onStartVideoCall && (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.videoCall")} onPress={() => onStartVideoCall(peerAvatarUrl)} hitSlop={10}>
                <VideoLineIcon size={23} color={TEXT} strokeWidth={2} />
              </TouchableOpacity>
            )}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.call")}
              onPress={() => (onStartVoiceCall ? onStartVoiceCall(peerAvatarUrl) : placeholder(t("dm.callAction")))}
              hitSlop={10}
            >
              <Phone size={21} color={TEXT} />
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.more")} onPress={() => setMenuVisible(true)} hitSlop={10}>
              <MoreVertical size={23} color={TEXT} />
            </TouchableOpacity>
          </>
        )}
      </View>

      {searchVisible && (
        <View style={styles.searchBar}>
          <Icon name="search" size={15} color={theme.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t("dm.searchPlaceholder")}
            placeholderTextColor={theme.textMuted}
            autoFocus
          />
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("closeSearch")}
            onPress={() => {
              setSearchVisible(false);
              setSearchQuery("");
            }}
            hitSlop={8}
          >
            <X size={16} color={theme.textMuted} />
          </TouchableOpacity>
        </View>
      )}

      {expiresAfterMs !== null && (
        <TouchableOpacity style={styles.expiryBanner} onPress={() => setExpiryVisible(true)}>
          <Icon name="clock" size={13} color={ACCENT} />
          <Text style={styles.expiryBannerText}>{t("dm.expiryBannerText", { duration: expiryLabel })}</Text>
        </TouchableOpacity>
      )}

      {pinnedMessages.length > 0 &&
        (() => {
          // Sohbetteki konumuna gore eskiden yeniye siralanmis liste -
          // pinnedCursor bunun icinde su an gosterilen mesaji isaret eder.
          const orderedPins = [...pinnedMessages].sort((a, b) => a.message.createdAt - b.message.createdAt);
          const cursor = Math.min(pinnedCursor, orderedPins.length - 1);
          const shown = orderedPins[cursor].message;
          return (
            <TouchableOpacity
              style={styles.pinnedBanner}
              activeOpacity={0.75}
              onPress={() => {
                scrollToMessage(shown.id);
                setPinnedCursor(cursor === 0 ? orderedPins.length - 1 : cursor - 1);
              }}
            >
              <View style={styles.pinnedBannerQuote}>
                <Pin size={18} color="#FFFFFF" />
                <View style={styles.pinnedBannerQuoteText}>
                  <ReplyPreviewContent
                    fromName={shown.fromUserId === myUserId ? t("dm.you") : shown.fromName}
                    text={shown.text}
                    kind={shown.kind}
                    mediaUrl={shown.mediaUrl}
                    callIsVideo={shown.callIsVideo}
                    viewOnce={shown.viewOnce}
                    viewOnceConsumed={shown.viewOnceConsumed}
                    stickerId={shown.stickerId}
                    variant="bubble"
                  />
                </View>
                <Text style={styles.pinnedBannerCounter}>
                  {cursor + 1}/{orderedPins.length}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })()}

      <View style={styles.listWrap}>
      <FlatList
        ref={listRef}
        data={displayItems}
        keyExtractor={(d) => (d.type === "single" ? d.message.id : d.id)}
        contentContainerStyle={[styles.listContent, recordingLocked && styles.listContentLocked]}
        {...older.listProps}
        onScroll={(e) => {
          older.onScroll(e);
          jump.onScroll(e);
        }}
        scrollEventThrottle={32}
        onContentSizeChange={(w, h) => {
          if (older.handleContentSizeChange(w, h)) return;
          if (Date.now() < initialScrollUntilRef.current) {
            listRef.current?.scrollToOffset({ offset: 999999, animated: false });
          }
        }}
        onScrollToIndexFailed={(info) => {
          listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
          const id = pendingScrollMessageId.current;
          if (id) setTimeout(() => scrollToMessage(id), 100);
        }}
        ListEmptyComponent={
          loading ? <LoadingView /> : undefined
        }
        ListHeaderComponent={
          // "Sifreleme" notu sohbetin EN BASINDA durur - daha eski sayfa
          // varken gosterilmez (yerine, yuklenirken kucuk bir donen isaret).
          older.hasMore ? (
            <View style={styles.olderLoadingRow}>{older.loadingOlder && <Spinner place="gonderButonlari" size="small" color="#FFFFFF" />}</View>
          ) : (
            <View style={styles.encryptionNoticeWrap}>
              <View style={styles.encryptionNotice}>
                <View style={styles.encryptionNoticeRow}>
                  <View style={styles.encryptionNoticeIconWrap}>
                    <LockClosedIcon size={12} color="#FFFFFF" />
                  </View>
                  <Text style={styles.encryptionNoticeText}>{t("dm.encryptionNotice")}</Text>
                </View>
              </View>
            </View>
          )
        }
        ListFooterComponent={peerTyping ? <ChatTypingBubble /> : undefined}
        renderItem={({ item: displayItem, index }) => {
          // Tarih basligi: bu satir bir onceki satirdan FARKLI bir gundeyse
          // (ya da yuklu ilk satirsa) ustune "Bugün / Dün / 12 Aralık" kutusu
          // konur. Yeni gunun ilk mesaji onceki gunun mesajiyla "ayni
          // gonderen" diye birlestirilmez (kuyruk/bosluk yeniden baslar).
          const prevDisplayRaw = displayItems[index - 1];
          const rowTs = displayItem.type === "single" ? displayItem.message.createdAt : displayItem.photos[0].createdAt;
          const prevTs = prevDisplayRaw ? (prevDisplayRaw.type === "single" ? prevDisplayRaw.message.createdAt : prevDisplayRaw.createdAt) : null;
          const newDay = prevTs === null || dayKey(prevTs) !== dayKey(rowTs);
          const prevDisplay = newDay ? undefined : prevDisplayRaw;
          const row = (() => {
          const prevFromUserId = prevDisplay ? (prevDisplay.type === "single" ? prevDisplay.message.fromUserId : prevDisplay.fromUserId) : undefined;
          if (displayItem.type === "photoGroup") {
            const isMine = displayItem.fromUserId === myUserId;
            const grouped = !!prevFromUserId && prevFromUserId === displayItem.fromUserId;
            let groupCaption: string | null = null;
            for (let k = displayItem.photos.length - 1; k >= 0; k--) {
              const p = displayItem.photos[k];
              if (p.text && p.text !== "📷 Fotoğraf") {
                groupCaption = p.text;
                break;
              }
            }
            return (
              <View
                style={[
                  styles.messageRow,
                  isMine ? styles.messageRowMine : styles.messageRowTheirs,
                  !grouped && styles.messageRowNewGroup,
                ]}
              >
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[styles.bubbleWrap, styles.bubbleWrapPhoto]}
                  onPress={() => {}}
                  onLongPress={() => {
                    // Henuz gonderilmemis fotografta islem menusu acilmaz.
                    if (displayItem.photos.some((ph) => ph.uploadState)) return;
                    openActionMenu(displayItem.photos[displayItem.photos.length - 1]);
                  }}
                >
                  <View
                    style={[
                      styles.bubble,
                      isMine ? styles.bubbleMine : styles.bubbleTheirs,
                      !grouped && (isMine ? styles.bubbleMineFirst : styles.bubbleTheirsFirst),
                      styles.bubblePhotoPad,
                    ]}
                  >
                    {!grouped && <BubbleTail color={isMine ? BUBBLE_MINE_COLOR : "#1E293B"} mine={isMine} />}
                    <PhotoGridBubble
                      photos={displayItem.photos.map((p) => ({ uri: p.mediaUrl! }))}
                      size={280}
                      senderName={displayItem.photos[0].fromName}
                      sentAt={displayItem.createdAt}
                      onReply={(text?: string, index?: number) => startReply(displayItem.photos[index ?? -1] ?? displayItem.photos[displayItem.photos.length - 1], text)}
                      onReport={openPeerReport}
                    />
                    {/* Birlikte gonderilen fotograflar: herhangi biri hala
                        yukleniyorsa/yuklenemediyse ayni kose isareti. */}
                    {displayItem.photos.some((ph) => ph.uploadState) && (
                      <TouchableOpacity
                        accessibilityRole="button"
                        activeOpacity={0.7}
                        onPress={() =>
                          displayItem.photos.some((ph) => ph.uploadState === "uploading")
                            ? displayItem.photos.filter((ph) => ph.uploadState === "uploading").forEach((ph) => cancelUpload(ph.id))
                            : displayItem.photos.filter((ph) => ph.uploadState === "failed").forEach((ph) => retryLocalUpload(ph.id))
                        }
                        hitSlop={10}
                        style={styles.uploadBadge}
                      >
                        {displayItem.photos.some((ph) => ph.uploadState === "uploading") ? (
                          <UploadIndicator id={displayItem.photos.find((ph) => ph.uploadState === "uploading")?.id} size={40} color="#FFFFFF" />
                        ) : (
                          <RotateCw size={24} color="#FFFFFF" strokeWidth={2.2} />
                        )}
                      </TouchableOpacity>
                    )}
                    {!!groupCaption && (
                      <Text style={styles.mediaCaption}>
                        {groupCaption}
                        <Text style={styles.metaInlineSpacer}>
                          {"\u00A0\u00A0\u00A0" + formatMessageTime(displayItem.createdAt, i18n.language) + (isMine ? "\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0" : "")}
                        </Text>
                      </Text>
                    )}
                    <View style={[styles.metaRow, groupCaption ? styles.metaRowInline : styles.metaRowPhotoOverlay]}>
                      <View style={styles.metaRowRight}>
                        <Text style={styles.metaTime}>{formatMessageTime(displayItem.createdAt, i18n.language)}</Text>
                        {isMine && (
                          <MaterialIcons
                            name={displayItem.createdAt <= seenUpTo ? "done-all" : "done"}
                            size={scalePx(16)}
                            color={displayItem.createdAt <= seenUpTo ? "#FFFFFF" : "rgba(255,255,255,0.65)"}
                          />
                        )}
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
              </View>
            );
          }
          const item = displayItem.message;
          const isMine = item.fromUserId === myUserId;
          const seen = isMine && item.createdAt <= seenUpTo;
          // Oda sohbetindeki (RoomScreen.tsx) gruplama ile AYNI mantik: arka
          // arkaya gelen mesajlarda gonderici avatari sadece grubun ilkinde
          // gosterilir, devaminda bubble hizasini bozmamak icin ayni genislikte
          // bos bir spacer konur, satirlar arasi bosluk da daraltilir.
          const groupedWithPrevSingle = !!prevFromUserId && prevFromUserId === item.fromUserId;
          return (
            <DMBubbleRow
              reactionGroups={[
                ...(item.peerReaction ? [{ emoji: item.peerReaction, reactors: [{ fromName: peer.name, fromAvatarUrl: peerAvatarUrl }] }] : []),
                ...(item.myReaction ? [{ emoji: item.myReaction, reactors: [{ fromName: t("dm.you"), fromAvatarUrl: myAvatarUrl }] }] : []),
              ]}
              item={item}
              isMine={isMine}
              groupedWithPrev={groupedWithPrevSingle}
              seen={seen}
              onTap={() => handleMessageTap(item)}
              onReply={(text?: string) => startReply(item, text)}
              onReport={openPeerReport}
              onShowInChat={() => scrollToMessage(item.id)}
              onLongPress={() => openActionMenu(item)}
              onConsumeVoiceOnce={handleConsumeVoiceOnce}
              onConsumeMediaOnce={handleConsumeMediaOnce}
              onVotePoll={votePoll}
            />
          );
          })();
          // Basili tutulan mesajin HEMEN USTUNDE hizli tepki kutusu.
          const pressed = displayItem.type === "single" && extraSelected.length === 0 && actionMenuMessage?.id === displayItem.message.id ? displayItem.message : null;
          const reactionBar = pressed ? (
            <QuickReactionBar
              mine={pressed.fromUserId === myUserId}
              current={pressed.myReaction}
              onPick={(emoji) => {
                reactWithEmoji(pressed, emoji);
                closeActionMenu();
              }}
            />
          ) : null;
          const rowIds = displayItem.type === "single" ? [displayItem.message.id] : displayItem.photos.map((ph) => ph.id);
          const unreadPill = unreadDivider && rowIds.includes(unreadDivider.id) ? <ChatInfoPill label={t("viewer.unreadDivider", { n: unreadDivider.count })} /> : null;
          const selPrevSender = prevDisplay ? (prevDisplay.type === "single" ? prevDisplay.message.fromUserId : prevDisplay.fromUserId) : undefined;
          const selGrouped = !!selPrevSender && selPrevSender === (displayItem.type === "single" ? displayItem.message.fromUserId : displayItem.fromUserId);
          // Onceki satir da seciliyse (araya tarih/okunmamis ayraci girmediyse)
          // vurgu aradaki boslugu da kaplar: secili mesajlar tek parca gorunur.
          const selIds = actionMenuMessage ? [actionMenuMessage.id, ...extraSelected.map((m) => m.id)] : [];
          const selPrevIds = prevDisplay ? (prevDisplay.type === "single" ? [prevDisplay.message.id] : prevDisplay.photos.map((ph) => ph.id)) : [];
          const selJoinPrev = !newDay && !unreadPill && selPrevIds.some((id) => selIds.includes(id));
          const shownRow = !!actionMenuMessage && extraSelected.length > 0 && (rowIds.includes(actionMenuMessage.id) || extraSelected.some((m) => rowIds.includes(m.id))) ? (
            <View>
              <View pointerEvents="none" style={[styles.rowSelected, { top: selGrouped || selJoinPrev ? -2 : 6 }]} />
              {row}
            </View>
          ) : row;
          if (!newDay && !reactionBar && !unreadPill) return shownRow;
          return (
            <>
              {newDay && <ChatInfoPill label={formatDayLabel(rowTs, i18n.language, t)} />}
              {unreadPill}
              {reactionBar}
              {shownRow}
            </>
          );
        }}
      />
        <ChatJumpButton visible={jump.visible} newCount={jump.newCount} onPress={jump.jump} />
      </View>

      <View
        ref={registerBottomBar("DM")}
        style={[
          styles.inputBar,
          (replyingTo || editingMessage) && styles.inputBarWithReply,
          voiceRecording && recordingLocked && styles.inputBarLockedWrap,
          { paddingBottom: messageBarBottomPad },
        ]}
      >
        {voiceRecording && !recordingLocked && (
          <Animated.View pointerEvents="none" style={[styles.recordLockHintWrap, { transform: [{ translateY: recordDragY }] }]}>
            <View style={{ marginTop: scalePx(5), alignItems: "center" }}>
              <LockClosedIcon size={17} color="#FFFFFF" strokeWidth={2} />
              <ChevronUp size={15} color="#FFFFFF" style={{ marginTop: scalePx(-2) }} />
            </View>
          </Animated.View>
        )}
        {voiceRecording && recordingLocked ? (
          // Kilitli mod: sagi solu tam kaplayan, 100px yukseklikte, ekranin
          // ALTINA TAM OTURAN tek parca bir cubuk (pill + ayri yuvarlak
          // dugme YOK artik - WhatsApp'in kilitli kayit cubugu gibi).
          <View style={styles.recordingLockedBar}>
            <View style={[styles.recordLockedTopRow]}>
              {recordingPaused && voiceSeg.canPreview ? (
                // Duraklatilinca sure yerine oynat/durdur tusu (cop kutusunun
                // tam ustunde); sure saga, tek-gonderimlik isaretinin soluna gecer.
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={voiceSeg.previewPlaying ? t("dm.recordListenStop") : t("dm.recordListen")} onPress={voiceSeg.togglePreview} hitSlop={8} style={styles.recordPreviewBtn}>
                  {voiceSeg.previewPlaying ? <Square size={19} color="#FFFFFF" fill="#FFFFFF" strokeWidth={1.9} /> : <Play size={24} color="#FFFFFF" fill="#FFFFFF" strokeWidth={1.9} />}
                </TouchableOpacity>
              ) : (
                <View style={{ height: scalePx(46), justifyContent: "center", marginLeft: scalePx(12) }}>
                <Text style={[styles.recordingTimeLocked, { transform: [{ translateY: -1 }] }]}>
                  {formatRecordingTime(voiceSeg.totalMs(recorderState.durationMillis))}
                </Text>
              </View>
              )}
              <LiveRecordWave samples={waveHistoryRef.current} seq={waveSeqRef.current} color={MUTED} />
              {recordingPaused && voiceSeg.canPreview && (
                <Text style={styles.recordPausedTime}>{formatRecordingTime(voiceSeg.totalMs(recorderState.durationMillis))}</Text>
              )}
              {/* Tek-gonderimlik anahtari - basilmadan once "G" (noktali
                  halka), basilinca "H" (dolu daire) gorunur - kullanicinin
                  gonderdigi iki referans gorsel, siyah alpha'ya cevrilerek
                  (bkz. CustomIcons.tsx VoiceOnce*Icon). */}
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("viewOnce")}
                onPress={() => setVoiceOnceView((v) => !v)}
                hitSlop={8}
                style={{ width: scalePx(46), height: scalePx(46), alignItems: "center", justifyContent: "center" }}
              >
                {voiceOnceView ? (
                  <VoiceOnceFilledIcon size={52} color="#FFFFFF" />
                ) : (
                  <VoiceOnceRingIcon size={52} color={MUTED} />
                )}
              </TouchableOpacity>
            </View>
            <View style={styles.recordLockedBottomRow}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("deleteRecording")}
                onPress={cancelVoiceRecording}
                hitSlop={8}
                style={styles.recordDeleteGlass}>
                <Trash2 size={20} color="#FF6B6D" strokeWidth={1.9} />
              </TouchableOpacity>
              <TouchableOpacity onPress={pauseResumeRecording} hitSlop={8} style={styles.recordPausePill}>
                {recordingPaused ? <Play size={18} color="#E5E7EB" fill="#E5E7EB" strokeWidth={1.9} /> : <Pause size={18} color="#E5E7EB" fill="#E5E7EB" strokeWidth={1.9} />}
                <Text style={[styles.recordPausePillText, { transform: [{ translateY: 1 }] }]}>
                  {recordingPaused ? t("dm.recordResume") : t("dm.recordPause")}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.send")} style={styles.recordSendBtn} onPress={sendVoiceRecording} disabled={sendingVoice} hitSlop={8}>
                {sendingVoice ? <Spinner place="gonderButonlari" size="small" color="#141210" /> : <View style={{ transform: [{ translateX: -1 }, { translateY: 1 }] }}><Send size={22} color="#141210" strokeWidth={2.1} /></View>}
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
            {/* Mikrofon dugmesi (asagida) surukleme sirasinda AYNI DOM
                node'unda kalmali - "voiceRecording" true olunca farkli bir
                JSX dalina gecip yeniden mount olursa (eskiden boyleydi)
                tarayici o anda devam eden fare/dokunma yakalamasini
                kaybediyor (PanResponder terminate oluyor, surukleme
                koptugu icin kayit otomatik iptal oluyordu). Bu yuzden pill
                ICERIGI duruma gore degisse de, sag alttaki yuvarlak dugme
                TEK bir JSX konumunda tutuluyor. */}
            <View
              style={[
                styles.inputPill,
                voiceRecording ? styles.inputPillNormal : replyingTo || editingMessage ? styles.inputPillWithReply : styles.inputPillNormal,
                voiceRecording && styles.recordingPill,
              ]}
            >
              {voiceRecording ? (
                <>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("deleteRecording")} onPress={cancelVoiceRecording} hitSlop={8}>
                    <Trash2 size={20} color={MUTED} />
                  </TouchableOpacity>
                  <View style={styles.recordingDot} />
                  <Text style={styles.recordingTime}>{formatRecordingTime(voiceSeg.totalMs(recorderState.durationMillis))}</Text>
                  <View style={{ flex: 1 }} />
                  {/* GERCEK sebep marginLeft degil - onceki solundaki
                      "flex:1" bosluk dolduruyucu, bu ogeye verilen HER
                      marginLeft'i otomatik olarak TELAFI EDIP (kendi
                      genisligini o kadar ARTTIRIP) gorsel kaymayi iptal
                      ediyordu. "transform: translateX" ise layout
                      hesabina KATILMADIGI icin (sadece gorsel) bu sorunu
                      yasamiyor - sabit kayma icin AYNI transform dizisine
                      ikinci bir translateX ekleniyor. */}
                  <Animated.Text
                    style={[
                      styles.recordCancelHintText,
                      {
                        opacity: recordCancelHintOpacity,
                        transform: [{ translateX: Animated.add(recordDragX, -15) }],
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {"‹ " + t("dm.recordSlideToCancel")}
                  </Animated.Text>
                </>
              ) : (
                <>
                  {editingMessage && (
                    <View style={styles.replyPreviewCard}>
                      <View style={styles.replyBarAccent} />
                      <View style={styles.replyBarText}>
                        <Text style={styles.editingCardTitle}>{t("chat.editingTitle")}</Text>
                        <Text style={styles.editingCardText} numberOfLines={1}>
                          {editingMessage.text}
                        </Text>
                      </View>
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.close")} onPress={cancelEdit} hitSlop={8} style={styles.replyBarClose}>
                        <Icon name="close" size={16} color={MUTED} />
                      </TouchableOpacity>
                    </View>
                  )}
                  {replyingTo && (
                    <View style={styles.replyPreviewCard}>
                      <View style={styles.replyBarAccent} />
                      <View style={styles.replyBarText}>
                        <ReplyPreviewContent
                          fromName={replyingTo.fromName}
                          text={replyingTo.text}
                          kind={replyingTo.kind}
                          mediaUrl={replyingTo.mediaUrl}
                          viewOnce={replyingTo.viewOnce}
                          stickerId={replyingTo.stickerId}
                          variant="composer"
                        />
                      </View>
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.cancelReply")} onPress={() => setReplyingTo(null)} hitSlop={8} style={styles.replyBarClose}>
                        <Icon name="close" size={16} color={MUTED} />
                      </TouchableOpacity>
                    </View>
                  )}
                  <View style={[styles.inputIconsRow, replyingTo || editingMessage ? styles.inputIconsRowStacked : styles.inputIconsRowNormal]}>
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.emoji")}
                      onPress={() => {
                        Keyboard.dismiss();
                        setAttachSheetVisible(false);
                        setEmojiPanelVisible((v) => !v);
                      }}
                      hitSlop={6}
                      style={styles.barSlot}
                    >
                      <View style={styles.barGlassBig}>
                        <Smile size={24} color="#E5E7EB" strokeWidth={1.9} />
                      </View>
                    </TouchableOpacity>
                    <View style={styles.chatInputWrap}>
                    {/* Yuksekligi olcmek icin yazinin gorunmez kopyasi. */}
                    <Text style={styles.chatInputMirror} pointerEvents="none" onLayout={(e) => setChatTextHeight(e.nativeEvent.layout.height)}>
                      {input + "\u200b"}
                    </Text>
                    <TextInput
                      style={[styles.input, { height: chatInputHeight }]}
                      multiline
                      scrollEnabled
                      // Tarayicida Enter gonderir, Shift+Enter alt satira gecer.
                      onKeyPress={(e) => {
                        const ev = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
                        if (Platform.OS === "web" && ev.key === "Enter" && !ev.shiftKey) {
                          (e as unknown as { preventDefault?: () => void }).preventDefault?.();
                          sendMessage();
                        }
                      }}
                      value={input}
                      onChangeText={(v) => {
                        setInput(v);
                        typingEmitter.notifyTyping(v);
                      }}
                      placeholder={t("dm.messagePlaceholder")}
                      placeholderTextColor={MUTED}
                      onSubmitEditing={sendMessage}
                      onFocus={() => {
                        setAttachSheetVisible(false);
                        setEmojiPanelVisible(false);
                      }}
                    />
                    </View>
                    <View style={styles.inputPillIconsRow}>
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.attach")}
                        onPress={() => {
                          Keyboard.dismiss();
                          setEmojiPanelVisible(false);
                          setAttachSheetVisible((v) => !v);
                        }}
                        hitSlop={6}
                      >
                        <View style={styles.barGlassSmall}><Paperclip size={20} color="#D1D5DB" strokeWidth={1.9} /></View>
                      </TouchableOpacity>
                      {!chatHasText && (
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.camera")} onPress={startQuickCapture} hitSlop={6}>
                          <View style={styles.barGlassSmall}><Camera size={22} color="#D1D5DB" strokeWidth={1.9} /></View>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                </>
              )}
            </View>
            {!voiceRecording && input.trim() ? (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.send")} style={styles.barSendBtnAbs} onPress={sendMessage} hitSlop={8}>
                <View style={{ transform: [{ translateX: -1 }, { translateY: 1 }] }}><Send size={22} color="#141210" strokeWidth={2.1} /></View>
              </TouchableOpacity>
            ) : (
              <View style={styles.barSendBtnAbs} {...micPan.panHandlers}>
                {/* Oda ekranindaki mikrofon (ses cubuklari) ikonuyla AYNI sekil. */}
                <Svg width={22} height={22} viewBox="0 0 24 24">
                  <Path d="M4 10v4M8 6v12M12 2v20M16 6v12M20 10v4" stroke="#141210" strokeWidth={(2.3 * 24) / 22} fill="none" />
                </Svg>
              </View>
            )}
          </>
        )}
      </View>

      {/* Kullanici: "ataç ikonuna basınca açılan kutu klavye gibi
          davranıyor ya üstünde mesaj ve sesli mesaj butonlarının olması
          gerekmiyorki" - artik TAM EKRAN bir Modal DEGIL, klavyenin
          kapladigi alani alan INLINE bir panel: composer (mesaj yazma
          kutusu + sesli mesaj/gonder dugmesi) YUKARIDA SABIT kalip, bu
          panel onun ALTINDA (klavyenin yerinde) aciliyor. */}
      {attachSheetVisible && (
        <View style={styles.attachSheet}>
          <View style={styles.attachGrid}>
            <TouchableOpacity style={styles.attachGridItem} onPress={pickImage}>
              <View style={styles.attachIconWrap}>
                <ImageIcon size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.attachGridText}>{t("dm.attachGallery")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachGridItem} onPress={openLocationPicker}>
              <View style={styles.attachIconWrap}>
                <MapPin size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.attachGridText}>{t("dm.attachLocation")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachGridItem} onPress={openFilePreview}>
              <View style={styles.attachIconWrap}>
                <FileTextIcon size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.attachGridText}>{t("dm.attachFile")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachGridItem} onPress={openPollComposer}>
              <View style={styles.attachIconWrap}>
                <BarChart2 size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.attachGridText}>{t("dm.attachPoll")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachGridItem} onPress={openMusicPicker}>
              <View style={styles.attachIconWrap}>
                <Music size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.attachGridText}>{t("dm.attachMusic")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachGridItem} onPress={openContactPicker}>
              <View style={styles.attachIconWrap}>
                <UserIcon size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.attachGridText}>{t("dm.attachContact")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Kullanici: "Yükselttiğimiz zaman mesaj kutusu ile şey
          yükselmemeli" - composer SADECE bu SABIT bosluk kadar yukari
          kayar (ataç panelindeki gibi), panelin GERCEK (surukleyerek
          buyutulmus) yuksekligiyle ARTIK ilgisi yok - panel kendi
          basina mutlak konumlu (bkz. EmojiKeyboardPanel "panel" stili),
          buyudukce composer'i DEGIL sohbet listesini orter. */}
      {emojiPanelVisible && <View style={{ height: EMOJI_PANEL_BASE_HEIGHT }} />}
      {emojiPanelVisible && (
        <EmojiKeyboardPanel
          onSelect={insertEmoji}
          onSendSticker={sendSticker}
          customStickers={customStickers}
          onCreateSticker={createSticker}
          creatingSticker={creatingSticker}
          customGifs={customGifs}
          onCreateGif={createGif}
          creatingGif={creatingGif}
        />
      )}

      <Modal visible={menuVisible} transparent animationType="fade" onRequestClose={() => setMenuVisible(false)} statusBarTranslucent>
        <TouchableOpacity style={styles.menuOverlay} activeOpacity={1} onPress={() => setMenuVisible(false)}>
          <View style={styles.menuCard}>
            {menuItems.map((item) => (
              <TouchableOpacity
                key={item.label}
                style={styles.menuRow}
                onPress={() => {
                  setMenuVisible(false);
                  item.onPress();
                }}
              >
                {item.icon}
                <Text style={[styles.menuRowText, item.danger && { color: theme.danger }]}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Foto izleyicideki (PhotoViewerModal.tsx) "İlet" ile AYNI ekran -
          FriendsScreen'in kendi arkadas listesi/arama/coklu secimi, sadece
          "Davet Ekle" extra'lari gizli ve kendi basligi/buton metniyle. */}
      <Modal visible={!!forwardTarget} animationType="slide" onRequestClose={() => setForwardTarget(null)} statusBarTranslucent>
        <FriendsScreen
          onBack={() => setForwardTarget(null)}
          onOpenDM={() => {}}
          onOpenParticipant={() => {}}
          inviteMode
          hideInviteExtras
          headerTitle={t("dm.forwardTitle")}
          confirmButtonLabel={(count) => t("dm.forwardSendCount", { count })}
          includeGroups
          onSendInvites={forwardToUsers}
        />
      </Modal>

      {/* "Kişi" ek menusu - aramaya kisi eklerken kullanilan AYNI FriendsScreen
          (inviteMode + hideInviteExtras), sadece baslik/buton metni ve
          onSendInvites farkli (bkz. openContactPicker/sendContacts). */}
      <Modal visible={contactPickerVisible} animationType="slide" onRequestClose={() => setContactPickerVisible(false)} statusBarTranslucent>
        <FriendsScreen
          onBack={() => setContactPickerVisible(false)}
          onOpenDM={() => {}}
          onOpenParticipant={() => {}}
          inviteMode
          hideInviteExtras
          excludeUserIds={[peer.userId]}
          headerTitle={t("dm.contactPickerTitle")}
          confirmButtonLabel={(count) => t("dm.contactShareSendCount", { count })}
          onSendInvites={sendContacts}
        />
      </Modal>

      <PollComposerModal
        visible={pollComposerVisible}
        sending={sendingPoll}
        onCancel={() => setPollComposerVisible(false)}
        onSend={sendPoll}
      />

      <Modal visible={expiryVisible} transparent animationType="slide" onRequestClose={() => setExpiryVisible(false)} statusBarTranslucent>
        <TouchableOpacity style={styles.sheetOverlay} activeOpacity={1} onPress={() => setExpiryVisible(false)}>
          <DragToCloseSheet onClose={() => setExpiryVisible(false)}>
          <View style={styles.sheetCard}>
            <View style={styles.sheetHandleTop} />
            <Text style={styles.sheetTitle}>{t("dm.menuExpiry")}</Text>
            <Text style={styles.sheetSubtitle}>{t("dm.expirySubtitle")}</Text>
            {expiryOptions.map((opt) => (
              <TouchableOpacity
                key={opt.label}
                style={[styles.sheetRow, expiresAfterMs === opt.ms && styles.sheetRowSelected]}
                onPress={() => chooseExpiry(opt.ms)}
              >
                <Text style={styles.sheetRowText}>{opt.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </DragToCloseSheet>
        </TouchableOpacity>
      </Modal>

      <Modal visible={reportVisible} transparent animationType="slide" onRequestClose={() => setReportVisible(false)} statusBarTranslucent>
        <TouchableOpacity style={styles.sheetOverlay} activeOpacity={1} onPress={() => setReportVisible(false)}>
          <DragToCloseSheet onClose={() => setReportVisible(false)}>
          <TouchableOpacity activeOpacity={1} style={styles.sheetCard}>
            <View style={styles.sheetHandleTop} />
            <Text style={styles.sheetTitle}>{t("dm.reportTitle", { name: peer.name })}</Text>
            <Text style={styles.sheetSubtitle}>{t("dm.reportSubtitle")}</Text>
            <TextInput
              style={styles.reportInput}
              value={reportReason}
              onChangeText={setReportReason}
              placeholder={t("dm.reportPlaceholder")}
              placeholderTextColor={MUTED}
              multiline
              autoFocus
            />
            <LinearGradient
              colors={["#FFFFFF", "#38BDF8"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.reportSubmitGradientBorder, !reportReason.trim() && styles.reportSubmitBtnDisabled]}
            >
              <TouchableOpacity style={styles.reportSubmitBtnDark} onPress={submitReport} disabled={!reportReason.trim()}>
                <Text style={styles.reportSubmitBtnDarkText}>{upper(t("dm.reportSend"))}</Text>
              </TouchableOpacity>
            </LinearGradient>
          </TouchableOpacity>
        </DragToCloseSheet>
        </TouchableOpacity>
      </Modal>

      {quickCaptureActive && cameraPermission?.granted && (
        <View style={styles.quickCameraOverlay}>
          <CameraView
            ref={cameraRef}
            style={styles.quickCameraView}
            facing={quickCameraFacing}
            flash={quickCameraFlash}
            onCameraReady={handleQuickCameraReady}
          />
          <View style={styles.quickCameraTopBar}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("close")} style={styles.quickCameraTopBtn} onPress={() => setQuickCaptureActive(false)} hitSlop={10}>
              <Icon name="close" size={28} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("flash")} style={styles.quickCameraTopBtn} onPress={toggleQuickCameraFlash} hitSlop={10}>
              <Ionicons name={quickCameraFlash === "on" ? "flash-outline" : "flash-off-outline"} size={26} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {/* Kullanici: "Video moduna aldığında yukarıda süre çubuğu
              olmalı çektiğim süreyi gösteren" - kayit SIRASINDA ust barla
              AYNI hizada, ortada kirmizi nokta + gecen sure rozeti. */}
          {isRecordingVideo && (
            <View style={styles.quickCameraRecTimerWrap} pointerEvents="none">
              <View style={styles.quickCameraRecTimerPill}>
                <View style={styles.quickCameraRecDot} />
                <Text style={styles.quickCameraRecTimerText}>{formatDuration(recordingElapsedSec)}</Text>
              </View>
            </View>
          )}
          {/* Kullanici: "...son fotoğraflarımın ve videolarımın gözüktüğü
              bi alan yapsak deklanşörün üstüne..." - deklansorun USTUNDE,
              ekran genisligini kaplayan kaydirmali son medya seridi;
              hap isaretini asagi kaydirinca gizlenir, yukari kaydirinca
              GERCEK galeri ekrani acilir. */}
          <View style={styles.quickCameraFilmstripWrap} pointerEvents="box-none">
            <CameraFilmstrip
              visible={quickCaptureActive}
              onOpenGallery={handleQuickGalleryPress}
              onPickAsset={handleFilmstripPickAsset}
            />
          </View>
          <View style={styles.quickCameraBottomBar}>
            {/* Galeri SOL kenari X butonuyla AYNI hizada (kullanicinin
                istegi) - bkz. ust bardaki AYNI left:16. */}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("gallery")} style={styles.quickCameraTopBtn} onPress={handleQuickGalleryPress} hitSlop={10}>
              <ImageIcon size={24} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("shutter")}
              style={[styles.quickCameraShutterOuter, quickCameraMode === "video" && styles.quickCameraShutterOuterVideo]}
              onPress={handleQuickShutterPress}
              disabled={!quickCameraReady || (quickCameraMode === "photo" && capturingQuickPhoto)}
              hitSlop={8}
            >
              <View
                style={[
                  styles.quickCameraShutterInner,
                  quickCameraMode === "video" && styles.quickCameraShutterInnerVideo,
                  capturingQuickPhoto && styles.quickCameraShutterInnerActive,
                  isRecordingVideo && styles.quickCameraShutterInnerRecording,
                ]}
              />
            </TouchableOpacity>
            {/* Kamera cevirme SAG kenari flas butonuyla AYNI hizada. */}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("flipCamera")}
              style={styles.quickCameraTopBtn}
              onPress={toggleQuickCameraFacing}
              disabled={isRecordingVideo}
              hitSlop={10}
            >
              <MaterialCommunityIcons name="camera-flip-outline" size={26} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {/* Kullanici: "...bu fotoğraf çekme ekranı bir de video çekme
              ekranı ayarlasak" - alt bosluğun EN USTUNE (deklansor
              satirinin hemen altindaki siyah serit) Fotograf/Video mod
              secici eklendi. */}
          <View style={styles.quickCameraModeRow}>
            <TouchableOpacity onPress={() => !isRecordingVideo && setQuickCameraMode("video")} hitSlop={10}>
              <Text style={[styles.quickCameraModeText, quickCameraMode === "video" && styles.quickCameraModeTextActive]}>
                {t("dm.cameraModeVideo")}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => !isRecordingVideo && setQuickCameraMode("photo")} hitSlop={10}>
              <Text style={[styles.quickCameraModeText, quickCameraMode === "photo" && styles.quickCameraModeTextActive]}>
                {t("dm.cameraModePhoto")}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <GalleryPickerModal
        visible={galleryPickerVisible}
        onClose={() => setGalleryPickerVisible(false)}
        onConfirm={handleGalleryPickerConfirm}
      />

      <LocationPickerModal
        visible={locationPickerVisible}
        onClose={() => setLocationPickerVisible(false)}
        onConfirm={handleLocationPickerConfirm}
      />

      <FilePreviewModal
        visible={filePreviewVisible}
        title={pendingAttachKind === "music" ? t("dm.musicPreviewTitle") : undefined}
        recentSectionLabel={pendingAttachKind === "music" ? t("dm.musicRecentSection") : undefined}
        selectedCountLabel={pendingAttachKind === "music" ? t("dm.musicSelectedCount", { count: selectedMusicUris.length }) : undefined}
        files={pendingFiles}
        caption={fileCaption}
        onChangeCaption={setFileCaption}
        uploading={sendingFile}
        uploadProgress={fileUploadProgress}
        recentFiles={pendingAttachKind === "music" ? recentMusic : recentFiles}
        selectionMode={pendingAttachKind === "music" ? musicSelectionMode : recentSelectionMode}
        selectedUris={pendingAttachKind === "music" ? selectedMusicUris : selectedRecentUris}
        onPressRecent={pendingAttachKind === "music" ? handlePressRecentMusic : handlePressRecent}
        onLongPressRecent={pendingAttachKind === "music" ? handleLongPressRecentMusic : handleLongPressRecent}
        onExitSelection={pendingAttachKind === "music" ? exitMusicSelection : exitRecentSelection}
        onConfirmSelection={pendingAttachKind === "music" ? confirmMusicSelection : confirmRecentSelection}
        onPickFile={pendingAttachKind === "music" ? pickMusicFile : pickFile}
        onBackToList={backToFileList}
        onCancel={cancelPendingFile}
        onSend={confirmSendFile}
      />

      <SendMediaSheet
        visible={pendingImages.length > 0}
        images={pendingImages}
        uploading={uploadingImage}
        uploadProgress={uploadProgress}
        onCancel={() => setPendingImages([])}
        onRemoveImage={removePendingImage}
        onAddMore={pickImage}
        onReplaceImage={replacePendingImage}
        onSend={sendPickedImage}
      />

      <GifFromVideoSheet uri={gifVideoUri} onClose={() => setGifVideoUri(null)} onCreated={async (gifUrl) => setCustomGifs(await addCustomGif(gifUrl))} />
      <SendVideoSheet
        visible={videoQueue.length > 0}
        uri={videoQueue[0]?.uri || null}
        uploading={uploadingVideo}
        uploadProgress={videoUploadProgress}
        onCancel={() => setVideoQueue((prev) => prev.slice(1))}
        onSend={(caption, meta) => sendPickedVideo(videoQueue[0].uri, videoQueue[0].mimeType, caption, meta)}
      />
    </KeyboardAvoidingView>
  );
}

const CHAT_LINE_HEIGHT = 20;
const CHAT_INPUT_PAD = 14;
const CHAT_CLIP_INSET = 8;
const CHAT_MAX_LINES = 10;

const styles = StyleSheet.create({
  // Coklu secimde secili mesajin satiri.
  rowSelected: { position: "absolute", left: -16, right: -16, bottom: -2, backgroundColor: "rgba(125,211,252,0.16)" },
  screen: { flex: 1, backgroundColor: BG },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: st(44),
    paddingBottom: 10,
    // Secim modunda (X + sayi + ikonlar) icerik avatardan (46px) daha
    // KISA oldugu icin bu olmadan satirin toplam yuksekligi kuculuyor ve
    // altindaki gradyan cizgi yukari kayiyormus gibi gorunuyordu - satirin
    // yuksekligi iki modda da AYNI kalsin diye ("minHeight" tek basina RN
    // Web'de bu flex satirinda islemedi, "height" sabitiyle zorluyoruz).
    // (116 -> 104: kullanicinin istegi uzerine ust bar biraz alcaltildi -
    // paddingTop/paddingBottom da ORANTILI azaltildi ki icerik yuksekligi
    // (46px) avatarla AYNI kalsin.) Sonra kullanici ust bardaki her seyin
    // kuculmesini istedi: avatar 38, yukseklik 92.
    height: st(92),
  },
  // Eski duz "#1E1A17" alt cizgi yerine - uygulamanin genelindeki AYNI
  // beyazdan maviye gecen gradyan (kullanicinin istegi). Header'in ICINDE
  // degil, hemen ALTINDA normal akista (absolute degil) render ediliyor -
  // boylece altina gelen (sabitlenmis mesaj bannerI gibi) herhangi bir
  // oge araya bosluk girmeden TAM OTURUYOR.
  headerDivider: { height: 1, width: "100%" },
  headerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#3A2F22",
    alignItems: "center",
    justifyContent: "center",
  },
  headerAvatarInitial: { color: ACCENT, fontSize: 16, fontWeight: "700" },
  headerTextBlock: { flex: 1, marginLeft: -2 },
  headerName: { color: TEXT, fontSize: 16, fontWeight: "700" },
  // Basili tutma SONRASI ust bar - telefon/uc nokta yerini secim ikonlarina,
  // profil blogu yerini "N mesaj secildi" yazisina birakir.
  headerSelectionCount: { flex: 1 },
  headerSelectionCountText: { color: TEXT, fontSize: 17, fontWeight: "700" },
  headerHandle: { color: MUTED, fontSize: 12, marginTop: 1 },
  headerStatusActive: { color: "#7DD3FC" },
  // Satirlar arasi varsayilan bosluk DAR tutulup (4) ayni gondericiden arka
  // arkaya gelen mesajlar birbirine yakin durur, yeni bir grup basladiginda
  // (messageRowNewGroup) ekstra ust bosluk eklenir - RoomScreen.tsx'teki
  // gruplama hissiyle AYNI.
  // En son mesaj mesaj yazma kutusuna YAPISMASIN, HAFIF bir bosluk kalsin
  // istegi (once 26/20/10/5 denendi - hepsi COK fazla geldi, kullanicinin
  // istegi).
  listContent: { padding: 16, paddingBottom: 1, gap: 4 },
  olderLoadingRow: { height: 34, alignItems: "center", justifyContent: "center" },
  // Kilitli kayit cubugu acikken son mesaj kutunun 1px yerine 5px ustunde
  // dursun istendi - SADECE bu durumda uygulanir, normal 1px'i etkilemez.
  listContentLocked: { paddingBottom: 5 },
  // "flex-start" (en ustten hizali) - "flex-end" iken fotograf gibi uzun
  // balonlarda gonderici avatari balonun ALT ucuna kayiyordu, oysa UST ucuyla
  // hizali olmali (bkz. RoomScreen.tsx messageRow'daki AYNI tercih).
  messageRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, maxWidth: "100%" },
  messageRowNewGroup: { marginTop: 8 },
  replyHint: { position: "absolute", top: 0, bottom: 0, width: 20, alignItems: "center", justifyContent: "center" },
  messageRowMine: { justifyContent: "flex-end" },
  messageRowTheirs: { justifyContent: "flex-start" },
  // WhatsApp'taki gibi GERCEK renkli balonlar (kullanicinin istegi).
  bubbleWrap: { maxWidth: "75%", position: "relative" },
  // Fotograf/video/GIF balonu sabit genisliktedir (286). Sutunun %75 siniri
  // cogu telefonda bundan DAR kaldigi icin balon sutundan tasip kayiyordu
  // (kendi mesajlarinda ekranin sag kenarindan disari). Bu balonlarda sinir
  // kaldirilir; balon satirin tamamini kullanabilir.
  bubbleWrapPhoto: { maxWidth: "100%" },
  bubbleWrapWithReaction: { marginBottom: 13 },
  uploadBadge: { position: "absolute", left: "50%", top: "50%", marginLeft: -27, marginTop: -27, width: 54, height: 54, borderRadius: 27, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" },
  // Kullanicinin istegi: TUM kenarlar (ilk balonun cikintili sag-ust kosesiyle
  // AYNI) keskin/az yuvarlak dursun.
  bubble: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 8, position: "relative" },
  // Sesli mesajda play+dalga satiri (30px) BOS kalan toplam alana gore dikey
  // ortalansin diye ust/alt bosluk boyle paylastirildi - TOPLAM balon
  // yuksekligi degismiyor (8+3+8=19 idi, simdi 18+1+0=19).
  bubbleVoicePad: { paddingTop: 13, paddingBottom: 10 },
  // Konum kartinin kendisi genisletildi/yukseltildi (bkz. LocationMessageBubble),
  // balonun kendi sol/sag/ust bosluğu da 3px'e indirilerek karta neredeyse
  // kenara kadar yer acildi (alt tarafta gonderim saati oldugu icin o
  // paylasilan 8px'e dokunulmadi).
  bubbleLocationPad: { paddingLeft: 3, paddingRight: 3, paddingTop: 3 },
  // Dosya karti icin de AYNI mantik - bkz. FileMessageBubble'daki buyutme.
  // Kullanici: "Dosyaların altına mesaj yazmadıysak süre kısmı kişilerdeki
  // gibi içeride olsa" - alt yazi YOKSA saat, Kisi/Anket/Arama ile AYNI
  // sekilde kartin kendi icine (sag-alt, bkz. metaRowFileOverlay)
  // bindiriliyor, bu yuzden Contact/Poll/Call ile AYNI 3px-her-yon dolgu.
  bubbleFilePad: { paddingLeft: 3, paddingRight: 3, paddingTop: 3, paddingBottom: 3 },
  bubbleCallPad: { paddingLeft: 3, paddingRight: 3, paddingTop: 3, paddingBottom: 3 },
  // Anket karti icin de AYNI mantik (Konum/Dosya ile) - karti balonun
  // kenarina 3px'e kadar yaklastirir. Saat artik ayri bir alt satir
  // DEGIL, kartin KENDI icine bindirildigi icin (bkz. metaRowPollOverlay)
  // alt bosluk da diger 3 kenarla AYNI (3px) kucultuldu.
  bubblePollPad: { paddingLeft: 3, paddingRight: 3, paddingTop: 3, paddingBottom: 3 },
  // Kisi karti icin de AYNI mantik - balonun kenarina 3px'e kadar yaklastirir.
  bubbleContactPad: { paddingLeft: 3, paddingRight: 3, paddingTop: 3, paddingBottom: 3 },
  // Kullanici: "Müziğin kutusu fazla genişlemiş sağda 3 pxe dayanmıyor
  // içeri fazla kaçıyor" - muzik karti (bkz. MusicMessageBubble) digerleri
  // (dosya/anket/kisi) gibi varsayilan 13px yatay dolgu yerine AYNI 3px'e
  // cekildi.
  bubbleMusicPad: { paddingLeft: 3, paddingRight: 3, paddingTop: 3, paddingBottom: 3 },
  // Fotograf balonu icin de AYNI mantik - ChatImageBubble'in kendi boyutu da
  // buyutuldu (bkz. asagidaki size/borderRadius prop'lari).
  // Kullanici: "üstten alttan sağdan soldan 3er px boşluk kalıcak şekilde
  // içine dolmalılardı" - foto/video/GIF balonlari HEP 280px sabit boyutta
  // (bkz. ChatImageBubble/VideoMessageBubble/GifMessageBubble "size" prop'u)
  // - genislik BURADA ACIKCA 280+3+3=286 olarak verilmezse, balonun "icerige
  // gore shrink-wrap" genisligi (React Native Web'de flex-basis:auto
  // hesaplamasi) 280px'lik sabit cocuktan birkac px DAR cikabiliyor ve
  // gorsel sag/alt kenardan tasiyordu.
  bubblePhotoPad: { paddingLeft: 3, paddingRight: 3, paddingTop: 3, paddingBottom: 3, width: 286 },
  // Cikartma - GERCEK bir mesaj balonu DEGIL, serbest/saydam bir gorsel
  // (bkz. StickerMessageBubble) - rengi/dolgusu/kuyrugu TAMAMEN kaldirilir.
  bubbleStickerNoBg: { backgroundColor: "transparent", padding: 0 },
  // Saat/tik fotografin alt-sag kosesine BINDIRILIYOR (normal akistan
  // cikarilip mutlak konumlandiriliyor) - fotograf boylece balonun en
  // altina kadar (3px) buyuyebiliyor, altinda ayri bir satir kalmiyor.
  metaRowPhotoOverlay: {
    position: "absolute",
    bottom: 8,
    right: 8,
    marginTop: 0,
    backgroundColor: "rgba(0,0,0,0.45)",
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  // Arama kutusundaki saat icin AYNI konum (sag alt, kutunun icinde) ama
  // fotograftaki gibi arkasinda cerceve/kutu YOK (kullanicinin istegi) -
  // kartin kendi arka plani zaten yeterince okunabilir.
  metaRowCallOverlay: {
    position: "absolute",
    bottom: 8,
    right: 10,
    marginTop: 0,
  },
  // Kullanici: "Müzik kısmındaki saati 2 px aşşağı kaydır saat çerçevesinide
  // kaldır" - metaRowCallOverlay ile AYNI mantik (cerceve/arka plan YOK),
  // sadece 2px daha asagida (bottom: 8 -> 6).
  metaRowMusicOverlay: {
    position: "absolute",
    bottom: 4,
    right: 10,
    marginTop: 0,
  },
  // Kullanici: "Anketinde saati içinde olsun" - Arama/Müzik ile AYNI mantik,
  // saat ayri bir alt satir yerine kartin KENDI icine (sag-alt) bindiriliyor.
  metaRowPollOverlay: {
    position: "absolute",
    bottom: 8,
    right: 10,
    marginTop: 0,
  },
  // Kullanici: "Kişininde saati içinde olsun" - AYNI mantik, kisi kartinin
  // sag-alt kosesine bindirilir.
  metaRowContactOverlay: {
    position: "absolute",
    bottom: 8,
    right: 10,
    marginTop: 0,
  },
  // Kullanici: "Dosyaların altına mesaj yazmadıysak süre kısmı kişilerdeki
  // gibi içeride olsa" - alt yazi YOKSA (bkz. hasMediaCaption) dosya
  // kartinin sag-alt kosesine, Kisi/Anket/Arama ile AYNI konuma bindirilir.
  metaRowFileOverlay: {
    position: "absolute",
    bottom: 8,
    right: 10,
    marginTop: 0,
  },
  // Cikartma - balonun arka plani olmadigi icin (bkz. bubbleStickerNoBg)
  // fotografta oldugu gibi KOYU bir hap arka planla (okunurluk icin, cikartma
  // kendi saydam/parlak renkli olabilir) sag-alt kosede gosterilir.
  metaRowStickerOverlay: {
    position: "absolute",
    bottom: 6,
    right: 6,
    marginTop: 0,
    backgroundColor: "rgba(0,0,0,0.45)",
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  bubbleMine: { backgroundColor: BUBBLE_MINE_COLOR },
  // Balonun disina tasan, WhatsApp'taki gibi TEK bir bezier egrisiyle
  // cizilen yumusak kuyruk (bkz. BubbleTail) - kirik ucgen cizgisi degil.
  bubbleMineFirst: { borderTopRightRadius: 0 },
  bubbleTheirs: { backgroundColor: "#1E293B" },
  bubbleTheirsFirst: { borderTopLeftRadius: 0 },
  bubbleTailSvg: { position: "absolute", top: 0 },
  bubbleTailSvgMine: { right: -6 },
  bubbleTailSvgTheirs: { left: -6 },
  replyQuote: {
    backgroundColor: "rgba(255,255,255,0.14)",
    borderLeftWidth: 3,
    borderLeftColor: "rgba(255,255,255,0.85)",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginHorizontal: -7,
    marginTop: -2,
    marginBottom: 4,
  },
  // Metin her zaman SOLA hizali - balonun kendisi zaten sag/sol tarafa
  // yaslanmis oluyor (WhatsApp'in gercek davranisi).
  bubbleText: { color: TEXT, fontSize: 16, lineHeight: 21 },
  // Sadece tek emojiden oluşan mesajlar büyük görünsün.
  // Yalnizca emojilerden olusan mesaj (2+ emoji): emojiler KENDI yazi
  // kutusunda, saat boslugu ayri bir kutuda durur. Satir yuksekligi genis
  // tutulur ki telefonda emojinin ustu kesilmesin.
  emojiRunRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end" },
  emojiRunText: { color: "#FFFFFF", fontSize: 20, lineHeight: 28, flexShrink: 1, paddingRight: 2 },
  bubbleTextEmojiOnly: { color: TEXT, fontSize: 40, lineHeight: 48 },
  bubbleLink: { color: "#7DD3FC", textDecorationLine: "underline" },
  bubbleLinkMine: { color: "#FFFFFF" },
  reactionBadgeRow: {
    position: "absolute",
    flexDirection: "row",
    gap: 2,
  },
  // Rozet artik balonun ICINDE degil, WhatsApp'taki gibi alt kenarina
  // "asili" durur (yarisi disarida): saat yazinin son satirina tasindigi
  // icin iceride kalsa yazinin ustune biniyordu. Altindaki mesajla
  // carpismasin diye balona alt bosluk eklenir (bkz. bubbleWrapWithReaction).
  reactionBadgeRowMine: { left: 8, bottom: -12 },
  reactionBadgeRowTheirs: { left: 8, bottom: -12 },
  // Kullanici: tepki rozeti icin "pill" (hap) seklinde, kalin beyaz
  // cerceveli, mavi dolgulu bir cerceve istedi ("5 numara" + "Mavi").
  // Kullanici: "tepki kutulari oda ekranindakinin aynisi olsun (konum
  // degil, gorunus)" - RoomScreen.tsx reactionBoxChip ile AYNI: cercevesiz,
  // mavi gecisli dolgu (LinearGradient chip'in icinde, bkz. yukarisi).
  reactionBadgeChip: {
    height: 19,
    paddingHorizontal: 6,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  reactionBadgeEmoji: { fontSize: 12, color: "#FFFFFF" },
  headerProfileTouch: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  // Kullanici: "yamuk duruyor" - foto/video/GIF HEP 280px genislikte (bkz.
  // bubblePhotoPad width:286), alt yazi da AYNI genislige (280) yayilmali -
  // 220 ile gorselden daha dar kalip sag tarafta bos/carpik bir bosluk
  // birakiyordu.
  // Kullanici: "Normal mesajın mesaj balonunun soluna arasındaki mesafe
  // neyse bunlarda da aynı mesafe olsa iyi olmaz mı" - gorsel/dosya 3px
  // kenar bosluguyla kenara dayanmaya devam ediyor (bilerek), ama alt
  // yazinin kendisi normal metin balonundaki 13px bosluga denk gelsin diye
  // +10px (3+10=13) kendi marjini var.
  mediaCaption: { color: TEXT, fontSize: 15, lineHeight: 20, marginTop: 5, marginBottom: 4, marginHorizontal: 8, maxWidth: 264 },
  attachSheet: {
    backgroundColor: "#15202B",
    height: 300,
    paddingTop: 18,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  attachGrid: { width: "100%", flexDirection: "row", flexWrap: "wrap" },
  attachGridItem: { width: "33.33%", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 16 },
  attachIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(14,165,233,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  attachGridText: { color: TEXT, fontSize: 13, fontWeight: "600" },
  quickCameraOverlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "#000000" },
  quickCameraView: { flex: 1, marginTop: 50, marginBottom: 70 },
  quickCameraTopBar: {
    position: "absolute",
    top: 70,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  quickCameraRecTimerWrap: {
    position: "absolute",
    top: 70,
    left: 0,
    right: 0,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  quickCameraRecTimerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  quickCameraRecDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#FF3B30" },
  quickCameraRecTimerText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  quickCameraTopBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  // Deklansorun SOL kenari X butonuyla, kamera cevirmenin SAG kenari flas
  // butonuyla AYNI hizada (left:16/right:16 - ust barla AYNI) - kullanicinin
  // istegi. Galeri ikonu ortada, diger ucuyle AYNI cerceveli.
  quickCameraFilmstripWrap: {
    position: "absolute",
    bottom: 168,
    left: 0,
    right: 0,
  },
  quickCameraBottomBar: {
    position: "absolute",
    bottom: 86,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  quickCameraShutterOuter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  quickCameraShutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#FFFFFF",
  },
  quickCameraShutterInnerActive: {
    backgroundColor: "rgba(255,255,255,0.5)",
  },
  quickCameraShutterOuterVideo: { borderColor: "#FF3B30" },
  quickCameraShutterInnerVideo: { backgroundColor: "#FF3B30" },
  quickCameraShutterInnerRecording: {
    width: 28,
    height: 28,
    borderRadius: 6,
  },
  quickCameraModeRow: {
    position: "absolute",
    bottom: 50,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    gap: 24,
  },
  quickCameraModeText: {
    color: "rgba(255,255,255,0.55)",
    fontSize: 13,
    fontWeight: "700",
  },
  quickCameraModeTextActive: { color: "#FFFFFF" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3, alignSelf: "flex-end" },
  // Sesli mesajda bu satir TUM genisligi kaplar - sure SOLDA (dalganin
  // basladigi hizada), saat+tik SAGDA kalsin diye.
  metaRowVoice: { alignSelf: "stretch", justifyContent: "space-between", marginTop: -4 },
  // Duz yazida saat+tik, balonun sag-alt kosesine sabitlenir (yazinin
  // sonundaki gorunmez bosluk ona yer acar).
  metaRowInline: { position: "absolute", right: 9, bottom: 5, marginTop: 0 },
  // Tam "transparent" yeni React Native surumunde ic ice Text'te yok sayilip
  // yazi gorunur kaliyordu (saat cift gorunuyordu) - neredeyse seffaf renk.
  metaInlineSpacer: { fontSize: 11, color: "#FFFFFF01" },
  // Italik yazinin icinde (silinen mesaj) duz kalsin - genislik saatle ayni olsun.
  metaInlineSpacerUpright: { fontSize: 11, color: "#FFFFFF01", fontStyle: "normal" },
  bubblePlainTextPad: { paddingLeft: 10, paddingRight: 9, paddingTop: 6, paddingBottom: 7 },
  metaRowRight: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaTime: { color: "rgba(255,255,255,0.65)", fontSize: 11 },
  editingCardTitle: { color: "#7DD3FC", fontSize: 13, fontWeight: "700", marginBottom: 2 },
  editingCardText: { color: "rgba(255,255,255,0.75)", fontSize: 13 },
  listWrap: { flex: 1 },
  // Sesli mesajin sure etiketi - dikeyde saatle AYNI satirda, yatayda dalganin
  // basladigi yere (play butonu genisligi + aralarindaki bosluk) hizali.
  voiceMetaTime: { color: "rgba(255,255,255,0.65)", fontSize: 11, marginLeft: 38 },
  // Referans goruntudeki gibi: cevap onizlemesi, mesaj kutusunun (pill) KENDI
  // SINIRI DEGIL - pill'in ICINDE, kenarlardan bosluklu, kendi ayri (daha
  // acik renk) kucuk bir kart olarak duruyor. Disaridaki tek buyuk kutu
  // (pill) her zaman AYNI yuvarlak hatli - cevap varken sadece boy uzuyor.
  replyPreviewCard: {
    flexDirection: "row",
    alignItems: "stretch",
    backgroundColor: "#4A4A50",
    borderRadius: 10,
    overflow: "hidden",
    marginHorizontal: 8,
    // marginTop duseldi (14->11), kartin EKRANDAKI konumu AYNI kalsin diye
    // translateY o kadar artti (3->6) - boylece cevap blogunu SARAN disaridaki
    // kutunun (pill) toplam yuksekligi 3px kuculdu, kartin kendisi ve
    // mesaj kutusu (inputIconsRow) YERINDEN KIPIRDAMADI.
    marginTop: 3,
    transform: [{ translateY: 6 }],
  },
  replyBarAccent: { width: 4, backgroundColor: "#FFFFFF" },
  replyBarText: { flex: 1, paddingVertical: 12, paddingHorizontal: 10 },
  replyBarClose: { paddingHorizontal: 12, justifyContent: "flex-start", paddingTop: 12 },
  inputBar: {
    flexDirection: "row",
    // Mesaj kutusu buyudugunde gonder/mikrofon dugmesi altta kalir.
    alignItems: "flex-end",
    gap: 8,
    paddingHorizontal: 10,
    // Son mesajla mesaj bari arasi toplam 10 (kullanici istegi; kisi, grup, oda ayni).
    paddingTop: 9,
    paddingBottom: 15,
  },
  inputBarWithReply: { alignItems: "flex-end" },
  // Kilitli kayit modunda inputBar'in kendi dolgusu (sag/sol/alt) iptal
  // edilir - cubuk EKRANIN TAM kenarlarina otursun diye (bkz. asagidaki
  // recordingLockedBar - dolgu artik ONUN kendi icinde).
  // Kilitli kayit cubugu artik normal barla AYNI yerde ve bosluklarla durur.
  inputBarLockedWrap: {},
  // Kilitli kayit cubugu - sagi solu TAM kaplar, 100px sabit yukseklikte,
  // ekranin altina TAM oturur (WhatsApp'taki kilitli kayit cubugu gibi).
  // Yeni tek parca barla AYNI dil: yuvarlak koseli kutu, cam tuslar, tek
  // beyaz tus (gonder).
  recordingLockedBar: {
    flex: 1,
    flexDirection: "column",
    gap: 4,
    padding: 5,
    paddingTop: 7,
    borderRadius: 26,
    backgroundColor: "#15202B",
  },
  recordDeleteGlass: { width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(255,77,79,0.16)", borderWidth: 1, borderColor: "rgba(255,107,109,0.35)", alignItems: "center", justifyContent: "center" },
  recordSendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  // Ust satir: kirmizi nokta + sure solda, tek-gonderimlik rozeti sagda.
  recordPreviewBtn: { width: 42, height: 42, marginVertical: 2, alignItems: "center", justifyContent: "center" },
  recordPausedTime: { color: TEXT, fontSize: 16, fontWeight: "600" },
  recordLockedTopRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  // Sure yazisi ile tek-gonderimlik dugmesi arasindaki canli ses dalgasi.
  recordLiveWave: { flex: 1, flexDirection: "row", alignItems: "center", gap: 1.5, height: 18 },
  recordLiveWaveBar: { flex: 1, borderRadius: 1, backgroundColor: MUTED },
  // Alt satir: sil (solda), duraklat/devam hapı (ortada), gonder (sagda) -
  // ayri bir satirda olduklari icin genisligi UST satirdaki ogelerden
  // (sure/rozet) ETKILENMIYOR.
  recordLockedBottomRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  // Kilitli kayit cubugundaki "Duraklat/Devam et" hap (pill) butonu -
  // ikon + yazi yan yana, ortalanmis.
  recordPausePill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    flex: 1,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(255,255,255,0.10)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
  },
  recordPausePillText: { color: TEXT, fontSize: 14, fontWeight: "600" },
  // WhatsApp'taki gibi TEK bir hap (pill) kutu - emoji/ek/kamera ikonlari
  // bu kutunun ICINDE, mikrofon/gonder ise AYRI bir daire olarak disinda
  // (kullanicinin istegi, paylastigi referans goruntuye gore).
  inputPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    // Profil ekranindaki kutularla AYNI koyu lacivert - kilitli kayit
    // cubuguyla (recordingLockedBar) AYNI renk, tutarlilik icin.
    backgroundColor: "#15202B",
    borderRadius: 26,
    paddingLeft: 5,
    paddingRight: 54,
  },
  // Cevap yokken pill sabit 48 yukseklikte (tek satir ikon sirasi) - oda
  // ekranindaki (RoomScreen.tsx inputPill) mesaj kutusuyla AYNI yukseklik.
  // Alt bosluk inputBar.paddingBottom'da, ona dokunulmadi.
  inputPillNormal: { minHeight: 52 },
  // Cevap/duzenleme yokken ikonlar oda ekranindaki mesaj kutusuyla AYNI
  // yerde dursun: kenar boslugu sadece kutunun kendisinden gelir.
  inputIconsRowNormal: { paddingLeft: 0, paddingRight: 0 },
  // Yanit/duzenleme kutusu acikken satirlar ALT ALTA dizilir. Bu satir
  // "flex: 1" ile kalirsa yuksekligi 52'de sabitlenir ve cok satirli yazi
  // yukari tasip yanit kutusunun ustune biner (kullanici: "cevap blogunda
  // mesaj tasma problemi"). Burada yukseklik icerige gore buyur.
  inputIconsRowStacked: { flexGrow: 0, flexShrink: 0, flexBasis: "auto" },
  inputPillIconSlot: { height: 48, justifyContent: "center" },
  inputPillIconsRow: { flexDirection: "row", alignItems: "center", height: 52, gap: 7 },
  // Oda ekranindaki (RoomScreen.tsx) tek parca barla AYNI gorunum: emoji
  // tusu gonderle ayni boyda cam daire; atac ve kamera ince cerceveli cam;
  // tek beyaz tus gonder/mikrofon. Beyaz tus JSX'te kutunun DISINDA kalir
  // (ses kaydi surukleme hareketi kopmasin diye) ama kutunun icinde
  // gorunsun diye mutlak konumla sag alta oturur; kutu ona yer birakir.
  barSlot: { height: 52, justifyContent: "center" },
  barGlassBig: { width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" },
  barGlassSmall: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.10)", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", alignItems: "center", justifyContent: "center" },
  barSendBtnAbs: { position: "absolute", right: 15, bottom: 20, width: 42, height: 42, borderRadius: 21, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  chatInputWrap: { flex: 1, minWidth: 0, paddingVertical: CHAT_CLIP_INSET, marginVertical: 2, marginLeft: 7 },
  chatInputMirror: { position: "absolute", left: 0, right: 0, top: CHAT_CLIP_INSET, opacity: 0, paddingLeft: 3, paddingRight: 10, fontSize: 14, lineHeight: CHAT_LINE_HEIGHT },
  recordingPill: { flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 14 },
  recordingDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#FF4D4F" },
  recordingTime: { color: TEXT, fontSize: 15, fontWeight: "600" },
  // Kilitli kayit cubugundaki sure yazisi - sag ustteki tek-gonderimlik
  // dugmesiyle (58px) AYNI yukseklikte gorunmesi icin cok daha buyuk font.
  recordingTimeLocked: { color: TEXT, fontSize: 20, fontWeight: "600" },
  recordCancelHintText: { color: MUTED, fontSize: 13, fontWeight: "500" },
  // Mikrofon dugmesinin TAM USTUNDE - parmak yukari kaydirdikca onunla
  // birlikte kayar (bkz. recordDragY), WhatsApp'taki "kilitle" ipucu.
  recordLockHintWrap: {
    position: "absolute",
    right: 16,
    bottom: 77,
    width: 48,
    height: 48,
    borderRadius: 24,
    // Karsi tarafin mesaj balonuyla AYNI renk (bubbleTheirs).
    backgroundColor: "#1E293B",
    alignItems: "center",
    justifyContent: "center",
  },
  // Cevap varken pill SUTUN (dikey) duzene geciyor: ust kisimda icine
  // gomulu cevap kartiyla, altta normal ikon sirasiyla - boy otomatik
  // uzuyor (sabit 55 yerine, icerige gore).
  inputPillWithReply: {
    flexDirection: "column",
    alignItems: "stretch",
    paddingLeft: 0,
    paddingRight: 0,
    paddingBottom: 0,
  },
  inputIconsRow: {
    // flex:1 + minWidth:0 - satir pill'in genisligini asmasin; asarsa
    // atac ve kamera pill'in disina (mikrofon dugmesinin ustune) tasiyordu.
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 7,
    paddingLeft: 5,
    paddingRight: 54,
  },
  // Web onizlemesindeki varsayilan odak cercevesini (beyaz kare) kapatiyor -
  // gercek Android/iOS'ta zaten yok, sadece tarayici davranisi.
  input: {
    color: TEXT,
    fontSize: 14,
    lineHeight: CHAT_LINE_HEIGHT,
    paddingLeft: 3,
    paddingRight: 10,
    paddingTop: CHAT_INPUT_PAD - CHAT_CLIP_INSET,
    paddingBottom: CHAT_INPUT_PAD - CHAT_CLIP_INSET,
    textAlignVertical: "top",
    transform: [{ translateY: 5 / 3 }],
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  inputRoundBtn: {
    // RoomScreen.tsx inputRoundBtn ile AYNI boyut.
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  menuOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  // Profil ekranindaki kutularla AYNI koyu lacivert (#15202B, bkz.
  // encryptionNotice/DmInfoScreen.tsx actionSquare) - eskiden siyaha yakin
  // kahverengiydi (#141210).
  menuCard: {
    position: "absolute",
    top: st(80),
    right: 16,
    backgroundColor: "#15202B",
    borderRadius: 12,
    paddingVertical: 6,
    minWidth: 170,
  },
  menuRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  menuRowText: { color: TEXT, fontSize: 14, fontWeight: "600" },
  headerNameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  // Uye bilgisi ekranindaki (DmInfoScreen.tsx searchRow) ile AYNI stil/boyut -
  // yuvarlak lacivert (#15202B) kutu, tam genislik koyu bir cubuk DEGIL.
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 18,
    marginTop: 5,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#15202B",
  },
  searchInput: {
    flex: 1,
    color: theme.text,
    fontSize: 13,
    padding: 0,
    marginTop: 2,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  expiryBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    backgroundColor: "rgba(14,165,233,0.08)",
  },
  expiryBannerText: { color: ACCENT, fontSize: 11, fontWeight: "600" },
  pinnedBanner: {
    flexDirection: "row",
    // Kartin kendisi (pinnedBannerQuote) banner kutusunun dort tarafindan
    // da (sol/ust/alt/sag) SADECE 3px icinde kalsin istegi.
    padding: 3,
    backgroundColor: "rgba(14,165,233,0.10)",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(14,165,233,0.16)",
  },
  // Banner icindeki mesaj onizlemesi - balon icindeki cevap alintisiyle
  // (bkz. "replyQuote") AYNI gorunumde: sol kenarda beyaz aksan cubugu +
  // kendi (daha acik) kart arka plani - kullanicinin istegi, "cevap blogu
  // gibi" gozuksun diye. Sabitleme ikonu artik bu kartin ICINDE (sol ucta),
  // kart banner'i (ustten/alttan/soldan 3px disinda) tamamen doldursun diye.
  pinnedBannerQuote: {
    position: "relative",
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255,255,255,0.14)",
    borderLeftWidth: 3,
    borderLeftColor: "#FFFFFF",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  // Birden fazla sabitlenmis mesaj varken - foto izleyicideki "4/5" sayfa
  // gostergesiyle AYNI sade gorunum (kutusuz, yari saydam beyaz metin) -
  // kartin sag UST kosesinde (kullanicinin istegi).
  pinnedBannerCounter: {
    position: "absolute",
    top: 5,
    right: 8,
    color: "rgba(255,255,255,0.7)",
    fontSize: 11,
    fontWeight: "600",
  },
  // Sagdaki sayac ("pinnedBannerCounter") ile metin UST USTE binmesin diye
  // sag tarafta ona yetecek kadar bosluk ayriliyor.
  pinnedBannerQuoteText: { flex: 1, minWidth: 0, paddingRight: 26 },
  forwardedRow: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 3 },
  forwardedText: { fontSize: 11, fontWeight: "500" },
  deletedRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  // Ikon yazinin gorunen ortasina gore asagida kaliyordu - biraz yukari.
  deletedIcon: { marginTop: -3 },
  deletedText: { fontSize: 14, lineHeight: 21, fontStyle: "italic" },
  // Tek-gorunumluk foto/video/gif HENUZ acilmadiysa (ya da ses/foto/video/gif
  // ACILDIKTAN sonra) gosterilen kompakt satir - GroupChatScreen.tsx'teki
  // AYNI isimli stillerle BIREBIR ayni (bkz. orada: "1" rozeti buyuk oldugu
  // icin balon yuksekligi bozulmasin diye sabit yukseklikli bir kutu icinde
  // ortalanip tasiriliyor).
  viewOnceUnopenedRow: { flexDirection: "row", alignItems: "center", gap: 8, marginLeft: -10 },
  viewOnceUnopenedRowMineShift: { transform: [{ translateX: 0 }] },
  // Ikon satirin ortasinda dursa da harflerin govdesi (kuyruklar haric)
  // satir ortasinin biraz USTUNDE kalir; ikon o kadar yukari alinir ki
  // yaziyla ayni hizada gorunsun.
  viewOnceUnopenedIconWrap: { height: 21, justifyContent: "center", alignItems: "center", overflow: "visible", transform: [{ translateY: -1.5 }] },
  viewOnceUnopenedText: { fontSize: 16, lineHeight: 21, marginLeft: -10 },
  viewOnceUnopenedTime: { marginTop: 22 },
  sheetOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  // Profil ekranindaki kutularla AYNI koyu lacivert (#15202B) - eskiden
  // siyaha yakin kahverengiydi (#141210).
  sheetCard: {
    backgroundColor: "#15202B",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingTop: 18,
    paddingBottom: 30,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  sheetTitle: { color: TEXT, fontSize: 16, fontWeight: "700", marginBottom: 4, alignSelf: "flex-start" },
  sheetSubtitle: { color: MUTED, fontSize: 12, marginBottom: 14, alignSelf: "flex-start" },
  // marginHorizontal (-10) + paddingHorizontal (10) birbirini NOTRLER -
  // yazinin konumu AYNI kalir (bkz. onceki duzeltme), ama secili kutunun
  // kendisi kenarlardan tasarak biraz daha GENIS gorunur, yazi da artik
  // kutunun kenarina YAPISIK degil.
  sheetRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 10,
    marginHorizontal: -10,
    borderRadius: 10,
  },
  // VoiceCallScreen/VideoCallScreen'in cikis secimi menusundeki
  // (outputMenuRowSelected) ile AYNI secili-satir dili - tik yerine
  // yarı saydam mavi kutu.
  sheetRowSelected: { backgroundColor: "rgba(14,165,233,0.18)" },
  sheetRowText: { color: TEXT, fontSize: 15, fontWeight: "600" },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#3A332C", marginTop: 14 },
  // Sure sonu sheet'inin KENDI tutamaci - digerlerinden (Sikayet Et/ataç)
  // farkli olarak ustte, baslikdan ONCE.
  sheetHandleTop: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#3A4C5E", marginBottom: 14 },
  // Kullanicinin istegi: ilk mesajin ustunde, ekrani ortalayacak sekilde,
  // profil ekranindaki kutularla AYNI koyu lacivert (#15202B) renkte,
  // solunda ayarlardaki gizlilik (LockClosedIcon) ikonu olan uctan uca
  // sifreleme bildirimi.
  encryptionNoticeWrap: { alignItems: "center", paddingHorizontal: 20, marginTop: -6, paddingTop: 1, paddingBottom: 7 },
  encryptionNotice: {
    alignItems: "center",
    backgroundColor: "#15202B",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    maxWidth: 320,
  },
  // Kilit ikonu ayri bir sutun DEGIL - metnin icine, "Mesajlar" kelimesinin
  // hemen yanina gomulu kucuk bir "inline" simge (kullanicinin istegi:
  // M harfi buyuklugunde, metinle AYNI satirda) - tum paragraf ortalanmis
  // duruyor (sag tarafa kaymiyor).
  encryptionNoticeRow: { alignItems: "center" },
  encryptionNoticeIconWrap: { marginBottom: 6 },
  encryptionNoticeText: { color: "#FFFFFF", fontSize: 12, lineHeight: 17, textAlign: "center" },
  mediaEmpty: { color: MUTED, fontSize: 13, marginTop: 30, textAlign: "center" },
  sheetCloseBtn: { marginTop: 20, alignItems: "center", paddingVertical: 12 },
  sheetCloseBtnText: { color: MUTED, fontSize: 14, fontWeight: "600" },
  reportInput: {
    width: "100%",
    minHeight: 80,
    backgroundColor: "#0E0C0A",
    borderRadius: 10,
    color: TEXT,
    fontSize: 14,
    padding: 12,
    textAlignVertical: "top",
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  // FriendsScreen.tsx'teki "Davet At" butonuyla (hideInviteExtras, ProfileScreen
  // "Çıkış Yap"la AYNI) AYNI gorsel dil - disarida beyazdan maviye gecen
  // degrade kenarlik, icinde siyah dolgulu buton.
  reportSubmitGradientBorder: { alignSelf: "stretch", borderRadius: 10, padding: 2, marginTop: 14 },
  reportSubmitBtnDisabled: { opacity: 0.4 },
  reportSubmitBtnDark: { backgroundColor: "#000000", borderRadius: 8, paddingVertical: 14, alignItems: "center" },
  reportSubmitBtnDarkText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800", letterSpacing: 0.2 },
});

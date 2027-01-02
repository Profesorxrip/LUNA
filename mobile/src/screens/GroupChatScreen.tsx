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
  FlatList,
  StyleSheet,
  Keyboard,
  KeyboardAvoidingView,
  Animated,
  PanResponder,
  Platform,
  Modal,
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
import { useTranslation } from "react-i18next";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as Clipboard from "expo-clipboard";
import { useAudioRecorder, useAudioRecorderState, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } from "expo-audio";
import { CameraView, useCameraPermissions } from "expo-camera";
import {
  CircleArrowDown,
  Phone,
  Laugh,
  Paperclip,
  Image as ImageIcon,
  Trash2,
  ChevronUp,
  Pause,
  Play,
  MapPin,
  FileText as FileTextIcon,
  BarChart2,
  Music,
  User as UserIcon,
  Copy,
  Pin,
  PinOff,
  MoreVertical,
  Search,
  Bell,
  BellOff,
  X,
  Smile,
  Camera,
  Send,
} from "../scaled/lucide";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SimpleLineIcons, MaterialCommunityIcons, Ionicons, FontAwesome6 } from "@expo/vector-icons";
import { LockClosedIcon } from "../scaled/heroOutline";
import Icon from "../components/Icon";
import { VoiceOnceRingIcon, VoiceOnceFilledIcon } from "../components/CustomIcons";
import AppBackground from "../components/AppBackground";
import Avatar, { colorForName } from "../components/Avatar";
import LoadingView from "../components/LoadingView";
import { showAlert } from "../components/CustomAlert";
import SendMediaSheet from "../components/SendMediaSheet";
import SendVideoSheet, { VideoSendMeta } from "../components/SendVideoSheet";
import ChatImageBubble from "../components/ChatImageBubble";
import PhotoViewerModal from "../components/PhotoViewerModal";
import VideoViewerModal from "../components/VideoViewerModal";
import VideoMessageBubble from "../components/VideoMessageBubble";
import VoiceMessageBubble from "../components/VoiceMessageBubble";
import LocationMessageBubble from "../components/LocationMessageBubble";
import FileMessageBubble from "../components/FileMessageBubble";
import ContactMessageBubble from "../components/ContactMessageBubble";
import PollMessageBubble from "../components/PollMessageBubble";
import MusicMessageBubble from "../components/MusicMessageBubble";
import StickerMessageBubble from "../components/StickerMessageBubble";
import GifMessageBubble from "../components/GifMessageBubble";
import ReplyPreviewContent from "../components/ReplyPreviewContent";
import LocationPickerModal, { type PickedLocation } from "../components/LocationPickerModal";
import FilePreviewModal from "../components/FilePreviewModal";
import PollComposerModal from "../components/PollComposerModal";
import CameraFilmstrip, { type FilmstripPickedAsset } from "../components/CameraFilmstrip";
import GalleryPickerModal, { type GalleryPickedAsset } from "../components/GalleryPickerModal";
import EmojiKeyboardPanel, { PANEL_HEIGHT as EMOJI_PANEL_BASE_HEIGHT } from "../components/EmojiKeyboardPanel";
import { getCustomStickers, addCustomSticker, CustomSticker } from "../utils/customStickers";
import { getCustomGifs, addCustomGif, CustomGif, gifUploadInfo, GIF_MAX_VIDEO_SECONDS } from "../utils/customGifs";
import { videoToGif } from "../utils/videoToGif";
import { getRecentFiles, addRecentFile, type PickedFileAsset, type RecentFileEntry } from "../utils/recentFiles";
import { getRecentMusic, addRecentMusic } from "../utils/recentMusic";
import FriendsScreen, { splitForwardTargets } from "./FriendsScreen";
import { onReconnected } from "../services/connection";
import { getSocket, GroupMessage, GroupReply, GroupPinnedMessage, GroupDetail, GroupMember } from "../services/socket";
import { dayKey, formatDayLabel, formatMessageTime } from "../utils/time";
import ChatInfoPill from "../components/ChatInfoPill";
import ChatTypingBubble from "../components/ChatTypingBubble";
import { useTypingEmitter, useTypingUsers } from "../utils/typing";

import { richNodes, emojiNodes } from "../components/RichText";
import { splitLinks, isEmojiOnly, isEmojiRun, splitMentions, mentionQuery, applyMention } from "../utils/messageText";
import { useJumpToBottom } from "../utils/jumpToBottom";
import { useDraft, groupDraftKey } from "../utils/draft";
import LinkPreviewCard from "../components/LinkPreviewCard";
import ChatJumpButton from "../components/ChatJumpButton";
import GroupSeenSheet from "../components/GroupSeenSheet";
import MentionSuggestions, { type MentionCandidate } from "../components/MentionSuggestions";
import { MaterialIcons } from "@expo/vector-icons";
import { Pencil, Eye } from "../scaled/lucide";
import ReactionDetailsSheet from "../components/ReactionDetailsSheet";
import { uriToArrayBuffer } from "../utils/uriToArrayBuffer";
import { uploadWithProgress } from "../utils/uploadWithProgress";
import { upper } from "../utils/upper";
import { toInAppLink } from "../utils/profileLink";
import { supabase } from "../services/supabase";

const BUBBLE_MINE_COLOR = "#2E799E";
const TEXT = "#F5F0E6";
const MUTED = "#9A8F80";
const WAVE_BAR_COUNT = 40;
const LOCK_DRAG_THRESHOLD = 70;
const CANCEL_DRAG_THRESHOLD = 90;

function formatRecordingTime(ms: number): string {
  const totalSec = Math.floor(Math.max(0, ms) / 1000);
  const mm = Math.floor(totalSec / 60);
  const ss = totalSec % 60;
  return `${mm}:${ss.toString().padStart(2, "0")}`;
}

// DMScreen.tsx'teki BubbleTail ile BIREBIR AYNI - WhatsApp'taki gibi balonun
// kosesinden fiskiran, yumusak egrili kuyruk. Bir gondericiden gelen ilk
// (grubun BASI, groupedWithPrev=false) balonda gorunur.
/** Grup BILGILENDIRME mesajinin (kind "system", bkz. 0066_group_system_
 * messages.sql) metni - sunucunun gonderdigi olay adi + isimlerden O ANKI
 * dilde kurulur. Bilinmeyen bir olay gelirse (eski uygulama, yeni sunucu)
 * sunucunun duz Turkce yedegi ("text") gosterilir. */
const SYSTEM_EVENT_KEYS: Record<string, string> = {
  created: "chat.sysCreated",
  renamed: "chat.sysRenamed",
  avatar_changed: "chat.sysAvatarChanged",
  member_added: "chat.sysMemberAdded",
  member_joined: "chat.sysMemberJoined",
  member_left: "chat.sysMemberLeft",
  member_removed: "chat.sysMemberRemoved",
  admin_granted: "chat.sysAdminGranted",
  admin_revoked: "chat.sysAdminRevoked",
};
// Olay "ben" ile ilgiliyse WhatsApp'taki gibi ikinci kisiyle yazilir
// ("Ali seni ekledi", "Artik yoneticisin"). by = ben YAPTIM, to = bana
// YAPILDI; ikisi de yoksa yukaridaki ucuncu kisili metin kullanilir.
const SYSTEM_EVENT_YOU_KEYS: Record<string, { by?: string; to?: string }> = {
  created: { by: "chat.sysCreatedYou" },
  renamed: { by: "chat.sysRenamedYou" },
  avatar_changed: { by: "chat.sysAvatarChangedYou" },
  member_added: { by: "chat.sysMemberAddedByYou", to: "chat.sysMemberAddedYou" },
  member_joined: { to: "chat.sysMemberJoinedYou" },
  member_left: { to: "chat.sysMemberLeftYou" },
  member_removed: { by: "chat.sysMemberRemovedByYou", to: "chat.sysMemberRemovedYou" },
  admin_granted: { to: "chat.sysAdminGrantedYou" },
  admin_revoked: { to: "chat.sysAdminRevokedYou" },
};
type TFn = (key: string, options?: Record<string, unknown>) => string;
function systemMessageText(item: GroupMessage, t: TFn, myUserId: string | null): string {
  const ev = item.systemEvent || "";
  const key = SYSTEM_EVENT_KEYS[ev];
  if (!key) return item.text;
  const vars = { actor: item.fromName, target: item.systemTargetName || "", name: item.systemValue || "" };
  const you = SYSTEM_EVENT_YOU_KEYS[ev];
  if (myUserId && you) {
    // Once "bana yapildi" - kendi kendime katildim/ayrildim da buraya duser.
    if (you.to && item.systemTargetId === myUserId) return t(you.to, vars);
    if (you.by && item.fromUserId === myUserId) return t(you.by, vars);
  }
  return t(key, vars);
}

/** Ayni kisinin ART ARDA ekledigi uyeler tek satirda toplanabilir mi?
 * ("Ali; Ayse, Can ve Ece kisilerini ekledi" - WhatsApp'taki gibi.) Beni
 * ekleyen satir ayri kalir ki "seni ekledi" diye yazilabilsin. */
function isMergeableAdd(m: GroupMessage | undefined, myUserId: string | null): m is GroupMessage {
  return !!m && m.kind === "system" && m.systemEvent === "member_added" && !!m.systemTargetName && m.systemTargetId !== myUserId;
}
function sameAddRun(a: GroupMessage, b: GroupMessage): boolean {
  return a.fromUserId === b.fromUserId && dayKey(a.createdAt) === dayKey(b.createdAt);
}
function mergedAddText(actor: GroupMessage, names: string[], t: TFn, myUserId: string | null): string {
  const targets = t("chat.sysListAnd", { list: names.slice(0, -1).join(", "), last: names[names.length - 1] });
  return actor.fromUserId === myUserId ? t("chat.sysMembersAddedByYou", { targets }) : t("chat.sysMembersAdded", { actor: actor.fromName, targets });
}

function BubbleTail({ color, mine }: { color: string; mine: boolean }) {
  const d = mine
    ? "M0,0 L5.2,0 Q7,0 6.093,1.556 L0.605,10.963 Q0,12 0,10.8 L0,0 Z"
    : "M7,0 L1.8,0 Q0,0 0.907,1.556 L6.395,10.963 Q7,12 7,10.8 L7,0 Z";
  return (
    <Svg width={7} height={12} viewBox="0 0 7 12" style={[styles.bubbleTailSvg, mine ? styles.bubbleTailSvgMine : styles.bubbleTailSvgTheirs]}>
      <Path d={d} fill={color} />
    </Svg>
  );
}

export interface GroupPeer {
  id: string;
  name: string;
  avatarUrl: string | null;
  // Sohbet listesinden acilirken o andaki okunmamis mesaj sayisi.
  unreadCount?: number;
}

interface Props {
  group: GroupPeer;
  onBack: () => void;
  onOpenInfo?: (detail: GroupDetail, actions: { openSearch: () => void; startCall: () => void; muted: boolean; setMuted: (next: boolean) => void }) => void;
  // Ust bardaki telefon ikonuna basilinca cagirilir - GERCEK grup aramasini
  // baslatmasi icin aramak istenen (kendim HARIC) tum uye listesini verir.
  // Verilmezse (orn. __DevHarness.tsx - WebRTC/kamera-mikrofon erisimi bu
  // test ortaminda zaten calismaz) DMScreen.tsx'teki onStartVoiceCall
  // undefined durumuyla AYNI sekilde bir "Yakında" bildirimine duser.
  onStartVoiceCall?: (members: GroupMember[]) => void;
}

// Mesaj gonderildikten sonra duzenlenebilecegi sure (sunucu: 0068 edit_group_message).
const EDIT_WINDOW_MS = 15 * 60 * 1000;

interface BubbleRowProps {
  item: GroupMessage;
  isMine: boolean;
  groupedWithPrev: boolean;
  sender?: GroupMember;
  reactions: { emoji: string; count: number; mine: boolean; reactors: { fromName: string; fromAvatarUrl?: string | null }[] }[];
  // Kendi mesajimda: diger TUM uyeler gorduyse cift tik (bkz. readState).
  seenByAll: boolean;
  // "@kullaniciadi" etiketlerini vurgulamak icin: kucuk harfli kullanici
  // adi -> uye id; myUserId beni etiketleyenleri ayri renklendirmek icin.
  mentionHandles: Map<string, string>;
  myUserId: string | null;
  // Tepki kutusuna DOKUNUNCA o emojiyle kendi tepkini ekler/geri ceker
  // (oda ekranindaki ReactionBox ile AYNI davranis).
  onReactWithEmoji: (emoji: string) => void;
  onTap: () => void;
  onLongPress: () => void;
  onReply: () => void;
  onConsumeMediaOnce: (messageId: string) => void;
  onVotePoll: (messageId: string, optionIndex: number) => void;
  // Tek-gorunumluk medya goruntuyecisinin uc nokta menusundeki "Bildir" icin
  // (bkz. kullanicinin istegi: "İndir çıkmamalı, Sohbette Göster ve Bildir
  // çıkmalı") - DMScreen.tsx'teki AYNI "report:submit" akisini (kullanici
  // bazli rapor) tetikler.
  onReportUser: (userId: string, name: string) => void;
  // Ayni menudeki "Sohbette Göster" icin - mesaji listede ortalayip gosterir.
  onShowInChat: (messageId: string) => void;
}

/** DMScreen.tsx'teki DMBubbleRow ile AYNI mantik VE AYNI mesaj
 * turleri/aksiyonlari - SADECE "seen" (gorundu tik'i, DM'e ozgu iki-kisilik
 * bir kavram) ve balonun disina tasan BubbleTail/kaydirarak-yanitlama
 * (swipe) GORSEL incelikleri BILINCLI olarak disarida birakildi (bunlar
 * salt estetik, "ozellik calisiyor mu" sorusuyla ilgisiz) - yanitlama hala
 * basili tutma menusundeki "Yanıtla" ile TAM calisir. */
// Tepki rozetleri balonun altinda yan yana durur. Kisa mesajda (tek harf
// gibi) balon rozetlerden dar kaldigi icin rozetler disari tasiyordu;
// balona, rozetlerin sigacagi kadar en az genislik verilir.
function reactionMinWidth(count: number): number {
  return count > 0 ? 16 + count * 31 + (count - 1) * 2 : 0;
}

// Yuklenemeyen fotografa dokununca yeniden denemek icin: ekran kendi
// islevini buraya baglar (balon satiri ayri bir bilesen).
let retryLocalUpload: (localId: string) => void = () => {};

function GroupBubbleRow({ item, isMine, groupedWithPrev, sender, reactions, seenByAll, mentionHandles, myUserId, onReactWithEmoji, onTap, onLongPress, onReply, onConsumeMediaOnce, onVotePoll, onReportUser, onShowInChat }: BubbleRowProps) {
  const { t, i18n } = useTranslation();
  const [voiceTimeLabel, setVoiceTimeLabel] = useState("0:00");
  // Tek-gorunumluk foto/video HENUZ acilmadiysa (bkz. asagidaki
  // viewOnceViewerUri) sohbette GERCEK icerik hic gosterilmez - sadece
  // tur + "1" rozetli bir satir (kullanicinin istegi: "fotoğrafsa fotoğraf
  // videoysa video... yazdığımız bir mesaj balonu"). Dokununca GERCEK
  // mediaUrl'i YEREL state'e (consumption sonrasi item.mediaUrl undefined
  // olsa bile) yakalayip tam ekran acar VE ayni anda tuketimi bildirir.
  // caption burada da YEREL olarak yakalanir - acilinca onConsumeMediaOnce
  // tuketimi sunucuya bildirir, bu da item.mediaUrl'i undefined yapar ve
  // hasMediaCaption (item.mediaUrl'e bagli) FALSE olur; yazi acik goruntuyeci
  // acikken KAYBOLMASIN diye acilis anindaki degeri burada saklıyoruz.
  const [viewOnceViewerUri, setViewOnceViewerUri] = useState<{ uri: string; kind: "photo" | "video"; caption?: string } | null>(null);
  // Balonun altinda EN FAZLA 3 farkli tepki gorunur (oda ile ayni): en cok
  // verilenler one gelir. Tamami basili tutunca acilan panelde durur.
  const shownReactions = reactions
    .map((r, i) => ({ r, i }))
    .sort((a, b) => b.r.count - a.r.count || a.i - b.i)
    .slice(0, 3)
    .map(({ r }) => r);
  const isGifSticker = item.kind === "sticker" && !!item.stickerId?.startsWith("gif-");
  const consumedColor = isMine ? "rgba(255,255,255,0.6)" : MUTED;
  // Kullanici istegi: foto/video/gif ACILDIKTAN sonraki ikon+yazi GRI olsun
  // (mine/theirs farki yok, tek bir notr gri) - sesli mesaj bu degisiklige
  // dahil degil (ayri bir asama).
  const mediaConsumedColor = "#9A9A9A";
  // Acilmis VEYA acilmamis - ikisi de AYNI satir duzenini (rozet+yazi+saat,
  // tek satir, balon duz metin gibi kompakt) kullanir; farki sadece renk ve
  // yazi. Balon seviyesindeki stil/padding kararlari (bubblePhotoPad, ayri
  // metaRow) bu bayrakla kontrol edilir, sadece "henuz acilmamis" bayragiyla
  // DEGIL - yoksa acildiktan sonra balon sekli degisirdi (kullanici sikayeti).
  // Duz yazi mesaji (medya/kart/tek emoji DEGIL) - saat yazinin son
  // satirina oturur (bkz. metaInlineSpacer / metaRowInline).
  const isPlainText =
    !item.deletedForEveryone && !item.mediaUrl && (!item.kind || item.kind === "text") && !!item.text && !isEmojiOnly(item.text);
  // Saat kadar yer tutan gorunmez parca - yazinin sonuna eklenir.
  // Tepki kutusuna BASILI TUTUNCA acilan "kim ne tepki verdi" paneli -
  // oda ekraniyla AYNI bilesen (bkz. ReactionDetailsSheet.tsx).
  const [reactionSheetVisible, setReactionSheetVisible] = useState(false);
  // Duz yazi mesajindaki ILK baglanti icin onizleme karti (bkz. LinkPreviewCard.tsx).
  const firstLinkUrl = isPlainText ? splitLinks(item.text).find((part) => part.url)?.url ?? null : null;
  // Kendi mesajimda tik, duzenlenmis mesajda "düzenlendi" yazisi kadar da yer acilir.
  const editedLabel = item.editedAt && !item.deletedForEveryone ? t("chat.edited") : "";
  const metaSpacer =
    "\u00A0\u00A0\u00A0" +
    (editedLabel ? editedLabel + "\u00A0\u00A0" : "") +
    formatMessageTime(item.createdAt, i18n.language) +
    (isMine ? "\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0" : "");
  const isViewOnceBadgeRow = !!item.viewOnce && (item.kind === "photo" || item.kind === "video" || isGifSticker);
  // Sesli mesaj HENUZ dinlenmemisken kendi normal calinabilir dalgaboyu
  // arayuzunu koruyor (bubbleVoicePad/metaRowVoice) - sadece DINLENDIKTEN
  // SONRA foto/video/gif ile AYNI kompakt rozet+yazi+saat satirina geciyor.
  const isVoiceConsumedBadgeRow = item.kind === "voice" && !!item.viewOnce && !!item.viewOnceConsumed;
  const isPhotoBubble =
    !item.deletedForEveryone &&
    item.kind !== "voice" &&
    item.kind !== "location" &&
    item.kind !== "file" &&
    item.kind !== "poll" &&
    item.kind !== "contact" &&
    item.kind !== "music" &&
    (item.kind !== "sticker" || isGifSticker) &&
    !!(item.mediaUrl || isGifSticker) &&
    !isViewOnceBadgeRow;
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
    onConsumeMediaOnce(item.id);
  }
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
    <View style={[styles.messageRow, isMine ? styles.messageRowMine : styles.messageRowTheirs, !groupedWithPrev && styles.messageRowNewGroup]}>
      {!isMine && (
        <View style={styles.senderAvatarWrap}>
          {!groupedWithPrev ? (
            <Avatar name={sender?.name || item.fromName} avatarUrl={sender?.avatarUrl} size={28} isFriend />
          ) : (
            <View style={styles.senderAvatarSpacer} />
          )}
        </View>
      )}
      <View style={[styles.bubbleCol, isPhotoBubble && styles.bubbleColPhoto]}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={item.uploadState ? (item.uploadState === "failed" ? () => retryLocalUpload(item.id) : undefined) : onTap}
          onLongPress={item.deletedForEveryone || item.uploadState ? undefined : onLongPress}
          style={[styles.bubbleWrap, reactions.length > 0 && styles.bubbleWrapWithReaction]}
        >
          <View
            style={[
              styles.bubble,
              shownReactions.length > 0 && { minWidth: reactionMinWidth(shownReactions.length) },
              (isPlainText || item.deletedForEveryone) && styles.bubblePlainTextPad,
              isMine ? styles.bubbleMine : styles.bubbleTheirs,
              !groupedWithPrev && (isMine ? styles.bubbleMineFirst : styles.bubbleTheirsFirst),
              item.kind === "voice" && !isVoiceConsumedBadgeRow && styles.bubbleVoicePad,
              item.kind === "location" && styles.bubbleLocationPad,
              item.kind === "file" && styles.bubbleFilePad,
              item.kind === "poll" && styles.bubblePollPad,
              item.kind === "contact" && styles.bubbleContactPad,
              item.kind === "music" && styles.bubbleMusicPad,
              (item.kind !== "voice" &&
                item.kind !== "location" &&
                item.kind !== "file" &&
                item.kind !== "poll" &&
                item.kind !== "contact" &&
                item.kind !== "music" &&
                (item.kind !== "sticker" || isGifSticker) &&
                (item.mediaUrl || isGifSticker) &&
                !isViewOnceBadgeRow &&
                styles.bubblePhotoPad),
              item.kind === "sticker" && !isGifSticker && styles.bubbleStickerNoBg,
            ]}
          >
            {!groupedWithPrev && (item.kind !== "sticker" || isGifSticker) && (
              <BubbleTail color={isMine ? BUBBLE_MINE_COLOR : "#1E293B"} mine={isMine} />
            )}
            {!isMine && !groupedWithPrev && (
              <Text style={[styles.senderName, { color: colorForName(sender?.name || item.fromName) }]}>
                {sender?.name || item.fromName}
              </Text>
            )}
            <View style={!isMine && !groupedWithPrev && styles.bubbleContentBelowSenderName}>
            {item.isForwarded && !item.deletedForEveryone && (
              <View style={styles.forwardedRow}>
                <Icon name="undoArrow" size={12} color={isMine ? "rgba(255,255,255,0.75)" : MUTED} />
                <Text style={[styles.forwardedText, { color: isMine ? "rgba(255,255,255,0.75)" : MUTED }]}>{t("dm.forwardedLabel")}</Text>
              </View>
            )}
            {item.replyTo && !item.deletedForEveryone && (
              <View style={styles.replyQuote}>
                <ReplyPreviewContent fromName={item.replyTo.fromName} text={item.replyTo.text} kind={item.replyTo.kind} mediaUrl={item.replyTo.mediaUrl} viewOnce={item.replyTo.viewOnce} stickerId={item.replyTo.stickerId} variant="bubble" />
              </View>
            )}
            {item.deletedForEveryone ? (
              <View style={styles.deletedRow}>
                <Trash2 size={13} color={consumedColor} style={styles.deletedIcon} />
                <Text style={[styles.deletedText, { color: consumedColor }]}>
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
                <Text style={[styles.metaTime, styles.viewOnceUnopenedTime]}>{formatMessageTime(item.createdAt, i18n.language)}</Text>
              </View>
            ) : item.kind === "voice" && item.mediaUrl ? (
              <VoiceMessageBubble uploadId={item.uploadState === "uploading" ? item.id : undefined} uri={item.mediaUrl} durationMs={item.durationMs} onTimeLabel={setVoiceTimeLabel} onPlay={item.viewOnce ? () => onConsumeMediaOnce(item.id) : undefined} viewOnceUnplayed={!!item.viewOnce} />
            ) : item.kind === "location" && item.latitude != null && item.longitude != null ? (
              <LocationMessageBubble latitude={item.latitude} longitude={item.longitude} />
            ) : item.kind === "file" && item.mediaUrl ? (
              <FileMessageBubble uploadId={item.uploadState === "uploading" ? item.id : undefined} uri={item.mediaUrl} fileName={item.fileName || item.text} fileSize={item.fileSize ?? undefined} mimeType={item.mimeType ?? undefined} />
            ) : item.kind === "contact" && item.sharedUserName ? (
              <ContactMessageBubble name={item.sharedUserName} handle={item.sharedUserHandle} avatarUrl={item.sharedUserAvatarUrl} />
            ) : item.kind === "poll" && item.pollQuestion && item.pollOptions ? (
              <PollMessageBubble
                question={item.pollQuestion}
                options={item.pollOptions}
                optionImages={item.pollOptionImages}
                votes={item.pollVotes ?? new Array(item.pollOptions.length).fill(0)}
                myVote={item.myPollVote ?? null}
                onVote={(optionIndex) => onVotePoll(item.id, optionIndex)}
              />
            ) : item.kind === "music" && item.mediaUrl ? (
              <MusicMessageBubble uploadId={item.uploadState === "uploading" ? item.id : undefined} uri={item.mediaUrl} title={item.fileName || item.text} />
            ) : isGifSticker && item.viewOnce && item.viewOnceConsumed ? (
              <View style={[styles.viewOnceUnopenedRow, isMine && styles.viewOnceUnopenedRowMineShift]}>
                <View style={styles.viewOnceUnopenedIconWrap}>
                  <VoiceOnceRingIcon size={40} color={mediaConsumedColor} />
                </View>
                <Text style={[styles.viewOnceUnopenedText, { color: mediaConsumedColor }]}>{t("dm.kindGif")}</Text>
                <Text style={[styles.metaTime, styles.viewOnceUnopenedTime]}>{formatMessageTime(item.createdAt, i18n.language)}</Text>
              </View>
            ) : isGifSticker && item.viewOnce && item.mediaUrl ? (
              <TouchableOpacity activeOpacity={0.7} onPress={openViewOnceMedia} style={[styles.viewOnceUnopenedRow, isMine && styles.viewOnceUnopenedRowMineShift]}>
                <View style={styles.viewOnceUnopenedIconWrap}>
                  {item.uploadState === "uploading" ? <View style={{ width: scalePx(40), height: scalePx(40), alignItems: "center", justifyContent: "center" }}><UploadIndicator id={item.id} size={22} color="#FFFFFF" /></View> : <VoiceOnceRingIcon size={40} color={isMine ? "#FFFFFF" : TEXT} />}
                </View>
                <Text style={[styles.viewOnceUnopenedText, { color: isMine ? "#FFFFFF" : TEXT }]}>{t("dm.kindGif")}</Text>
                <Text style={[styles.metaTime, styles.viewOnceUnopenedTime]}>{formatMessageTime(item.createdAt, i18n.language)}</Text>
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
                <Text style={[styles.metaTime, styles.viewOnceUnopenedTime]}>{formatMessageTime(item.createdAt, i18n.language)}</Text>
              </View>
            ) : item.kind === "video" && item.viewOnce && item.mediaUrl ? (
              <TouchableOpacity activeOpacity={0.7} onPress={openViewOnceMedia} style={[styles.viewOnceUnopenedRow, isMine && styles.viewOnceUnopenedRowMineShift]}>
                <View style={styles.viewOnceUnopenedIconWrap}>
                  {item.uploadState === "uploading" ? <View style={{ width: scalePx(40), height: scalePx(40), alignItems: "center", justifyContent: "center" }}><UploadIndicator id={item.id} size={22} color="#FFFFFF" /></View> : <VoiceOnceRingIcon size={40} color={isMine ? "#FFFFFF" : TEXT} />}
                </View>
                <Text style={[styles.viewOnceUnopenedText, { color: isMine ? "#FFFFFF" : TEXT }]}>{t("dm.kindVideo")}</Text>
                <Text style={[styles.metaTime, styles.viewOnceUnopenedTime]}>{formatMessageTime(item.createdAt, i18n.language)}</Text>
              </TouchableOpacity>
            ) : item.kind === "video" && item.mediaUrl ? (
              <VideoMessageBubble caption={item.text && item.text !== "🎥 Video" && item.text !== "🎬 Video" ? item.text : undefined} uploadId={item.uploadState === "uploading" ? item.id : undefined} uri={item.mediaUrl} size={280} borderRadius={5} senderName={item.fromName} sentAt={item.createdAt} onReply={onReply} />
            ) : item.kind === "photo" && item.viewOnce && item.viewOnceConsumed ? (
              <View style={[styles.viewOnceUnopenedRow, isMine && styles.viewOnceUnopenedRowMineShift]}>
                <View style={styles.viewOnceUnopenedIconWrap}>
                  <VoiceOnceRingIcon size={40} color={mediaConsumedColor} />
                </View>
                <Text style={[styles.viewOnceUnopenedText, { color: mediaConsumedColor }]}>{t("dm.kindPhoto")}</Text>
                <Text style={[styles.metaTime, styles.viewOnceUnopenedTime]}>{formatMessageTime(item.createdAt, i18n.language)}</Text>
              </View>
            ) : item.kind === "photo" && item.viewOnce && item.mediaUrl ? (
              <TouchableOpacity activeOpacity={0.7} onPress={openViewOnceMedia} style={[styles.viewOnceUnopenedRow, isMine && styles.viewOnceUnopenedRowMineShift]}>
                <View style={styles.viewOnceUnopenedIconWrap}>
                  {item.uploadState === "uploading" ? <View style={{ width: scalePx(40), height: scalePx(40), alignItems: "center", justifyContent: "center" }}><UploadIndicator id={item.id} size={22} color="#FFFFFF" /></View> : <VoiceOnceRingIcon size={40} color={isMine ? "#FFFFFF" : TEXT} />}
                </View>
                <Text style={[styles.viewOnceUnopenedText, { color: isMine ? "#FFFFFF" : TEXT }]}>{t("dm.kindPhoto")}</Text>
                <Text style={[styles.metaTime, styles.viewOnceUnopenedTime]}>{formatMessageTime(item.createdAt, i18n.language)}</Text>
              </TouchableOpacity>
            ) : item.kind === "photo" && item.mediaUrl ? (
              <>
                <ChatImageBubble uri={item.mediaUrl} isAdult={item.isAdult} size={280} borderRadius={5} senderName={item.fromName} sentAt={item.createdAt} onReply={onReply} />
              </>
            ) : isEmojiOnly(item.text) ? (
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
                    splitMentions(part.text, mentionHandles).map((piece, j) =>
                      piece.mentionUserId ? (
                        <Text key={`${i}-${j}`} style={[styles.mentionText, piece.mentionUserId === myUserId && styles.mentionTextMe]}>
                          {piece.text}
                        </Text>
                      ) : (
                        richNodes(piece.text, `${i}-${j}`)
                      )
                    )
                  )
                )}
                {/* DMScreen.tsx ile AYNI WhatsApp duzeni: saat yazinin SON
                    satirinin sag ucunda durur; yazinin sonundaki gorunmez
                    parca ona yer acar (bkz. metaRowInline). */}
                <Text style={styles.metaInlineSpacer}>{metaSpacer}</Text>
              </Text>
              </>
            )}
            {/* Tek gonderimlik medyanin yazisi balonda GORUNMEZ; yalnizca
                acilinca izleme ekraninda gorunur. */}
            {hasMediaCaption && !item.viewOnce && (
              <Text style={styles.mediaCaption}>
                {item.text}
                <Text style={styles.metaInlineSpacer}>{metaSpacer}</Text>
              </Text>
            )}
            {!isViewOnceBadgeRow && !isVoiceConsumedBadgeRow && (
              <View
                style={[
                  styles.metaRow,
                  (isPlainText || item.deletedForEveryone) && styles.metaRowInline,
                  hasMediaCaption && styles.metaRowInlineCaption,
                  item.kind === "voice" && styles.metaRowVoice,
                  (item.kind !== "voice" && item.kind !== "location" && item.kind !== "file" && item.kind !== "music" && (item.kind !== "sticker" || isGifSticker) && (item.mediaUrl || isGifSticker) && !hasMediaCaption && styles.metaRowPhotoOverlay),
                  item.kind === "music" && styles.metaRowMusicOverlay,
                  item.kind === "poll" && styles.metaRowPollOverlay,
                  item.kind === "contact" && styles.metaRowContactOverlay,
                  item.kind === "file" && !hasMediaCaption && styles.metaRowFileOverlay,
                  item.kind === "sticker" && !isGifSticker && styles.metaRowStickerOverlay,
                ]}
              >
                {item.kind === "voice" && <Text style={styles.voiceMetaTime}>{voiceTimeLabel}</Text>}
                <View style={styles.metaTimeGroup}>
                  {!!editedLabel && <Text style={styles.metaTime}>{editedLabel}</Text>}
                  <Text style={styles.metaTime}>{formatMessageTime(item.createdAt, i18n.language)}</Text>
                  {isMine && !item.deletedForEveryone && (
                    <MaterialIcons name={item.uploadState === "failed" ? "error-outline" : item.uploadState ? "schedule" : seenByAll ? "done-all" : "done"} size={scalePx(16)} color={seenByAll ? "#FFFFFF" : "rgba(255,255,255,0.65)"} />
                  )}
                </View>
              </View>
            )}
            </View>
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
          {reactions.length > 0 && (
            <View style={[styles.reactionBadgeRow, isMine ? styles.reactionBadgeRowMine : styles.reactionBadgeRowTheirs]}>
              {shownReactions.map((r) => (
                <TouchableOpacity
                  key={r.emoji}
                  activeOpacity={0.7}
                  style={styles.reactionBadgeChip}
                  onPress={() => onReactWithEmoji(r.emoji)}
                  onLongPress={() => setReactionSheetVisible(true)}
                >
                  <LinearGradient colors={["#2C5478", "#152F42"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                  {/* Sayi YOK (kullanici istegi) - kac kisinin / kimin tepki
                      verdigi basili tutunca acilan panelde gorunur. */}
                  <AnimatedEmoji emoji={r.emoji} size={15} />
                </TouchableOpacity>
              ))}
            </View>
          )}
        </TouchableOpacity>
      </View>
      <ReactionDetailsSheet
        visible={reactionSheetVisible}
        groups={reactions.map((r) => ({ emoji: r.emoji, reactors: r.reactors }))}
        onClose={() => setReactionSheetVisible(false)}
      />
      <PhotoViewerModal
        uri={viewOnceViewerUri?.kind === "photo" ? viewOnceViewerUri.uri : null}
        onClose={() => setViewOnceViewerUri(null)}
        senderName={item.fromName}
        sentAt={item.createdAt}
        onReply={onReply}
        onShowInChat={() => onShowInChat(item.id)}
        onReport={() => onReportUser(item.fromUserId, sender?.name || item.fromName)}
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
        onShowInChat={() => onShowInChat(item.id)}
        onReport={() => onReportUser(item.fromUserId, sender?.name || item.fromName)}
        hideForward
        hideDownload
        caption={viewOnceViewerUri?.caption}
      />
    </View>
  );
}

/** Grup sohbeti - DMScreen.tsx'teki ("Kişi Mesajı") ekranla GORUNUM VE
 * ISLEV olarak BIREBIR AYNI: emoji paneli (cikartma/GIF sekmeleri dahil),
 * fotograf/galeri, kamera (foto+video, son medya seridi), sesli mesaj
 * (basili tut/surukleyip kilitle + tek gorunumluk), konum, genel dosya,
 * muzik, kisi karti, anket (+secenek fotograflari/oylama), VE basili tutma
 * menusu (yanitla/sabitle/ilet/sil) ile cift-tik tepki. Kullanicinin
 * "Hepsi birebir aynı yap" istegiyle DM'in 46 migration'da asama asama
 * ulastigi butun bu ozelliklere grup da 0047-0051 migration'larinda ulasti. */
export default function GroupChatScreen({ group, onBack, onOpenInfo, onStartVoiceCall }: Props) {
  const { t, i18n } = useTranslation();
  const [groupDetail, setGroupDetail] = useState<GroupDetail>({
    id: group.id,
    name: group.name,
    avatarUrl: group.avatarUrl,
    creatorId: "",
    members: [],
  });
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [pinnedMessages, setPinnedMessages] = useState<GroupPinnedMessage[]>([]);
  const [pinnedCursor, setPinnedCursor] = useState(0);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState("");
  // Mesaj kutusu yazdikca buyur (oda ekraniyla AYNI): 10 satira kadar, sonrasi kutunun icinde kaydirilir.
  // Olculer stillerde ekran olcegiyle carpiliyor (bkz. utils/screenScale.ts);
  // buradaki hesap da ayni oranla yapilmali.
  const [chatTextHeight, setChatTextHeight] = useState(scalePx(CHAT_LINE_HEIGHT));
  const chatInputHeight = Math.min(CHAT_MAX_LINES, Math.max(1, Math.round(chatTextHeight / scalePx(CHAT_LINE_HEIGHT)))) * scalePx(CHAT_LINE_HEIGHT) + scalePx(CHAT_INPUT_PAD) * 2 - scalePx(CHAT_CLIP_INSET) * 2;
  const chatHasText = input.length > 0;
  const [myUserId, setMyUserId] = useState<string | null>(null);
  // Baglanti kopup geri gelince: kopukken gelen mesajlar kacmasin diye son
  // mesajlar yeniden alinir ve listeyle birlestirilir (daha eski sayfalar ve
  // gonderilmekte olanlar korunur).
  useEffect(
    () =>
      onReconnected(() => {
        socket.emit("group:open", { groupId: group.id }, (res: any) => {
          if (!res?.ok || !Array.isArray(res.messages)) return;
          const fresh: any[] = res.messages;
          const freshIds = new Set(fresh.map((m) => m.id));
          const oldest = fresh.length ? fresh[0].createdAt : Infinity;
          setMessages((prev) => [
            ...prev.filter((m) => !freshIds.has(m.id) && m.createdAt < oldest && !String(m.id).startsWith("local-")),
            ...fresh,
            ...prev.filter((m) => !freshIds.has(m.id) && String(m.id).startsWith("local-")),
          ]);
          setGroupDetail(res.group);
          setPinnedMessages(res.pinned || []);
          setReadState(res.readState || {});
          socket.emit("group:markRead", { groupId: group.id });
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
    const want = group.unreadCount || 0;
    if (want <= 0) return;
    let seen = 0;
    let firstId: string | null = null;
    for (let i = messages.length - 1; i >= 0 && seen < want; i--) {
      const m = messages[i];
      if (m.fromUserId === myUserId || m.kind === "system") break;
      seen++;
      firstId = m.id;
    }
    if (firstId) setUnreadDivider({ id: firstId, count: seen });
  }, [messages, myUserId]);
  const listRef = useRef<FlatList<GroupMessage>>(null);
  // Klavye acilinca liste kisalir; son mesaj mesaj barinin ARKASINDA kalmasin
  // diye liste en alta kaydirilir (eskiden oldugu yerde kaliyordu).
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", () => {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 60);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 300);
    });
    return () => sub.remove();
  }, []);
  const pendingScrollMessageId = useRef<string | null>(null);
  const socket = getSocket();

  const [attachSheetVisible, setAttachSheetVisible] = useState(false);
  const [emojiPanelVisible, setEmojiPanelVisible] = useState(false);
  const messageBarBottomPad = useMessageBarBottomPad(emojiPanelVisible);
  const [replyingTo, setReplyingTo] = useState<GroupReply | null>(null);
  // Yanitlarken medya gonderme: medya gonderilirken o anki yanit alinir
  // (mesaj cubugundaki yanit seridi kapanir) ve mesaj gittikten hemen sonra
  // sunucuda mesaja baglanir (bkz. group:attachReply).
  const replyingToRef = useRef<GroupReply | null>(null);
  replyingToRef.current = replyingTo;
  function takeReply(): GroupReply | null {
    const reply = replyingToRef.current;
    if (reply) {
      replyingToRef.current = null;
      setReplyingTo(null);
    }
    return reply;
  }
  function attachReply(message: { id: string } | null | undefined, reply: GroupReply | null | undefined) {
    if (!message?.id || !reply) return;
    socket.emit("group:attachReply", { groupId: group.id, messageId: message.id, replyTo: reply }, (res: any) => {
      if (res?.ok) setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, replyTo: res.replyTo ?? reply } : m)));
    });
  }
  const [actionMenuMessage, setActionMenuMessage] = useState<GroupMessage | null>(null);
  // Coklu secim: bir mesaj basili tutulup secildikten sonra (ust cubuk secim
  // haline gecer) baska mesajlara DOKUNMAK onlari da secime ekler/cikarir.
  const [extraSelected, setExtraSelected] = useState<GroupMessage[]>([]);
  // Ilet ile birden fazla mesaj secildiyse ilkinden sonrakiler.
  const [forwardMore, setForwardMore] = useState<GroupMessage[]>([]);
  // Duzenlenmekte olan (kendi) mesajim - yazma kutusu "duzenleme" moduna gecer.
  const [editingMessage, setEditingMessage] = useState<GroupMessage | null>(null);
  // Grupta "goruldu": { uyeId: enSonOkumaZamani } (bkz. 0068 group_read_state).
  const [readState, setReadState] = useState<Record<string, number>>({});
  const [seenSheetMessage, setSeenSheetMessage] = useState<GroupMessage | null>(null);
  // Yarim kalan yazi sohbetten cikinca kaybolmaz (bkz. utils/draft.ts).
  useDraft(groupDraftKey(group.id), input, setInput, !editingMessage);
  const [forwardTarget, setForwardTarget] = useState<GroupMessage | null>(null);
  const [contactPickerVisible, setContactPickerVisible] = useState(false);

  // DMScreen.tsx'teki ust bar "üç nokta" menusuyle (Ara/Sessize Al) AYNI -
  // kullanici istegi: kisi mesaji ekranindaki bu menu grup sohbetinde de
  // olsun. "Süreli Mesajlar"/"Bildir" DM'e ozgu kavramlar (sirasiyla
  // konusma bazli kendi kendini yok etme suresi ve TEK bir karsi tarafi
  // bildirme) - grupta hicbir karsiligi olmadigi icin BILINCLI olarak
  // disarida birakildi.
  const [menuVisible, setMenuVisible] = useState(false);
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [muted, setMuted] = useState(false);

  // Tepkiler - DM'deki myReaction/peerReaction ikilisi yerine (N kisi
  // oldugu icin) messageId -> {userId: emoji} haritasi. Sunucuda KALICI
  // (bkz. 0065_message_reactions.sql): gecmis yuklenirken her mesajin
  // "reactions" alaniyla gelir (seedReactions), anlik degisiklikler
  // "group:reaction" olayiyla.
  const [reactionsByMessage, setReactionsByMessage] = useState<Record<string, Record<string, string>>>({});
  function seedReactions(loaded: GroupMessage[]) {
    const withReactions = loaded.filter((m) => m.reactions && Object.keys(m.reactions).length > 0);
    if (!withReactions.length) return;
    setReactionsByMessage((prev) => {
      const next = { ...prev };
      for (const m of withReactions) next[m.id] = { ...m.reactions };
      return next;
    });
  }
  // "Yaziyor..." (bkz. utils/typing.ts) - gonderen ve alan taraf.
  const typingEmitter = useTypingEmitter((isTyping) => socket.emit("group:typing", { groupId: group.id, isTyping }));
  const { typing: typingUsers, setTyping: setTypingUser, clearTyping: clearTypingUser } = useTypingUsers(group.id);
  const typingUserIds = Object.keys(typingUsers);
  useEffect(() => {
    function handleTyping({ groupId, fromUserId, name, isTyping }: { groupId: string; fromUserId: string; name: string; isTyping: boolean }) {
      if (groupId !== group.id) return;
      setTypingUser(fromUserId, name || "", !!isTyping);
    }
    socket.on("group:typing", handleTyping);
    return () => {
      socket.off("group:typing", handleTyping);
    };
  }, [group.id]);
  useEffect(() => {
    if (typingUserIds.length > 0 && older.isNearBottom()) setTimeout(() => listRef.current?.scrollToOffset({ offset: 999999, animated: true }), 60);
  }, [typingUserIds.length > 0]);

  // Eski mesajlari sayfa sayfa yukleme (bkz. utils/olderMessages.ts).
  // "En alta in" dugmesi + yeni mesaj sayaci (bkz. utils/jumpToBottom.ts).
  const jump = useJumpToBottom(listRef, group.id);
  const older = useOlderMessages<GroupMessage>({
    listRef,
    chatKey: group.id,
    oldestId: messages.length ? messages[0].id : null,
    fetchOlder: (beforeMessageId) =>
      new Promise((resolve) => {
        socket.emit("group:loadOlder", { beforeMessageId }, (res: any) => resolve(res?.ok ? { messages: res.messages || [], hasMore: !!res.hasMore } : null));
      }),
    onPrepend: (olderMessages) => {
      seedReactions(olderMessages);
      setMessages((prev) => {
        const known = new Set(prev.map((m) => m.id));
        return [...olderMessages.filter((m) => !known.has(m.id)), ...prev];
      });
    },
  });
// Kendi gonderdigim mesaj: yukarida eski mesajlari okuyor olsam bile en
  // alta inilir (onContentSizeChange artik alttan uzaktayken inmiyor).
  const lastMessage = messages[messages.length - 1];
  useEffect(() => {
    if (lastMessage && myUserId && lastMessage.fromUserId === myUserId && !older.isPrepending()) {
      setTimeout(() => listRef.current?.scrollToOffset({ offset: 999999, animated: false }), 50);
    }
  }, [lastMessage?.id]);
    const [quickReactionEmoji, setQuickReactionEmoji] = useState("❤️");
  const lastTapRef = useRef<Record<string, number>>({});

  // Fotograf/galeri.
  const [pendingImages, setPendingImages] = useState<string[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Kullanici: "Fotoğraf gerektiren heryerde bu ekran açılacak" - DMScreen.tsx
  // ile AYNI mimari: native'de uygulama ICI GalleryPickerModal'i acar,
  // web'de (expo-media-library gercek foto listeleyemedigi icin) eski
  // ImagePicker.launchImageLibraryAsync akisina duser (bkz. pickImage).
  const [galleryPickerVisible, setGalleryPickerVisible] = useState(false);
  const [galleryPickerMode, setGalleryPickerMode] = useState<"default" | "sticker" | "gif">("default");

  // Video kuyrugu - SendVideoSheet'te onizlenip gonderiliyor (DM'deki
  // videoQueue ile AYNI, trim/kirpma/mute GERCEK transcode YAPMAZ - sadece
  // metadata, bkz. SendVideoSheet'in kendi dosya basi notu).
  const [videoQueue, setVideoQueue] = useState<{ uri: string; mimeType?: string | null }[]>([]);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState(0);

  // Ani kamera cekimi - artik DM'deki gibi foto VE video modu var.
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [quickCaptureActive, setQuickCaptureActive] = useState(false);
  const [quickCameraReady, setQuickCameraReady] = useState(false);
  const [quickCameraFacing, setQuickCameraFacing] = useState<"back" | "front">("back");
  const [quickCameraFlash, setQuickCameraFlash] = useState<"off" | "on">("off");
  const [quickCameraMode, setQuickCameraMode] = useState<"photo" | "video">("photo");
  const [capturingQuickPhoto, setCapturingQuickPhoto] = useState(false);
  const [isRecordingVideo, setIsRecordingVideo] = useState(false);
  const [recordingElapsedSec, setRecordingElapsedSec] = useState(0);
  const recordingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cameraRef = useRef<CameraView>(null);

  // Konum/dosya/muzik/anket - DM'deki ile AYNI state'ler.
  const [locationPickerVisible, setLocationPickerVisible] = useState(false);
  const [filePreviewVisible, setFilePreviewVisible] = useState(false);
  const [pendingAttachKind, setPendingAttachKind] = useState<"file" | "music">("file");
  const [pendingFiles, setPendingFiles] = useState<PickedFileAsset[]>([]);
  const [fileCaption, setFileCaption] = useState("");
  const [fileUploadProgress, setFileUploadProgress] = useState(0);
  const [sendingFile, setSendingFile] = useState(false);
  const [recentFiles, setRecentFiles] = useState<RecentFileEntry[]>([]);
  const [recentSelectionMode, setRecentSelectionMode] = useState(false);
  const [selectedRecentUris, setSelectedRecentUris] = useState<string[]>([]);
  const [recentMusic, setRecentMusic] = useState<RecentFileEntry[]>([]);
  const [musicSelectionMode, setMusicSelectionMode] = useState(false);
  const [selectedMusicUris, setSelectedMusicUris] = useState<string[]>([]);
  const [pollComposerVisible, setPollComposerVisible] = useState(false);
  const [sendingPoll, setSendingPoll] = useState(false);

  // Tek-gorunumluk medya goruntuyecisindeki "Bildir" icin - DMScreen.tsx'teki
  // AYNI "report:submit" (kullanici bazli rapor) akisi.
  const [reportVisible, setReportVisible] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportTarget, setReportTarget] = useState<{ userId: string; name: string } | null>(null);
  function openReportSheet(userId: string, name: string) {
    // Ortak sikayet penceresi (sebep secimi) - bkz. components/ReportSheet.tsx
    openReport({ targetUserId: userId, targetName: name, contextType: "group", contextId: group.id });
  }
  function submitReport() {
    const reason = reportReason.trim();
    if (!reason || !reportTarget) return;
    socket.emit("report:submit", { targetUserId: reportTarget.userId, reason }, (res: any) => {
      if (res?.ok) showAlert(t("dm.reportSentTitle"), t("dm.reportSentBody"));
      else showAlert(t("dm.reportFailedTitle"), t("dm.reportFailedBody"));
    });
    setReportReason("");
    setReportVisible(false);
  }

  // Cikartma/GIF - DM'deki ile AYNI kisisel (cihaz basina, AsyncStorage)
  // listeler, grup/DM ayrimi olmadan paylasilir.
  const [customStickers, setCustomStickers] = useState<CustomSticker[]>([]);
  const [customGifs, setCustomGifs] = useState<CustomGif[]>([]);
  const [creatingSticker, setCreatingSticker] = useState(false);
  const [creatingGif, setCreatingGif] = useState(false);
  const [gifVideoUri, setGifVideoUri] = useState<string | null>(null);

  // Sesli mesaj kaydi - DMScreen.tsx'teki ile BIREBIR AYNI.
  const audioRecorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const recorderState = useAudioRecorderState(audioRecorder, 200);
  const waveHistoryRef = useRef<number[]>([]);
  const lastMeteringTickRef = useRef(-1);
  // Eklenen toplam ornek sayisi - dalga akici kaysin diye (bkz. LiveRecordWave).
  const waveSeqRef = useRef(0);
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [sendingVoice, setSendingVoice] = useState(false);
  const [recordingLocked, setRecordingLocked] = useState(false);
  // Duraklat -> dinle -> devam et (bkz. hooks/useVoiceSegments.ts).
  const voiceSeg = useVoiceSegments(audioRecorder);
  const recordingPaused = voiceSeg.paused;
  const [voiceOnceView, setVoiceOnceView] = useState(false);
  const recordDragX = useRef(new Animated.Value(0)).current;
  const recordDragY = useRef(new Animated.Value(0)).current;
  const recordLockedRef = useRef(false);
  const consumedOnceRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setMyUserId(data.user?.id ?? null));
  }, []);

  // DMScreen.tsx'teki "dm_muted_${peer.userId}" ile AYNI mantik - sadece bu
  // cihaza ozgu (AsyncStorage), sunucuya hic bildirilmiyor.
  const muteStorageKey = `group_muted_${group.id}`;
  useEffect(() => {
    AsyncStorage.getItem(muteStorageKey).then((v) => setMuted(v === "1"));
  }, [muteStorageKey]);
  async function toggleMute() {
    await setMutedValue(!muted);
  }
  // Grup Bilgisi ekranindaki "Sessize Al" tusu da bunu kullanir (acik deger
  // verilir ki o ekrandan art arda basinca eski durumla karismasin).
  async function setMutedValue(next: boolean) {
    setMuted(next);
    // Bildirimi GERCEKTEN susturan ayar sunucuda (bkz. DMListScreen toggleMuted).
    getSocket().emit("group:setMuted", { groupId: group.id, muted: next }, () => {});
    if (next) await AsyncStorage.setItem(muteStorageKey, "1");
    else await AsyncStorage.removeItem(muteStorageKey);
  }

  useEffect(() => {
    getCustomStickers().then(setCustomStickers);
    getCustomGifs().then(setCustomGifs);
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) return;
      const { data: profile } = await supabase.from("profiles").select("default_reaction_emoji").eq("id", data.user.id).maybeSingle();
      if (profile?.default_reaction_emoji) setQuickReactionEmoji(profile.default_reaction_emoji);
    })();
  }, []);

  const memberById = new Map(groupDetail.members.map((m) => [m.userId, m]));

  useEffect(() => {
    socket.emit("group:open", { groupId: group.id }, (res: any) => {
      setLoading(false);
      if (!res?.ok) return;
      setGroupDetail(res.group);
      setMessages(res.messages || []);
      seedReactions(res.messages || []);
      older.setInitialHasMore(!!res.hasMore);
      setPinnedMessages(res.pinned || []);
      setReadState(res.readState || {});
      socket.emit("group:markRead", { groupId: group.id });
    });

    function handleIncoming({ groupId, message }: { groupId: string; message: GroupMessage }) {
      if (groupId !== group.id) return;
      clearTypingUser(message.fromUserId); // mesaji geldi - "yaziyor" balonu kalksin
      if (message.kind !== "system") {
        jump.noteIncoming(); // yukaridaysam sayac artsin
        socket.emit("group:markRead", { groupId: group.id }); // ekran acik: gordum
      }
      // Bilgilendirme mesajlari bana da yayinlanir (bkz. server
      // broadcastGroupSystemMessages) - ayni mesaj iki kez eklenmesin.
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
    }
    socket.on("group:message", handleIncoming);

    function handleMediaOnceConsumed({ groupId, messageId }: { groupId: string; messageId: string }) {
      if (groupId !== group.id) return;
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, viewOnceConsumed: true, mediaUrl: undefined } : m)));
    }
    socket.on("group:message:mediaOnceConsumed", handleMediaOnceConsumed);

    function handlePollVote({ groupId, messageId, votes }: { groupId: string; messageId: string; votes: number[] }) {
      if (groupId !== group.id) return;
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, pollVotes: votes } : m)));
    }
    socket.on("group:pollVote", handlePollVote);

    function handleReaction({ groupId, fromUserId, messageId, emoji }: { groupId: string; fromUserId: string; messageId: string; emoji: string | null }) {
      if (groupId !== group.id) return;
      setReactionsByMessage((prev) => {
        const forMessage = { ...(prev[messageId] || {}) };
        if (emoji) forMessage[fromUserId] = emoji;
        else delete forMessage[fromUserId];
        return { ...prev, [messageId]: forMessage };
      });
    }
    socket.on("group:reaction", handleReaction);

    // "Benden sil" baska bir cihazimda yapildi - burada da kaybolsun.
    function handleDeletedForMe({ groupId, messageId }: { groupId: string; messageId: string }) {
      if (groupId !== group.id) return;
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      setPinnedMessages((prev) => prev.filter((p) => p.message.id !== messageId));
    }
    socket.on("group:message:deletedForMe", handleDeletedForMe);
    function handleReplyAttached({ messageId, replyTo }: { messageId: string; replyTo: GroupReply }) {
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, replyTo } : m)));
    }
    function handleDeletedForEveryone({ groupId, messageId }: { groupId: string; messageId: string }) {
      if (groupId !== group.id) return;
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, deletedForEveryone: true } : m)));
    }
    socket.on("group:message:deletedForEveryone", handleDeletedForEveryone);
    socket.on("group:message:replyAttached", handleReplyAttached);

    function handlePinned({ groupId, messageId, pinnedBy, pinnedAt }: { groupId: string; messageId: string; pinnedBy: string; pinnedAt: number }) {
      if (groupId !== group.id) return;
      setMessages((current) => {
        const message = current.find((m) => m.id === messageId);
        if (message) setPinnedMessages((prev) => (prev.some((p) => p.message.id === messageId) ? prev : [...prev, { message, pinnedBy, pinnedAt }]));
        return current;
      });
    }
    socket.on("group:message:pinned", handlePinned);

    function handleUnpinned({ groupId, messageId }: { groupId: string; messageId: string }) {
      if (groupId !== group.id) return;
      setPinnedMessages((prev) => prev.filter((p) => p.message.id !== messageId));
    }
    socket.on("group:message:unpinned", handleUnpinned);

    function handleEdited({ groupId, message }: { groupId: string; message: GroupMessage }) {
      if (groupId !== group.id) return;
      applyEditedMessage(message);
    }
    socket.on("group:message:edited", handleEdited);

    function handleRead({ groupId, userId, at }: { groupId: string; userId: string; at: number }) {
      if (groupId !== group.id) return;
      setReadState((prev) => ({ ...prev, [userId]: Math.max(prev[userId] || 0, at) }));
    }
    socket.on("group:read", handleRead);

    return () => {
      socket.off("group:message:edited", handleEdited);
      socket.off("group:read", handleRead);
      socket.off("group:message", handleIncoming);
      socket.off("group:message:mediaOnceConsumed", handleMediaOnceConsumed);
      socket.off("group:pollVote", handlePollVote);
      socket.off("group:reaction", handleReaction);
      socket.off("group:message:deletedForMe", handleDeletedForMe);
      socket.off("group:message:deletedForEveryone", handleDeletedForEveryone);
      socket.off("group:message:replyAttached", handleReplyAttached);
      socket.off("group:message:pinned", handlePinned);
      socket.off("group:message:unpinned", handleUnpinned);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.id]);

  // Kullanici: "Üç noktaya basınca kurucu neler görmeli ... Hepsini
  // yapalım" - Yönetici Yap/Gruptan Çıkar aksiyonlari (bkz.
  // RootNavigator.tsx GroupInfoRoute) sunucudan TUM cevrimici uyelere
  // yayinlaniyor. AYRI bir effect'te (myUserId'ye bagli) - yukaridaki
  // "group:open" effect'i tekrar tetiklenip mesajlari BASTAN cekmesin diye.
  useEffect(() => {
    function handleMemberRemoved({ groupId, userId }: { groupId: string; userId: string }) {
      if (groupId !== group.id) return;
      if (myUserId && userId === myUserId) {
        showAlert(t("friends.groupInfoTitle"), t("friends.groupMemberRemovedSelfBody"));
        onBack();
        return;
      }
      setGroupDetail((prev) => ({ ...prev, members: prev.members.filter((m) => m.userId !== userId) }));
    }
    socket.on("group:memberRemoved", handleMemberRemoved);

    function handleMemberAdminChanged({ groupId, userId, isAdmin }: { groupId: string; userId: string; isAdmin: boolean }) {
      if (groupId !== group.id) return;
      setGroupDetail((prev) => ({ ...prev, members: prev.members.map((m) => (m.userId === userId ? { ...m, isAdmin } : m)) }));
    }
    socket.on("group:memberAdminChanged", handleMemberAdminChanged);

    // Biri kendi istegiyle ayrildi ya da yeni uyeler eklendi (bkz. server
    // "group:leave" / "group:addMembers").
    function handleMemberLeft({ groupId, userId }: { groupId: string; userId: string }) {
      if (groupId !== group.id) return;
      setGroupDetail((prev) => ({ ...prev, members: prev.members.filter((m) => m.userId !== userId) }));
    }
    socket.on("group:memberLeft", handleMemberLeft);
    function handleMembersChanged({ groupId, members }: { groupId: string; members: GroupMember[] }) {
      if (groupId !== group.id || !Array.isArray(members)) return;
      setGroupDetail((prev) => ({ ...prev, members }));
    }
    socket.on("group:membersChanged", handleMembersChanged);

    return () => {
      socket.off("group:memberLeft", handleMemberLeft);
      socket.off("group:membersChanged", handleMembersChanged);
      socket.off("group:memberRemoved", handleMemberRemoved);
      socket.off("group:memberAdminChanged", handleMemberAdminChanged);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.id, myUserId]);

  function handleConsumeMediaOnce(messageId: string) {
    if (consumedOnceRef.current.has(messageId)) return;
    consumedOnceRef.current.add(messageId);
    socket.emit("group:consumeMediaOnce", { groupId: group.id, messageId }, (res: any) => {
      if (!res?.ok) consumedOnceRef.current.delete(messageId);
    });
  }

  function scrollToMessage(id: string) {
    const index = messages.findIndex((m) => m.id === id);
    if (index === -1) return;
    pendingScrollMessageId.current = id;
    listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
  }

  function handleMessageTap(message: GroupMessage) {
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
    if (!myUserId) return;
    const mine = reactionsByMessage[message.id]?.[myUserId];
    const next = mine === quickReactionEmoji ? null : quickReactionEmoji;
    setReactionsByMessage((prev) => {
      const forMessage = { ...(prev[message.id] || {}) };
      if (next) forMessage[myUserId] = next;
      else delete forMessage[myUserId];
      return { ...prev, [message.id]: forMessage };
    });
    socket.emit("group:react", { groupId: group.id, messageId: message.id, emoji: next });
  }

  // Tepki kutusuna dokunma: o emoji zaten benim tepkimse geri ceker,
  // degilse tepkimi o emojiye cevirir (handleMessageTap ile ayni kayit yolu).
  function reactWithEmoji(message: GroupMessage, emoji: string) {
    if (!myUserId) return;
    const mine = reactionsByMessage[message.id]?.[myUserId];
    const next = mine === emoji ? null : emoji;
    setReactionsByMessage((prev) => {
      const forMessage = { ...(prev[message.id] || {}) };
      if (next) forMessage[myUserId] = next;
      else delete forMessage[myUserId];
      return { ...prev, [message.id]: forMessage };
    });
    socket.emit("group:react", { groupId: group.id, messageId: message.id, emoji: next });
  }

  function applyEditedMessage(message: GroupMessage) {
    setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, text: message.text, editedAt: message.editedAt } : m)));
    setPinnedMessages((prev) =>
      prev.map((p) => (p.message.id === message.id ? { ...p, message: { ...p.message, text: message.text, editedAt: message.editedAt } } : p))
    );
  }

  // Sadece kendi duz metin mesajim ve ilk 15 dakika (sunucu da ayni kurali uygular).
  function canEdit(message: GroupMessage) {
    return (
      message.fromUserId === myUserId &&
      (!message.kind || message.kind === "text") &&
      !message.mediaUrl &&
      !message.deletedForEveryone &&
      Date.now() - message.createdAt < EDIT_WINDOW_MS
    );
  }
  function startEdit(message: GroupMessage) {
    closeActionMenu();
    setReplyingTo(null);
    setEditingMessage(message);
    setInput(message.text);
  }
  function cancelEdit() {
    setEditingMessage(null);
    setInput("");
  }

  function startReply(message: GroupMessage, quickText?: string) {
    if (typeof quickText !== "string") setEditingMessage(null);
    const reply = {
      text: message.text,
      fromName: message.fromUserId === myUserId ? t("dm.you") : message.fromName,
      kind: message.kind === "system" ? undefined : message.kind,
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
      socket.emit("group:send", { groupId: group.id, text: quickText.trim(), replyTo: reply }, (res: any) => {
        if (res?.ok) setMessages((prev) => [...prev, res.message]);
        else showAlert(t("dm.sendFailedTitle"), res?.error || t("dm.genericSendErrorBody"));
      });
      return;
    }
    setReplyingTo(reply);
  }

  function openActionMenu(message: GroupMessage) {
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
  async function handleCopy(message: GroupMessage) {
    closeActionMenu();
    await Clipboard.setStringAsync(message.text || "");
  }
  function handleDeleteForMe(message: GroupMessage) {
    closeActionMenu();
    showAlert(t("dm.deleteForMeConfirmTitle"), t("dm.deleteForMeConfirmBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("dm.actionDeleteForMe"),
        style: "destructive",
        onPress: () => {
          socket.emit("group:deleteMessage", { groupId: group.id, messageId: message.id, forEveryone: false }, (res: any) => {
            if (res?.ok) {
              setMessages((prev) => prev.filter((m) => m.id !== message.id));
              setPinnedMessages((prev) => prev.filter((p) => p.message.id !== message.id));
            }
          });
        },
      },
    ]);
  }
  function handleDeleteForEveryone(message: GroupMessage) {
    closeActionMenu();
    showAlert(t("dm.deleteForEveryoneConfirmTitle"), t("dm.deleteForEveryoneConfirmBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("dm.actionDeleteForEveryone"),
        style: "destructive",
        onPress: () => socket.emit("group:deleteMessage", { groupId: group.id, messageId: message.id, forEveryone: true }, () => {}),
      },
    ]);
  }
  function handleDeleteTap(message: GroupMessage) {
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
  function handlePinToggle(message: GroupMessage) {
    closeActionMenu();
    const isPinned = pinnedMessages.some((p) => p.message.id === message.id);
    if (isPinned) socket.emit("group:unpinMessage", { groupId: group.id, messageId: message.id }, () => {});
    else socket.emit("group:pinMessage", { groupId: group.id, messageId: message.id }, () => {});
  }
  function openForwardPicker(message: GroupMessage) {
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
      socket.emit("group:forwardToDm", { toUserIds: userIds, toGroupIds: groupIds, message: list[i] }, () => sendNext(i + 1));
    };
    sendNext(0);
  }

  function openContactPicker() {
    setAttachSheetVisible(false);
    setContactPickerVisible(true);
  }
  function sendContacts(userIds: string[]) {
    if (!userIds.length) return;
    setContactPickerVisible(false);
    userIds.forEach((sharedUserId) => {
      socket.emit("group:sendContact", { groupId: group.id, sharedUserId }, (res: any) => {
        if (res?.ok && res.message) setMessages((prev) => [...prev, res.message]);
        else if (!res?.ok) showAlert(t("dm.sendFailedTitle"), res?.error || t("dm.genericSendErrorBody"));
      });
    });
  }

  function openPollComposer() {
    setAttachSheetVisible(false);
    setPollComposerVisible(true);
  }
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
      socket.emit("group:sendPoll", { groupId: group.id, question, options, optionImages: hasImages ? uploadedImages : undefined }, (res: any) => {
        if (res?.ok && res.message) {
          setMessages((prev) => [...prev, res.message]);
          setPollComposerVisible(false);
        } else if (!res?.ok) showAlert(t("dm.sendFailedTitle"), res?.error || t("dm.genericSendErrorBody"));
      });
    } catch (err: any) {
      showAlert(t("dm.sendFailedTitle"), err?.message || t("dm.genericSendErrorBody"));
    } finally {
      setSendingPoll(false);
    }
  }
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
    socket.emit("group:votePoll", { groupId: group.id, messageId, optionIndex }, (res: any) => {
      if (res?.ok && res.votes) setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, pollVotes: res.votes } : m)));
    });
  }

  function openLocationPicker() {
    setAttachSheetVisible(false);
    setLocationPickerVisible(true);
  }
  function handleLocationPickerConfirm(loc: PickedLocation) {
    setLocationPickerVisible(false);
    socket.emit("group:sendLocation", { groupId: group.id, latitude: loc.latitude, longitude: loc.longitude }, (res: any) => {
      if (res?.ok && res.message) setMessages((prev) => [...prev, res.message]);
      else if (!res?.ok) showAlert(t("dm.sendFailedTitle"), res?.error || t("dm.genericSendErrorBody"));
    });
  }

  function openFilePreview() {
    setAttachSheetVisible(false);
    setPendingAttachKind("file");
    setPendingFiles([]);
    setRecentSelectionMode(false);
    setSelectedRecentUris([]);
    setFilePreviewVisible(true);
    getRecentFiles().then(setRecentFiles);
  }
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
    if (recentSelectionMode) return toggleRecentSelection(file.uri);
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
  function confirmRecentSelection() {
    const chosen = recentFiles.filter((f) => selectedRecentUris.includes(f.uri)).map((f) => ({ uri: f.uri, name: f.name, size: f.size, mimeType: f.mimeType }));
    if (chosen.length) sendFilesDirect(chosen);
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
      void sendLocal({ kind: "file", ...info }, asset.uri, ext, asset.mimeType || "application/octet-stream", "group:sendFile", info);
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
    if (musicSelectionMode) return toggleMusicSelection(file.uri);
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
  function confirmMusicSelection() {
    const chosen = recentMusic.filter((f) => selectedMusicUris.includes(f.uri)).map((f) => ({ uri: f.uri, name: f.name, size: f.size, mimeType: f.mimeType }));
    if (chosen.length) sendMusicFilesDirect(chosen);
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
      void sendLocal({ kind: "music", ...info }, asset.uri, ext, asset.mimeType || "application/octet-stream", "group:sendMusic", info);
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
    const ext = asset.name.split(".").pop()?.toLowerCase() || "bin";
    const info = { fileName: asset.name, fileSize: asset.size, mimeType: asset.mimeType };
    void sendLocal({ kind: isMusic ? "music" : "file", ...info, text: caption || "" }, asset.uri, ext, asset.mimeType || "application/octet-stream", isMusic ? "group:sendMusic" : "group:sendFile", { ...info, caption });
  }

  function sendSticker(stickerId: string | null, mediaUrl: string | null) {
    if (!myUserId) return;
    setEmojiPanelVisible(false);
    const reply = takeReply();
    socket.emit("group:sendSticker", { groupId: group.id, stickerId: stickerId ?? undefined, mediaUrl: mediaUrl ?? undefined }, (res: any) => {
      if (res?.ok && res.message) {
        setMessages((prev) => [...prev, res.message]);
        attachReply(res.message, reply);
      }
      else if (!res?.ok) showAlert(t("dm.sendFailedTitle"), res?.error || t("dm.genericSendErrorBody"));
    });
  }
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
      showAlert(t("dm.sendFailedTitle"), err?.message || t("dm.genericSendErrorBody"));
    } finally {
      setCreatingSticker(false);
    }
  }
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
      showAlert(t("dm.sendFailedTitle"), err?.message || t("dm.genericSendErrorBody"));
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

  function sendMessage() {
    const text = input.trim();
    if (!text) return;
    typingEmitter.stopTyping();
    if (editingMessage) {
      const target = editingMessage;
      setEditingMessage(null);
      setInput("");
      Keyboard.dismiss();
      if (text === target.text) return;
      socket.emit("group:editMessage", { groupId: group.id, messageId: target.id, text }, (res: any) => {
        if (!res?.ok || !res.message) {
          showAlert(t("chat.editFailedTitle"), res?.error === "too_late" ? t("chat.editTooLate") : t("dm.genericSendErrorBody"));
          return;
        }
        applyEditedMessage(res.message);
      });
      return;
    }
    const replyTo = replyingTo;
    setInput("");
    setReplyingTo(null);
    Keyboard.dismiss();
    socket.emit("group:send", { groupId: group.id, text, replyTo }, (res: any) => {
      if (!res?.ok) {
        showAlert(t("dm.sendFailedTitle"), res?.error || t("dm.genericSendErrorBody"));
        return;
      }
      setMessages((prev) => [...prev, res.message]);
    });
  }

  // GERCEK grup aramasini baslatir - useCallEngine.ts'teki "mesh" mimarisi
  // sayesinde (bkz. RootNavigator.tsx GroupChatRoute/useRealCallWiring)
  // sunucu tarafinda HICBIR yeni kod gerekmedi: ilk uyeyle normal bir 1'e 1
  // arama baslatilip (startCall), araya giren KISI ZATEN "accepted" sayildigi
  // icin kalan uyeler sirayla "Arama Ekle" (addToCall) ile ayni aramaya
  // eklenir - herkes pratikte ayni anda calinir.
  function handleCallPress() {
    const others = groupDetail.members.filter((m) => m.userId !== myUserId);
    if (others.length === 0) {
      showAlert(t("friends.groupCallAction"), t("dm.groupCallNoMembers"));
      return;
    }
    if (onStartVoiceCall) onStartVoiceCall(others);
    else showAlert(t("friends.groupCallAction"), t("profile.comingSoon"));
  }

  function insertEmoji(emoji: string) {
    setInput((prev) => prev + emoji);
  }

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

  function removePendingImage(index: number) {
    setPendingImages((prev) => prev.filter((_, i) => i !== index));
  }
  function replacePendingImage(index: number, uri: string) {
    setPendingImages((prev) => prev.map((u, i) => (i === index ? uri : u)));
  }

  // --- Fotograf gonderme (WhatsApp duzeni; oda ekraniyla AYNI) -----------
  // "Gonder"e basilir basilmaz fotograf sohbete DUSER (cihazdaki dosyadan),
  // kosesinde yukleme isareti doner; onizleme hemen kapanir. Yukleme bitince
  // sunucudan gelen gercek mesaj ayni yerde yerini alir. Yuklenemezse
  // fotograf KAYBOLMAZ: kendiliginden 3 kez denenir, yine olmazsa balonda
  // "yeniden dene" isareti kalir, dokununca tekrar dener.
  const localImagesRef = useRef(new Map<string, { uri: string; caption?: string; viewOnce: boolean; onceSeconds?: number; reply?: GroupReply | null }>());

  async function finishLocalImage(localId: string, upload: Promise<string>) {
    try {
      const mediaUrl = await upload;
      const job = localImagesRef.current.get(localId);
      if (!job) return;
      const res: any = await new Promise((resolve) =>
        socket.emit("group:sendImage", { groupId: group.id, mediaUrl: withOnceSeconds(mediaUrl, job.onceSeconds), caption: job.caption, viewOnce: job.viewOnce }, resolve)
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
      const res: any = await new Promise((resolve) => socket.emit(event, { groupId: group.id, mediaUrl, ...payload }, resolve));
      if (!res?.ok) throw new Error(res?.error || "send-failed");
      attachReply(res.message, reply);
      return res.message;
    });
    setMessages((prev) => [...prev, { id: localId, uploadState: "uploading", groupId: group.id, fromUserId: myUserId, fromName: "", text: "", replyTo: reply, createdAt: Date.now(), mediaUrl: uri, ...fields } as (typeof prev)[number]]);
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
            groupId: group.id,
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

  async function sendPickedVideo(uri: string, mimeType: string | null | undefined, caption: string, meta: VideoSendMeta) {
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
          socket.emit("group:sendSticker", { groupId: group.id, stickerId: "gif-custom", mediaUrl: gifUrl }, (res: any) => {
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
      void sendLocal({ kind: "video", text: caption || "", viewOnce: meta.viewOnce || undefined }, uri, ext, contentType, "group:sendVideo", { caption: caption || undefined, viewOnce: meta.viewOnce });
      setVideoQueue((prev) => prev.slice(1));
    } catch (err: any) {
      showAlert(t("dm.sendFailedTitle"), err?.message || t("dm.genericSendErrorBody"));
    } finally {
      setUploadingVideo(false);
      setVideoUploadProgress(0);
    }
  }

  async function startQuickCapture() {
    if (!cameraPermission?.granted) {
      const res = await requestCameraPermission();
      if (!res.granted) {
        showAlert(t("dm.permissionRequiredTitle"), t("dm.cameraPermissionRequiredBody"));
        return;
      }
    }
    setQuickCameraReady(false);
    setQuickCameraFacing("back");
    setQuickCameraFlash("off");
    setQuickCameraMode("photo");
    setCapturingQuickPhoto(false);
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
    setQuickCameraReady(true);
  }
  function toggleQuickCameraFacing() {
    setQuickCameraFacing((f) => (f === "back" ? "front" : "back"));
  }
  function toggleQuickCameraFlash() {
    setQuickCameraFlash((f) => (f === "off" ? "on" : "off"));
  }
  function handleQuickGalleryPress() {
    setQuickCaptureActive(false);
    pickImage();
  }
  function handleFilmstripPickAsset(asset: FilmstripPickedAsset) {
    setQuickCaptureActive(false);
    handleGalleryPickerConfirm([{ uri: asset.uri, type: asset.type, mimeType: asset.type === "video" ? "video/mp4" : "image/jpeg" }]);
  }

  function handleQuickShutterPress() {
    if (quickCameraMode === "video") handleQuickVideoShutterPress();
    else handleQuickPhotoShutterPress();
  }

  async function handleQuickPhotoShutterPress() {
    if (capturingQuickPhoto || !quickCameraReady) return;
    setCapturingQuickPhoto(true);
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const photo = await cameraRef.current?.takePictureAsync({ quality: 0.7 });
        if (photo?.uri) {
          setQuickCaptureActive(false);
          setCapturingQuickPhoto(false);
          setPendingImages((prev) => [...prev, photo.uri]);
          return;
        }
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
    setCapturingQuickPhoto(false);
  }

  async function handleQuickVideoShutterPress() {
    if (!quickCameraReady) return;
    if (isRecordingVideo) {
      cameraRef.current?.stopRecording();
      return;
    }
    setIsRecordingVideo(true);
    setRecordingElapsedSec(0);
    if (recordingIntervalRef.current) clearInterval(recordingIntervalRef.current);
    recordingIntervalRef.current = setInterval(() => setRecordingElapsedSec((s) => s + 1), 1000);
    try {
      const video = await cameraRef.current?.recordAsync({ maxDuration: 60 });
      if (video?.uri) {
        setQuickCaptureActive(false);
        setVideoQueue((prev) => [...prev, { uri: video.uri, mimeType: "video/mp4" }]);
      }
    } catch {
      // kayit basarisiz/iptal - ekran acik kalir
    } finally {
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }
      setIsRecordingVideo(false);
    }
  }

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
      void sendLocal({ kind: "voice", durationMs: part.durationMs, viewOnce: viewOnce || undefined }, part.uri, "m4a", "audio/m4a", "group:sendVoice", { durationMs: part.durationMs, viewOnce });
    }
  }

  const micPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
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
      // eslint-disable-next-line react-hooks/exhaustive-deps
    })
  ).current;

  const recordCancelHintOpacity = recordDragX.interpolate({
    inputRange: [-CANCEL_DRAG_THRESHOLD, -10, 0],
    outputRange: [0, 1, 1],
    extrapolate: "clamp",
  });

  if (voiceRecording && recorderState.durationMillis !== lastMeteringTickRef.current) {
    lastMeteringTickRef.current = recorderState.durationMillis;
    const db = recorderState.metering ?? -60;
    const norm = Math.min(1, Math.max(0, (db + 60) / 60));
    waveHistoryRef.current = [...waveHistoryRef.current, norm].slice(-RECORD_WAVE_KEEP);
    waveSeqRef.current += 1;
  }
  const waveHeights = Array.from({ length: WAVE_BAR_COUNT }, (_, i) => {
    const idx = waveHistoryRef.current.length - WAVE_BAR_COUNT + i;
    const norm = idx >= 0 ? waveHistoryRef.current[idx] : 0;
    return 4 + norm * 14;
  });

  const myGroupMemberIds = groupDetail.members.map((m) => m.userId);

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
                    socket.emit("group:deleteMessage", { groupId: group.id, messageId: x.id, forEveryone: false }, (res: any) => {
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
    const items: { label: string; icon: React.ReactNode; danger?: boolean; onPress: () => void }[] = [
      {
        label: t("dm.actionReply"),
        icon: (
          <View style={{ transform: [{ scaleX: -1 }] }}>
            <Icon name="undoArrow" size={21} color={TEXT} />
          </View>
        ),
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
      { label: t("dm.actionForward"), icon: <Icon name="undoArrow" size={21} color={TEXT} />, onPress: () => openForwardPicker(m) },
      { label: t("dm.actionDeleteForMe"), icon: <Trash2 size={21} color="#FF4D4F" />, danger: true, onPress: () => handleDeleteTap(m) },
    ];
    // Kendi mesajim: "Görenler" + (duz metin ve ilk 15 dakikadaysa) "Düzenle".
    if (m.fromUserId === myUserId) {
      items.splice(1, 0, {
        label: t("chat.actionSeenBy"),
        icon: <Eye size={21} color={TEXT} />,
        onPress: () => {
          closeActionMenu();
          setSeenSheetMessage(m);
        },
      });
      if (canEdit(m)) items.splice(1, 0, { label: t("chat.actionEdit"), icon: <Pencil size={20} color={TEXT} />, onPress: () => startEdit(m) });
    }
    return items;
  })();

  // DMScreen.tsx'teki "notExpired"/"visibleMessages" ile AYNI mantik (gruplarda
  // mesaj suresi/expiresAt kavrami YOK, bu yuzden sadece arama filtresi var).
  const visibleMessages =
    searchVisible && searchQuery.trim()
      ? messages.filter((m) => m.text.toLowerCase().includes(searchQuery.trim().toLowerCase()))
      : messages;

  // "@kullaniciadi" etiketleri: vurgulama haritasi + yazarken cikan oneriler.
  const mentionHandles = new Map<string, string>();
  for (const m of groupDetail.members) if (m.handle) mentionHandles.set(m.handle.toLowerCase(), m.userId);
  const activeMentionQuery = voiceRecording ? null : mentionQuery(input);
  const mentionCandidates: MentionCandidate[] =
    activeMentionQuery === null
      ? []
      : groupDetail.members
          .filter((m) => m.userId !== myUserId && !!m.handle)
          .filter((m) => {
            const q = activeMentionQuery.toLowerCase();
            return !q || m.handle!.toLowerCase().startsWith(q) || m.name.toLowerCase().includes(q);
          })
          .slice(0, 20);
  function pickMention(candidate: MentionCandidate) {
    if (!candidate.handle) return;
    const next = applyMention(input, candidate.handle);
    setInput(next);
    typingEmitter.notifyTyping(next);
  }

  // Grupta "goruldu": benim disimdaki uyeler ve bir mesaji gorenler.
  const otherMembers = groupDetail.members.filter((m) => m.userId !== myUserId);
  function seenByAll(message: GroupMessage) {
    return otherMembers.length > 0 && otherMembers.every((m) => (readState[m.userId] || 0) >= message.createdAt);
  }

  const menuItems: { label: string; icon: React.ReactNode; onPress: () => void }[] = [
    { label: t("dm.menuSearch"), icon: <Icon name="search" size={16} color={TEXT} />, onPress: () => setSearchVisible(true) },
    {
      label: muted ? t("dm.menuUnmute") : t("dm.menuMute"),
      icon: muted ? <Bell size={16} color={TEXT} /> : <BellOff size={16} color={TEXT} />,
      onPress: toggleMute,
    },
  ];

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <AppBackground />
      <ChatWallpaper top={st(92)} />
      <View style={styles.header}>
        {actionMenuMessage ? (
          <>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("back")} onPress={closeActionMenu} hitSlop={10} style={{ marginTop: scalePx(1) }}>
              <BackIcon color="#FFFFFF" />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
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
            <TouchableOpacity style={styles.headerProfileTouch} activeOpacity={0.75} onPress={() => onOpenInfo?.(groupDetail, { muted, setMuted: setMutedValue, openSearch: () => setSearchVisible(true), startCall: handleCallPress })}>
              <View style={{ marginLeft: scalePx(-1) }}>
                <Avatar name={groupDetail.name} avatarUrl={groupDetail.avatarUrl} size={38} />
              </View>
              <View style={styles.headerTextBlock}>
                <Text style={styles.headerName} numberOfLines={1}>
                  {groupDetail.name}
                </Text>
                {typingUserIds.length > 0 ? (
                  // Biri yaziyorsa uye sayisi yerine "Zeynep yazıyor…"
                  <Text style={[styles.headerMembers, styles.headerTypingText]} numberOfLines={1}>
                    {typingUserIds.map((id) => (memberById.get(id)?.name || typingUsers[id] || "").split(" ")[0]).filter(Boolean).join(", ")} {t("chat.typing")}
                  </Text>
                ) : groupDetail.members.length > 0 && (
                  <Text style={styles.headerMembers} numberOfLines={1}>
                    {t("dm.groupMembersOnline", {
                      count: groupDetail.members.length,
                      online: groupDetail.members.filter((m) => m.isOnline).length,
                    })}
                  </Text>
                )}
              </View>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.call")} onPress={handleCallPress} hitSlop={10}>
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
          <Icon name="search" size={15} color={MUTED} />
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t("dm.searchPlaceholder")}
            placeholderTextColor={MUTED}
            autoFocus
          />
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("closeSearch")}
            onPress={() => {
              setSearchVisible(false);
              setSearchQuery("");
            }}
            hitSlop={8}
          >
            <X size={16} color={MUTED} />
          </TouchableOpacity>
        </View>
      )}

      {pinnedMessages.length > 0 &&
        (() => {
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
                  <ReplyPreviewContent fromName={shown.fromUserId === myUserId ? t("dm.you") : shown.fromName} text={shown.text} kind={shown.kind === "system" ? undefined : shown.kind} mediaUrl={shown.mediaUrl} viewOnce={shown.viewOnce} viewOnceConsumed={shown.viewOnceConsumed} stickerId={shown.stickerId} variant="bubble" />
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
        data={visibleMessages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.listContent}
        {...older.listProps}
        onScroll={(e) => {
          older.onScroll(e);
          jump.onScroll(e);
        }}
        scrollEventThrottle={32}
        onContentSizeChange={(w, h) => {
          // Basa eski sayfa eklendiyse konum sabitlenir, en alta inilmez.
          if (older.handleContentSizeChange(w, h)) return;
          // Kullanici yukarida eski mesajlari okurken (alttan uzaktayken)
          // icerik boyutu degisti diye en alta ATILMAZ.
          if (!older.isNearBottom()) return;
          // scrollToEnd() uzun listede TAHMINI yukseklikle hesap yapip son
          // birkac mesajin ustunde kaliyordu - DMScreen.tsx'teki ayni cozum:
          // cok buyuk bir konum verilir, liste gercek sona kendisi kirpar.
          listRef.current?.scrollToOffset({ offset: 999999, animated: false });
        }}
        onScrollToIndexFailed={(info) => {
          listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
          const id = pendingScrollMessageId.current;
          if (id) setTimeout(() => scrollToMessage(id), 100);
        }}
        ListEmptyComponent={loading ? <LoadingView /> : undefined}
        ListHeaderComponent={
          // DMScreen.tsx ile AYNI: not sohbetin en basinda, daha eski sayfa
          // varken yerine yukleme isareti.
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
        ListFooterComponent={
          typingUserIds.length > 0 ? (
            <ChatTypingBubble
              shiftLeft={-9}
              avatarName={memberById.get(typingUserIds[0])?.name || typingUsers[typingUserIds[0]] || "?"}
              avatarUrl={memberById.get(typingUserIds[0])?.avatarUrl}
            />
          ) : undefined
        }
        renderItem={({ item, index }) => {
          const isMine = item.fromUserId === myUserId;
          // Tarih basligi + bilgilendirme mesaji (bkz. DMScreen.tsx'teki ayni
          // aciklama). Yeni gunun ilk mesaji ve bir bilgilendirme kutusundan
          // SONRAKI mesaj "ayni gonderen" diye oncekiyle birlestirilmez.
          const prevRaw = visibleMessages[index - 1];
          const newDay = !prevRaw || dayKey(prevRaw.createdAt) !== dayKey(item.createdAt);
          const dayPill = newDay ? <ChatInfoPill label={formatDayLabel(item.createdAt, i18n.language, t)} /> : null;
          if (item.kind === "system") {
            let label = systemMessageText(item, t, myUserId);
            if (isMergeableAdd(item, myUserId)) {
              // Serinin devamiysa (onceki satir ayni kisinin eklemesi) bu
              // satir cizilmez; serinin ILK satiri hepsini tek cumlede yazar.
              if (isMergeableAdd(prevRaw, myUserId) && sameAddRun(prevRaw, item)) return null;
              const names = [item.systemTargetName as string];
              for (let i = index + 1; i < visibleMessages.length; i++) {
                const next = visibleMessages[i];
                if (!isMergeableAdd(next, myUserId) || !sameAddRun(item, next)) break;
                names.push(next.systemTargetName as string);
              }
              if (names.length > 1) label = mergedAddText(item, names, t, myUserId);
            }
            return (
              <>
                {dayPill}
                <ChatInfoPill label={label} />
              </>
            );
          }
          const prev = newDay || prevRaw?.kind === "system" ? undefined : prevRaw;
          const groupedWithPrev = !!prev && prev.fromUserId === item.fromUserId;
          const row = (() => {
          const rawReactions = reactionsByMessage[item.id] || {};
          const byEmoji = new Map<string, { count: number; mine: boolean; reactors: { fromName: string; fromAvatarUrl?: string | null }[] }>();
          for (const [userId, emoji] of Object.entries(rawReactions)) {
            const entry = byEmoji.get(emoji) || { count: 0, mine: false, reactors: [] };
            entry.count += 1;
            const member = memberById.get(userId);
            entry.reactors.push({ fromName: member?.name || "?", fromAvatarUrl: member?.avatarUrl ?? null });
            if (userId === myUserId) entry.mine = true;
            byEmoji.set(emoji, entry);
          }
          const reactions = Array.from(byEmoji.entries()).map(([emoji, v]) => ({ emoji, count: v.count, mine: v.mine, reactors: v.reactors }));
          return (
            <GroupBubbleRow
              item={item}
              isMine={isMine}
              groupedWithPrev={groupedWithPrev}
              sender={memberById.get(item.fromUserId)}
              reactions={reactions}
              seenByAll={isMine && seenByAll(item)}
              mentionHandles={mentionHandles}
              myUserId={myUserId}
              onReactWithEmoji={(emoji) => reactWithEmoji(item, emoji)}
              onTap={() => handleMessageTap(item)}
              onLongPress={() => openActionMenu(item)}
              onReply={(text?: string) => startReply(item, text)}
              onConsumeMediaOnce={handleConsumeMediaOnce}
              onVotePoll={votePoll}
              onReportUser={openReportSheet}
              onShowInChat={scrollToMessage}
            />
          );
          })();
          // Basili tutulan mesajin HEMEN USTUNDE hizli tepki kutusu.
          const reactionBar =
            actionMenuMessage?.id === item.id && extraSelected.length === 0 ? (
              <QuickReactionBar
                mine={isMine}
                current={myUserId ? reactionsByMessage[item.id]?.[myUserId] : null}
                onPick={(emoji) => {
                  reactWithEmoji(item, emoji);
                  closeActionMenu();
                }}
              />
            ) : null;
          const unreadPill = unreadDivider?.id === item.id ? <ChatInfoPill label={t("viewer.unreadDivider", { n: unreadDivider.count })} /> : null;
          const selJoinPrev =
            !dayPill && !unreadPill && !!prevRaw && !!actionMenuMessage && (actionMenuMessage.id === prevRaw.id || extraSelected.some((m) => m.id === prevRaw.id));
          const shownRow = !!actionMenuMessage && extraSelected.length > 0 && (actionMenuMessage.id === item.id || extraSelected.some((m) => m.id === item.id)) ? (
            <View>
              <View pointerEvents="none" style={[styles.rowSelected, { top: groupedWithPrev || selJoinPrev ? -2 : 6 }]} />
              {row}
            </View>
          ) : row;
          if (!dayPill && !reactionBar && !unreadPill) return shownRow;
          return (
            <>
              {dayPill}
              {unreadPill}
              {reactionBar}
              {shownRow}
            </>
          );
        }}
      />
        <ChatJumpButton visible={jump.visible} newCount={jump.newCount} onPress={jump.jump} />
        <MentionSuggestions candidates={mentionCandidates} onPick={pickMention} />
      </View>

      <View
        ref={registerBottomBar("GroupChat")}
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
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("viewOnce")}
                onPress={() => setVoiceOnceView((v) => !v)}
                hitSlop={8}
                style={{ width: scalePx(46), height: scalePx(46), alignItems: "center", justifyContent: "center" }}
              >
                {voiceOnceView ? <VoiceOnceFilledIcon size={52} color="#FFFFFF" /> : <VoiceOnceRingIcon size={52} color={MUTED} />}
              </TouchableOpacity>
            </View>
            <View style={styles.recordLockedBottomRow}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("deleteRecording")} onPress={cancelVoiceRecording} hitSlop={8} style={styles.recordDeleteGlass}>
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
            <View style={[styles.inputPill, voiceRecording ? styles.inputPillNormal : replyingTo || editingMessage ? styles.inputPillWithReply : styles.inputPillNormal, voiceRecording && styles.recordingPill]}>
              {voiceRecording ? (
                <>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("deleteRecording")} onPress={cancelVoiceRecording} hitSlop={8}>
                    <Trash2 size={20} color={MUTED} />
                  </TouchableOpacity>
                  <View style={styles.recordingDot} />
                  <Text style={styles.recordingTime}>{formatRecordingTime(voiceSeg.totalMs(recorderState.durationMillis))}</Text>
                  <View style={{ flex: 1 }} />
                  <Animated.Text
                    style={[styles.recordCancelHintText, { opacity: recordCancelHintOpacity, transform: [{ translateX: Animated.add(recordDragX, -15) }] }]}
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
                        <ReplyPreviewContent fromName={replyingTo.fromName} text={replyingTo.text} kind={replyingTo.kind} mediaUrl={replyingTo.mediaUrl} viewOnce={replyingTo.viewOnce} stickerId={replyingTo.stickerId} variant="composer" />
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

      {quickCaptureActive && cameraPermission?.granted && (
        <View style={styles.quickCameraOverlay}>
          <CameraView ref={cameraRef} style={styles.quickCameraView} facing={quickCameraFacing} flash={quickCameraFlash} onCameraReady={handleQuickCameraReady} />
          <View style={styles.quickCameraTopBar}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("close")} style={styles.quickCameraTopBtn} onPress={() => setQuickCaptureActive(false)} hitSlop={10}>
              <Icon name="close" size={28} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("flash")} style={styles.quickCameraTopBtn} onPress={toggleQuickCameraFlash} hitSlop={10}>
              <Ionicons name={quickCameraFlash === "on" ? "flash-outline" : "flash-off-outline"} size={26} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {isRecordingVideo && (
            <View style={styles.quickCameraRecTimerWrap} pointerEvents="none">
              <View style={styles.quickCameraRecTimerPill}>
                <View style={styles.quickCameraRecDot} />
                <Text style={styles.quickCameraRecTimerText}>{formatRecordingTime(recordingElapsedSec * 1000)}</Text>
              </View>
            </View>
          )}

          <View style={styles.quickCameraFilmstripWrap} pointerEvents="box-none">
            <CameraFilmstrip visible={quickCaptureActive} onOpenGallery={handleQuickGalleryPress} onPickAsset={handleFilmstripPickAsset} />
          </View>

          <View style={styles.quickCameraBottomBar}>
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
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("flipCamera")} style={styles.quickCameraTopBtn} onPress={toggleQuickCameraFacing} disabled={isRecordingVideo} hitSlop={10}>
              <MaterialCommunityIcons name="camera-flip-outline" size={26} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.quickCameraModeRow}>
            <TouchableOpacity onPress={() => !isRecordingVideo && setQuickCameraMode("video")} hitSlop={10}>
              <Text style={[styles.quickCameraModeText, quickCameraMode === "video" && styles.quickCameraModeTextActive]}>{t("dm.cameraModeVideo")}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => !isRecordingVideo && setQuickCameraMode("photo")} hitSlop={10}>
              <Text style={[styles.quickCameraModeText, quickCameraMode === "photo" && styles.quickCameraModeTextActive]}>{t("dm.cameraModePhoto")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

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
        uri={videoQueue[0]?.uri ?? null}
        uploading={uploadingVideo}
        uploadProgress={videoUploadProgress}
        onCancel={() => setVideoQueue((prev) => prev.slice(1))}
        onSend={(caption, meta) => sendPickedVideo(videoQueue[0].uri, videoQueue[0].mimeType, caption, meta)}
      />

      <GalleryPickerModal
        visible={galleryPickerVisible}
        onClose={() => setGalleryPickerVisible(false)}
        onConfirm={handleGalleryPickerConfirm}
      />

      <LocationPickerModal visible={locationPickerVisible} onClose={() => setLocationPickerVisible(false)} onConfirm={handleLocationPickerConfirm} />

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

      <PollComposerModal visible={pollComposerVisible} sending={sendingPoll} onCancel={() => setPollComposerVisible(false)} onSend={sendPoll} />

      <GroupSeenSheet
        visible={!!seenSheetMessage}
        onClose={() => setSeenSheetMessage(null)}
        seen={otherMembers
          .filter((m) => seenSheetMessage && (readState[m.userId] || 0) >= seenSheetMessage.createdAt)
          .map((m) => ({ userId: m.userId, name: m.name, avatarUrl: m.avatarUrl }))}
        notSeen={otherMembers
          .filter((m) => !seenSheetMessage || (readState[m.userId] || 0) < seenSheetMessage.createdAt)
          .map((m) => ({ userId: m.userId, name: m.name, avatarUrl: m.avatarUrl }))}
      />

      <Modal visible={reportVisible} transparent animationType="slide" onRequestClose={() => setReportVisible(false)} statusBarTranslucent>
        <TouchableOpacity style={styles.sheetOverlay} activeOpacity={1} onPress={() => setReportVisible(false)}>
          <DragToCloseSheet onClose={() => setReportVisible(false)}>
          <TouchableOpacity activeOpacity={1} style={styles.sheetCard}>
            <View style={styles.sheetHandleTop} />
            <Text style={styles.sheetTitle}>{t("dm.reportTitle", { name: reportTarget?.name })}</Text>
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
                <Text style={styles.menuRowText}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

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

      <Modal visible={contactPickerVisible} animationType="slide" onRequestClose={() => setContactPickerVisible(false)} statusBarTranslucent>
        <FriendsScreen
          onBack={() => setContactPickerVisible(false)}
          onOpenDM={() => {}}
          onOpenParticipant={() => {}}
          inviteMode
          hideInviteExtras
          excludeUserIds={myGroupMemberIds}
          headerTitle={t("dm.contactPickerTitle")}
          confirmButtonLabel={(count) => t("dm.contactShareSendCount", { count })}
          onSendInvites={sendContacts}
        />
      </Modal>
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
  screen: { flex: 1, backgroundColor: "transparent" },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingTop: st(44), paddingBottom: 10, height: st(92) },
  headerDivider: { height: 1, width: "100%" },
  // DMScreen.tsx'teki AYNI isimli stillerle BIREBIR ayni (bkz. orada "üç
  // nokta" menusu/arama cubugu).
  menuOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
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
    color: TEXT,
    fontSize: 13,
    padding: 0,
    marginTop: 2,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  headerProfileTouch: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  headerTextBlock: { flex: 1, marginLeft: -2 },
  headerName: { color: TEXT, fontSize: 16, fontWeight: "700" },
  // DMScreen.tsx'teki "@handle" (headerHandle) ile AYNI stil - grup isminin
  // altinda "N uye, M cevrimici" bicimli tek satir.
  headerMembers: { color: MUTED, fontSize: 12, marginTop: 1 },
  headerTypingText: { color: "#7DD3FC", textTransform: "none" },
  headerSelectionCountText: { color: TEXT, fontSize: 17, fontWeight: "700" },
  listContent: { padding: 16, paddingBottom: 1, gap: 4 },
  olderLoadingRow: { height: 34, alignItems: "center", justifyContent: "center" },
  encryptionNoticeWrap: { alignItems: "center", paddingHorizontal: 20, marginTop: -6, paddingTop: 1, paddingBottom: 7 },
  encryptionNotice: { alignItems: "center", backgroundColor: "#15202B", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, maxWidth: 320 },
  encryptionNoticeRow: { alignItems: "center" },
  encryptionNoticeIconWrap: { marginBottom: 6 },
  encryptionNoticeText: { color: "#FFFFFF", fontSize: 12, lineHeight: 17, textAlign: "center" },
  messageRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, maxWidth: "100%" },
  messageRowNewGroup: { marginTop: 8 },
  messageRowMine: { justifyContent: "flex-end" },
  // Kullanici: "karsidaki kisilerin pp'leri ve mesaj balonlari fazla
  // sagda" - liste ic boslugu (16) kendi mesajlarimizin sag kenari icin
  // dogru, ama solda profil resmi + balon icin fazla; karsi tarafin
  // satirlari 9px sola cekildi (profil resmi kenardan ~7px).
  messageRowTheirs: { justifyContent: "flex-start", marginLeft: -9 },
  senderAvatarWrap: { width: 28 },
  senderAvatarSpacer: { width: 28, height: 28 },
  bubbleCol: { maxWidth: "75%" },
  // Fotograf/video/GIF balonu sabit genisliktedir (286). Sutunun %75 siniri
  // cogu telefonda bundan DAR kaldigi icin balon sutundan tasip kayiyordu
  // (kendi mesajlarinda ekranin sag kenarindan disari). Bu balonlarda sinir
  // kaldirilir; balon satirin tamamini kullanabilir.
  bubbleColPhoto: { maxWidth: "100%" },
  // Kullanici istegi: gonderen adi mesaj TURUNE BAKMAKSIZIN (foto/video/ses/
  // normal metin, hepsinde balonun KENDI dolgusu (padding) FARKLI) HER ZAMAN
  // balonun sol/ust kenarindan AYNI 7/5px'te olsun - balonun degisen
  // dolgusuna gore SURUKLENMESIN diye "position: absolute" ile balonun
  // (bubble, zaten "position: relative") TAM dis kenarina sabitlendi (bkz.
  // asagidaki bubbleContentBelowSenderName - geri kalan icerik buna gore
  // asagi itiliyor, isim HICBIR icerigin USTUNE binmesin diye).
  senderName: { position: "absolute", top: 5, left: 7, fontSize: 13, fontWeight: "700", zIndex: 2 },
  bubbleContentBelowSenderName: { paddingTop: 22 },
  bubbleWrap: { position: "relative" },
  bubbleWrapWithReaction: { marginBottom: 13 },
  uploadBadge: { position: "absolute", left: "50%", top: "50%", marginLeft: -27, marginTop: -27, width: 54, height: 54, borderRadius: 27, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" },
  bubble: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 8, position: "relative" },
  bubbleMineFirst: { borderTopRightRadius: 0 },
  bubbleTheirsFirst: { borderTopLeftRadius: 0 },
  bubbleTailSvg: { position: "absolute", top: 0 },
  bubbleTailSvgMine: { right: -6 },
  bubbleTailSvgTheirs: { left: -6 },
  bubbleVoicePad: { paddingTop: 13, paddingBottom: 10 },
  bubbleLocationPad: { paddingLeft: 3, paddingRight: 3, paddingTop: 3 },
  bubbleFilePad: { paddingLeft: 3, paddingRight: 3, paddingTop: 3, paddingBottom: 3 },
  bubblePollPad: { paddingLeft: 3, paddingRight: 3, paddingTop: 3, paddingBottom: 3 },
  bubbleContactPad: { paddingLeft: 3, paddingRight: 3, paddingTop: 3, paddingBottom: 3 },
  bubbleMusicPad: { paddingLeft: 3, paddingRight: 3, paddingTop: 3, paddingBottom: 3 },
  bubblePhotoPad: { paddingLeft: 3, paddingRight: 3, paddingTop: 3, paddingBottom: 3, width: 286 },
  bubbleStickerNoBg: { backgroundColor: "transparent", padding: 0 },
  bubbleMine: { backgroundColor: BUBBLE_MINE_COLOR },
  bubbleTheirs: { backgroundColor: "#1E293B" },
  bubbleText: { color: TEXT, fontSize: 16, lineHeight: 21 },
  // DMScreen.tsx ile AYNI: tek emojilik mesaj buyuk, baglantilar tiklanabilir.
  // Yalnizca emojilerden olusan mesaj (2+ emoji): emojiler KENDI yazi
  // kutusunda, saat boslugu ayri bir kutuda durur. Satir yuksekligi genis
  // tutulur ki telefonda emojinin ustu kesilmesin.
  emojiRunRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end" },
  emojiRunText: { color: "#FFFFFF", fontSize: 20, lineHeight: 28, flexShrink: 1, paddingRight: 2 },
  bubbleTextEmojiOnly: { color: TEXT, fontSize: 40, lineHeight: 48 },
  bubbleLink: { color: "#7DD3FC", textDecorationLine: "underline" },
  bubbleLinkMine: { color: "#FFFFFF" },
  mediaCaption: { color: TEXT, fontSize: 15, lineHeight: 20, marginTop: 5, marginBottom: 4, marginHorizontal: 8, maxWidth: 264 },
  deletedRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  // Ikon yazinin gorunen ortasina gore asagida kaliyordu - biraz yukari.
  deletedIcon: { marginTop: -3 },
  deletedText: { fontSize: 14, lineHeight: 21, fontStyle: "italic" },
  // Tek-gorunumluk foto/video HENUZ acilmadiysa gosterilen satir - kullanici
  // istegi: "fotoğrafsa fotoğraf videoysa video... yazdığımız bir mesaj
  // balonu" + yaninda "1" rozeti (VoiceOnceRingIcon, kayit cubugundaki ile
  // AYNI gorsel).
  viewOnceUnopenedRow: { flexDirection: "row", alignItems: "center", gap: 8, marginLeft: -10 },
  // Kullanici istegi: kendi mesajimdaki rozet+metin+saat fotograf VE video
  // icin AYNI sekilde kaydirilsin. marginLeft DEGIL transform kullanildi:
  // negatif margin balonun auto-width
  // hesaplamasini da kuculttup balonu saga kaydiriyordu (kullanici
  // sikayeti) - transform sadece GORSEL olarak kaydirir, layout/genislik
  // etkilenmez.
  viewOnceUnopenedRowMineShift: { transform: [{ translateX: 0 }] },
  // Rozet (40px) metnin satir yuksekliginden (21px) buyuk oldugu icin, balon
  // yuksekligi bozulmasin diye rozeti sabit 21px'lik bir kutu icinde
  // ortalayip tasiriyoruz (overflow visible) - boylece balonun toplam
  // yuksekligi duz metin balonuyla AYNI kaliyor.
  // Ikon satirin ortasinda dursa da harflerin govdesi (kuyruklar haric)
  // satir ortasinin biraz USTUNDE kalir; ikon o kadar yukari alinir ki
  // yaziyla ayni hizada gorunsun.
  viewOnceUnopenedIconWrap: { height: 21, justifyContent: "center", alignItems: "center", overflow: "visible", transform: [{ translateY: -1.5 }] },
  viewOnceUnopenedText: { fontSize: 16, lineHeight: 21, marginLeft: -10 },
  viewOnceUnopenedTime: { marginTop: 22 },
  forwardedRow: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 3 },
  forwardedText: { fontSize: 11, fontWeight: "500" },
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
  reactionBadgeRow: { position: "absolute", flexDirection: "row", gap: 2 },
  // DMScreen.tsx ile AYNI: rozet balonun alt kenarina "asili" durur.
  reactionBadgeRowMine: { left: 8, bottom: -12 },
  reactionBadgeRowTheirs: { left: 8, bottom: -12 },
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
  // color: sayi ("❤️ 2") siyah zeminde gorunsun - renksizken siyah yaziyla kayboluyordu.
  reactionBadgeEmoji: { fontSize: 12, color: "#FFFFFF" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3, alignSelf: "flex-end" },
  // Duz yazida saat, balonun sag-alt kosesine sabitlenir. Buradaki ust
  // kap balonun KENDISI degil, ic bosluksuz bir sarmalayici - o yuzden
  // degerler DMScreen'dekinden farkli ama gorunen sonuc ayni.
  metaRowInline: { position: "absolute", right: 0, bottom: -2, marginTop: 0 },
  // Tam "transparent" yeni React Native surumunde ic ice Text'te yok sayilip
  // yazi gorunur kaliyordu (saat cift gorunuyordu) - neredeyse seffaf renk.
  metaInlineSpacer: { fontSize: 11, color: "#FFFFFF01" },
  metaInlineSpacerUpright: { fontSize: 11, color: "#FFFFFF01", fontStyle: "normal" },
  // Fotograf/video alti yazisinda balonun ic boslugu 3 oldugu icin ayri deger.
  metaRowInlineCaption: { position: "absolute", right: 6, bottom: 4, marginTop: 0 },
  bubblePlainTextPad: { paddingLeft: 10, paddingRight: 9, paddingTop: 6, paddingBottom: 7 },
  metaRowVoice: { alignSelf: "stretch", justifyContent: "space-between", marginTop: -4 },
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
  metaRowMusicOverlay: { position: "absolute", bottom: 4, right: 10, marginTop: 0 },
  metaRowPollOverlay: { position: "absolute", bottom: 8, right: 10, marginTop: 0 },
  metaRowContactOverlay: { position: "absolute", bottom: 8, right: 10, marginTop: 0 },
  metaRowFileOverlay: { position: "absolute", bottom: 8, right: 10, marginTop: 0 },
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
  metaTime: { color: "rgba(255,255,255,0.65)", fontSize: 11 },
  metaTimeGroup: { flexDirection: "row", alignItems: "center", gap: 4 },
  mentionText: { color: "#7DD3FC", fontWeight: "700" },
  mentionTextMe: { color: "#FDE68A" },
  editingCardTitle: { color: "#7DD3FC", fontSize: 13, fontWeight: "700", marginBottom: 2 },
  editingCardText: { color: "rgba(255,255,255,0.75)", fontSize: 13 },
  listWrap: { flex: 1 },
  voiceMetaTime: { color: "rgba(255,255,255,0.65)", fontSize: 11, marginLeft: 38 },
  // Son mesajla mesaj bari arasi toplam 10 (kullanici istegi; kisi, grup, oda ayni).
  inputBar: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 10, paddingTop: 9, paddingBottom: 15 },
  inputBarWithReply: { alignItems: "flex-end" },
  // Kilitli kayit cubugu artik normal barla AYNI yerde ve bosluklarla durur.
  inputBarLockedWrap: {},
  inputPill: { flex: 1, flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: "#15202B", borderRadius: 26, paddingLeft: 5, paddingRight: 54 },
  // DMScreen.tsx ve oda ekraniyla AYNI: kutu ve yuvarlak buton 48px.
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
  inputPillWithReply: { flexDirection: "column", alignItems: "stretch", paddingLeft: 0, paddingRight: 0, paddingBottom: 0 },
  recordingPill: { flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 14 },
  recordingDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#FF4D4F" },
  recordingTime: { color: TEXT, fontSize: 15, fontWeight: "600" },
  recordingTimeLocked: { color: TEXT, fontSize: 20, fontWeight: "600" },
  recordCancelHintText: { color: MUTED, fontSize: 13, fontWeight: "500" },
  recordLockHintWrap: {
    position: "absolute",
    right: 16,
    bottom: 77,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#1E293B",
    alignItems: "center",
    justifyContent: "center",
  },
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
  recordPreviewBtn: { width: 42, height: 42, marginVertical: 2, alignItems: "center", justifyContent: "center" },
  recordPausedTime: { color: TEXT, fontSize: 16, fontWeight: "600" },
  recordLockedTopRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  recordLiveWave: { flex: 1, flexDirection: "row", alignItems: "center", gap: 1.5, height: 18 },
  recordLiveWaveBar: { flex: 1, borderRadius: 1, backgroundColor: MUTED },
  recordLockedBottomRow: { flexDirection: "row", alignItems: "center", gap: 7 },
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
  // flex:1 + minWidth:0 - satir kutudan tasip atac/kamerayi mikrofonun ustune itmesin.
  inputIconsRow: { flex: 1, minWidth: 0, minHeight: 52, flexDirection: "row", alignItems: "flex-end", gap: 7, paddingLeft: 5, paddingRight: 54 },
  input: { color: TEXT, fontSize: 14, lineHeight: CHAT_LINE_HEIGHT, paddingLeft: 3, paddingRight: 10, paddingTop: CHAT_INPUT_PAD - CHAT_CLIP_INSET, paddingBottom: CHAT_INPUT_PAD - CHAT_CLIP_INSET, textAlignVertical: "top", transform: [{ translateY: 5 / 3 }], outlineWidth: 0, outlineStyle: "none" } as any,
  inputRoundBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  replyPreviewCard: {
    flexDirection: "row",
    alignItems: "stretch",
    backgroundColor: "#4A4A50",
    borderRadius: 10,
    overflow: "hidden",
    marginHorizontal: 8,
    marginTop: 3,
    transform: [{ translateY: 6 }],
  },
  replyBarAccent: { width: 4, backgroundColor: "#FFFFFF" },
  replyBarText: { flex: 1, paddingVertical: 12, paddingHorizontal: 10 },
  replyBarClose: { paddingHorizontal: 12, justifyContent: "flex-start", paddingTop: 12 },
  pinnedBanner: {
    flexDirection: "row",
    padding: 3,
    backgroundColor: "rgba(14,165,233,0.10)",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(14,165,233,0.16)",
  },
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
  pinnedBannerCounter: { position: "absolute", top: 5, right: 8, color: "rgba(255,255,255,0.7)", fontSize: 11, fontWeight: "600" },
  pinnedBannerQuoteText: { flex: 1, minWidth: 0, paddingRight: 26 },
  attachSheet: { backgroundColor: "#15202B", height: 300, paddingTop: 18, paddingHorizontal: 20, alignItems: "center" },
  attachGrid: { width: "100%", flexDirection: "row", flexWrap: "wrap" },
  attachGridItem: { width: "33.33%", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 16 },
  attachIconWrap: { width: 64, height: 64, borderRadius: 32, backgroundColor: "rgba(14,165,233,0.12)", alignItems: "center", justifyContent: "center" },
  attachGridText: { color: TEXT, fontSize: 13, fontWeight: "600" },
  quickCameraOverlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "#000000" },
  quickCameraView: { flex: 1, marginTop: 50, marginBottom: 70 },
  quickCameraTopBar: { position: "absolute", top: 70, left: 16, right: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  quickCameraRecTimerWrap: { position: "absolute", top: 70, left: 0, right: 0, height: 36, alignItems: "center", justifyContent: "center" },
  quickCameraRecTimerPill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  quickCameraRecDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#FF3B30" },
  quickCameraRecTimerText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  quickCameraTopBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
  quickCameraFilmstripWrap: { position: "absolute", bottom: 168, left: 0, right: 0 },
  quickCameraBottomBar: { position: "absolute", bottom: 86, left: 16, right: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  quickCameraShutterOuter: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  quickCameraShutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: "#FFFFFF" },
  quickCameraShutterInnerActive: { backgroundColor: "rgba(255,255,255,0.5)" },
  quickCameraShutterOuterVideo: { borderColor: "#FF3B30" },
  quickCameraShutterInnerVideo: { backgroundColor: "#FF3B30" },
  quickCameraShutterInnerRecording: { width: 28, height: 28, borderRadius: 6 },
  quickCameraModeRow: { position: "absolute", bottom: 50, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 24 },
  quickCameraModeText: { color: "rgba(255,255,255,0.55)", fontSize: 13, fontWeight: "700" },
  quickCameraModeTextActive: { color: "#FFFFFF" },
  // Tek-gorunumluk medya goruntuyecisindeki "Bildir" sheet'i -
  // DMScreen.tsx'teki AYNI stiller.
  sheetOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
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
  sheetHandleTop: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#3A4C5E", marginBottom: 14 },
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
  reportSubmitGradientBorder: { alignSelf: "stretch", borderRadius: 10, padding: 2, marginTop: 14 },
  reportSubmitBtnDisabled: { opacity: 0.4 },
  reportSubmitBtnDark: { backgroundColor: "#000000", borderRadius: 8, paddingVertical: 14, alignItems: "center" },
  reportSubmitBtnDarkText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800", letterSpacing: 0.2 },
});

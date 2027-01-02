import PollCountdown, { usePollActive } from "../components/PollCountdown";
import AnimatedEmoji from "../components/AnimatedEmoji";
import { useThinScrollIndicator } from "../components/ThinScrollIndicator";
import GifFromVideoSheet from "../components/GifFromVideoSheet";
import { useVoiceSegments } from "../hooks/useVoiceSegments";
import { s as scalePx } from "../utils/screenScale";
import { useMessageBarBottomPad } from "../hooks/useMessageBarBottomPad";
import LiveRecordWave, { RECORD_WAVE_KEEP } from "../components/LiveRecordWave";
import UploadIndicator from "../components/UploadIndicator";
import { setUploadProgress as setMsgUploadProgress, clearUploadProgress, isUploadCancelled, subscribeUploadCancel, cancelUpload } from "../utils/uploadProgress";
import PollVideoOverlay, { POLL_GRID_GAP } from "../components/PollVideoOverlay";
import TopBarFlipSwap from "../components/TopBarFlipSwap";
import VoiceAvatarStack, { type VoicePerson } from "../components/VoiceAvatarStack";
import { useAndroidBack } from "../utils/androidBack";
import { setRoomFrameHeight, useRoomHeight } from "../utils/roomFrame";
import { a11y } from "../utils/a11y";
import { st } from "../utils/safeTop";
import { openReport } from "../components/ReportSheet";
import { onReconnected } from "../services/connection";
import { randomFileToken } from "../utils/randomFileToken";
import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { registerBottomBar } from "../utils/bottomBarAnchor";
import { Linking,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Image,
  Animated,
  Easing,
  PanResponder,
  useWindowDimensions,
  Modal,
  Keyboard,
  ScrollView,
} from "react-native";
import Spinner from "../components/Spinner";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import ChatWallpaper from "../components/ChatWallpaper";
import { useTranslation } from "react-i18next";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as Location from "expo-location";
import * as ScreenOrientation from "expo-screen-orientation";
import { uploadChatImage, uploadChatFile } from "../utils/chatImageUpload";
import { withOnceSeconds } from "../utils/viewOnce";
import { setStatusBarHidden } from "expo-status-bar";
import { NavigationBar } from "expo-navigation-bar";
import * as Clipboard from "expo-clipboard";
import { CameraView, useCameraPermissions } from "expo-camera";
import VoiceMessageBubble from "../components/VoiceMessageBubble";
import { useAudioRecorder, useAudioRecorderState, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } from "expo-audio";
import { Laugh, Smile, Camera, Send, Paperclip, MapPin, FileText as FileTextIcon, BarChart2, Music, User as UserIcon, Image as ImageIcon, Plus, ListVideo, Check, Clapperboard, LogOut, Cog, Users, Heart, Maximize, Minimize, RotateCw, Clock, CircleAlert, Trash2, ChevronUp, ChevronLeft, Play, Pause, Square } from "../scaled/lucide";
import { LockClosedIcon } from "../scaled/heroOutline";
import { SimpleLineIcons, Ionicons, MaterialCommunityIcons, FontAwesome6 } from "@expo/vector-icons";
import { ClockOffset, DriftFilter, expectedPosition, decideSync, nextSeekLead } from "../utils/playbackSync";
import i18n from "../i18n";
import { getSocket, RoomState, ChatMessage } from "../services/socket";
import type { MediaSource, DMReply, FriendUser, Participant } from "../services/socket";
import { supabase } from "../services/supabase";
import MediaPlayer, { MediaPlayerHandle } from "../components/MediaPlayer";
import MediaPickerSheet, { type PlaylistTab } from "../components/MediaPickerSheet";
import ReactionsOverlay, { ReactionsOverlayHandle } from "../components/ReactionsOverlay";
import VideoControlsOverlay from "../components/VideoControlsOverlay";
import NowPlayingBar from "../components/NowPlayingBar";
import ParticipantsModal from "../components/ParticipantsModal";
import FriendsScreen, { splitForwardTargets } from "./FriendsScreen";
import LunaLogo from "../components/LunaLogo";
import KickIcon from "../components/KickIcon";
import RoomCover from "../components/RoomCover";
import RoomSettingsSheet from "../components/RoomSettingsSheet";
import { getDefaultVolumes } from "../utils/roomDefaults";
import VideoSettingsSheet from "../components/VideoSettingsSheet";
import MessageOptionsSheet from "../components/MessageOptionsSheet";
import ProfileOptionsSheet, { ProfileOptionsTarget } from "../components/ProfileOptionsSheet";
import ChatImageBubble from "../components/ChatImageBubble";
import ReplyPreviewContent from "../components/ReplyPreviewContent";
import SendMediaSheet from "../components/SendMediaSheet";
import ReactionDetailsSheet from "../components/ReactionDetailsSheet";
import VideoMessageBubble from "../components/VideoMessageBubble";
import LocationMessageBubble from "../components/LocationMessageBubble";
import FileMessageBubble from "../components/FileMessageBubble";
import ContactMessageBubble from "../components/ContactMessageBubble";
import PollMessageBubble from "../components/PollMessageBubble";
import MusicMessageBubble from "../components/MusicMessageBubble";
import StickerMessageBubble from "../components/StickerMessageBubble";
import GifMessageBubble from "../components/GifMessageBubble";
import SendVideoSheet from "../components/SendVideoSheet";
import { isEmojiRun, splitLinks, splitMentions, mentionQuery, applyMention } from "../utils/messageText";
import MentionSuggestions, { type MentionCandidate } from "../components/MentionSuggestions";

// Odadaki katilimcilarin "@kullaniciadi" -> socketId eslesmesi. RoomScreen
// her cizimde gunceller; mesaj balonu etiketleri renklendirmek icin okur.
const roomMention: { handles: Map<string, string>; mySocketId: string | null } = { handles: new Map(), mySocketId: null };
import { richNodes, emojiNodes } from "../components/RichText";
import { toInAppLink } from "../utils/profileLink";
import PhotoViewerModal from "../components/PhotoViewerModal";
import VideoViewerModal from "../components/VideoViewerModal";
import { VoiceOnceRingIcon, VoiceOnceFilledIcon } from "../components/CustomIcons";
import LocationPickerModal, { type PickedLocation } from "../components/LocationPickerModal";
import FilePreviewModal from "../components/FilePreviewModal";
import PollComposerModal from "../components/PollComposerModal";
import RoomAnchoredSheet, { type RoomAnchor } from "../components/RoomAnchoredSheet";
import CameraFilmstrip, { type FilmstripPickedAsset } from "../components/CameraFilmstrip";
import GalleryPickerModal, { type GalleryPickedAsset } from "../components/GalleryPickerModal";
import EmojiKeyboardPanel, { PANEL_HEIGHT as EMOJI_PANEL_BASE_HEIGHT } from "../components/EmojiKeyboardPanel";
import { getCustomStickers, addCustomSticker, CustomSticker } from "../utils/customStickers";
import { getCustomGifs, addCustomGif, CustomGif, gifUploadInfo, GIF_MAX_VIDEO_SECONDS } from "../utils/customGifs";
import { getRecentFiles, addRecentFile, type PickedFileAsset, type RecentFileEntry } from "../utils/recentFiles";
import { getRecentMusic, addRecentMusic } from "../utils/recentMusic";
import { uploadWithProgress } from "../utils/uploadWithProgress";
import RoomMapSheet from "../components/RoomMapSheet";
import { getPrivacyOptions, getPlaybackInfo, RoomSetupCardsFading } from "../components/RoomQuickCards";
import Avatar, { colorForName } from "../components/Avatar";
import Svg, { Path } from "../scaled/svg";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { formatMessageTime } from "../utils/time";
import CrownBadge from "../components/CrownBadge";
import ModeratorBadge from "../components/ModeratorBadge";
import AdultBadge from "../components/AdultBadge";
import { coverUrlForSource, platformForUrl, bareDomain, isVideoPageUrl, cleanPageTitle, primeDetailId, usesPreciseSync, isDriveFileUrl } from "../utils/media";
import Icon, { IconName } from "../components/Icon";
import { SkipForwardIcon } from "../components/SkipIcons";
import { showAlert } from "../components/CustomAlert";
import { fetchYouTubeMeta, fetchYouTubeDuration } from "../utils/youtube";
import { useMyRelated } from "../utils/myRelated";
import { shareNearbyLocation } from "../utils/nearbyLocation";
import { isHideLocationEnabled } from "../utils/locationSettings";
import { isMuteOnOtherAudioEnabled, setMuteOnOtherAudioEnabled } from "../utils/audioSettings";
import { isDataSaverEnabled, DATA_SAVER_QUALITY } from "../utils/dataSaver";
import { uriToArrayBuffer } from "../utils/uriToArrayBuffer";
import { addToBlankPlaylist, removeFromBlankPlaylist } from "../utils/blankPlaylist";
import { markMediaWatched } from "../utils/watchedMedia";
import type { PrivacyLevel, PlaybackMode } from "../services/socket";
import { useVoiceChat } from "../hooks/useVoiceChat";
import { isReduceMotion } from "../utils/appearance";
import { theme } from "../theme";

interface Props {
  initialRoom: RoomState;
  onLeave: () => void;
  /** Ekran onde mi (ustune baska ekran acilmamis mi) - Android geri tusu
   * sadece o zaman cikis kutusunu acar. Verilmezse onde sayilir. */
  isFocused?: boolean;
  // Katilimci secenek panelindeki (bkz. ProfileOptionsSheet.tsx) "Profil"
  // satirina basilinca - DiscoverScreen/FriendsScreen/DMScreen'deki AYNI
  // "onOpenParticipant" deseni (bkz. RootNavigator.tsx).
  onOpenParticipant: (peer: { userId: string; name: string; handle?: string }) => void;
}

const DRIFT_TOLERANCE_SECONDS = 1.5;
const GUEST_RESYNC_INTERVAL_MS = 3000;
const HOST_HEARTBEAT_INTERVAL_MS = 5000;
// Liderin gercek konumu odanin bildiginden bu kadar saparsa hemen bildirir.
const HOST_REPORT_DRIFT_SECONDS = 0.03;
const REPLY_SWIPE_TRIGGER = 48;

// Tek seferlik fotograf/video: oda mesajlari sunucuda saklanmadigi icin
// "acildi" bilgisi cihazda tutulur. Liste satirlari ekran disina cikinca
// yeniden olusturuldugu icin bilgi satirda degil burada durur.
const openedViewOnceIds = new Set<string>();

// Yuklenemeyen fotografa dokununca yeniden denemek icin: oda ekrani kendi
// islevini buraya baglar (balon satiri ayri bir bilesen).
let retryLocalUpload: (localId: string) => void = () => {};

/** Sohbette tek seferlik fotograf/video satiri: icerik GOSTERILMEZ, yalnizca
 * rozet + tur yazisi. Dokununca tam ekran acilir ve bir daha acilamaz
 * (gruptaki tek seferlik satirla ayni davranis). */
function RoomViewOnceRow({ item, isOwn, timeSpacer, onReply }: { item: ChatMessage; isOwn: boolean; timeSpacer: string; onReply: () => void }) {
  const { t } = useTranslation();
  const key = item.id || item.mediaUrl || "";
  const [opened, setOpened] = useState(openedViewOnceIds.has(key));
  const [viewer, setViewer] = useState<string | null>(null);
  const isVideo = item.kind === "video";
  const caption = isVideo && item.text && item.text !== "🎥 Video" ? item.text : undefined;
  const failed = item.uploadState === "failed";
  const color = failed ? "#F87171" : opened || item.uploadState === "uploading" ? "#9A9A9A" : "#FFFFFF";
  function open() {
    // Henuz gonderilemediyse dokunmak yeniden dener.
    if (failed && item.localId) return retryLocalUpload(item.localId);
    if (item.uploadState) return;
    if (opened || !item.mediaUrl) return;
    openedViewOnceIds.add(key);
    setOpened(true);
    setViewer(item.mediaUrl);
  }
  return (
    <>
      <TouchableOpacity activeOpacity={0.7} onPress={open} disabled={opened} style={viewOnceStyles.row}>
        <View style={viewOnceStyles.iconWrap}>
          {item.uploadState === "uploading" ? <View style={{ width: scalePx(40), height: scalePx(40), alignItems: "center", justifyContent: "center" }}><UploadIndicator id={item.localId} size={22} color="#FFFFFF" /></View> : <VoiceOnceRingIcon size={40} color={color} />}
        </View>
        <Text style={[viewOnceStyles.text, { color }]}>
          {isVideo ? t("dm.kindVideo") : t("dm.kindPhoto")}
          <Text style={viewOnceStyles.spacer}>{timeSpacer}</Text>
        </Text>
      </TouchableOpacity>
      {!isVideo && (
        <PhotoViewerModal uri={viewer} onClose={() => setViewer(null)} senderName={item.from} sentAt={item.ts} onReply={onReply} hideForward hideDownload caption={caption} />
      )}
      {isVideo && (
        <VideoViewerModal uri={viewer} onClose={() => setViewer(null)} senderName={item.from} sentAt={item.ts} onReply={onReply} hideForward hideDownload caption={caption} />
      )}
    </>
  );
}
const uploadBadgeStyles = StyleSheet.create({
  badge: { position: "absolute", left: "50%", top: "50%", marginLeft: -27, marginTop: -27, width: 54, height: 54, borderRadius: 27, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" },
});
const viewOnceStyles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8, marginLeft: -10 },
  // Rozet (40) satir yuksekliginden buyuk: balon buyumesin diye 21'lik kutuda tasar.
  // Ikon satirin ortasinda dursa da harflerin govdesi (kuyruklar haric)
  // satir ortasinin biraz USTUNDE kalir; ikon o kadar yukari alinir ki
  // yaziyla ayni hizada gorunsun.
  iconWrap: { height: 21, justifyContent: "center", alignItems: "center", overflow: "visible", transform: [{ translateY: -1.5 }] },
  text: { fontSize: 16, lineHeight: 21, marginLeft: -10 },
  // "transparent" telefonda ic ice yazida ust yazinin rengini aliyor ve saat
  // IKI KEZ gorunuyordu; diger balonlardaki gorunmez renk kullanilir.
  spacer: { fontSize: 11, color: "#FFFFFF01" },
});
const REPLY_SWIPE_MAX = 64;
// Bu genislikten (px) itibaren PC/masaustu duzenine geciliyor: video solda
// buyuk, sohbet saginda sabit genislikte DAIMA ACIK bir panel olarak duruyor
// (telefon genisliginde tek sutun, eskisi gibi).
const DESKTOP_BREAKPOINT = 860;

interface ChatBubbleRowProps {
  item: ChatMessage;
  isOwn: boolean;
  groupedWithPrev: boolean;
  onReply: () => void;
  onDoubleTap: () => void;
  // Mesaja BASILI TUTUNCA (Rave'deki gibi) ekranin altina acilan panel
  // (bkz. MessageOptionsSheet.tsx).
  onLongPressMessage: () => void;
  // Kullanici: karsidakinin mesajindaki profil fotografina BASILI TUTUNCA,
  // uyeler listesindeki uc noktaya basilmis gibi AYNI profil karti acilir.
  onLongPressAvatar?: () => void;
  // Discover'daki mavi "arkadas halkasi" ile AYNI - bu mesaji gonderen
  // gercek arkadasimizsa true (bkz. Avatar.tsx isFriend, RoomScreen.tsx
  // friendIds).
  isFriend: boolean;
  // Katilimcilar panelindeki taç/kalkan rozetleriyle AYNI (bkz.
  // ParticipantsModal.tsx) - sohbette de gonderici lider/moderatorse
  // avatarinin uzerinde gosterilir.
  senderIsHost: boolean;
  senderIsModerator: boolean;
  // Bir tepki kartina BASINCA (uzun basma degil, tek dokunus) o emojiyle
  // tepki verir / zaten o emojiyle tepki vermissek geri ceker (bkz.
  // RoomScreen.tsx reactToMessageWithEmoji, server/src/index.ts message:react
  // - sunucu zaten ayni emojiyle ikinci tepkiyi toggle/geri aliyor).
  onReactWithEmoji: (emoji: string) => void;
  // Anket mesajinda bir secenege basinca (bkz. RoomScreen.tsx votePoll).
  onVotePoll: (messageId: string, optionIndex: number) => void;
}

// GroupChatScreen.tsx'teki AYNI yardimci - hizli kamera cekiminde video
// kayit suresini mm:ss olarak gosteriyor.
function formatRecordingTime(ms: number): string {
  const totalSec = Math.floor(Math.max(0, ms) / 1000);
  const mm = Math.floor(totalSec / 60);
  const ss = totalSec % 60;
  return `${mm}:${ss.toString().padStart(2, "0")}`;
}

// Kullanici: "Mesaj gönderdiğimiz altbar grup mesajındakinin birebir
// aynısı olsun" - GroupChatScreen.tsx'teki AYNI "kind" bazli medya
// gosterimi (sesli mesaj HARIC). Hem kendi hem baskasinin balonunda
// tekrar kullanilsin diye ortak bir fonksiyona cikarildi.
function renderMediaContent(item: ChatMessage, onReply: () => void, onVotePoll: (messageId: string, optionIndex: number) => void, onVoiceTimeLabel?: (label: string) => void) {
  if (item.kind === "location" && item.latitude != null && item.longitude != null) {
    return <LocationMessageBubble latitude={item.latitude} longitude={item.longitude} />;
  }
  if (item.kind === "file" && item.mediaUrl) {
    return <FileMessageBubble uploadId={item.uploadState === "uploading" ? item.localId : undefined} uri={item.mediaUrl} fileName={item.fileName || item.text} fileSize={item.fileSize} mimeType={item.mimeType} />;
  }
  if (item.kind === "contact" && item.sharedUserName) {
    return <ContactMessageBubble name={item.sharedUserName} handle={item.sharedUserHandle} avatarUrl={item.sharedUserAvatarUrl} />;
  }
  if (item.kind === "poll" && item.pollQuestion && item.pollOptions) {
    return (
      <PollMessageBubble
        question={item.pollQuestion}
        options={item.pollOptions}
        optionImages={item.pollOptionImages}
        votes={item.pollVotes ?? new Array(item.pollOptions.length).fill(0)}
        myVote={item.myPollVote ?? null}
        onVote={(optionIndex) => onVotePoll(item.id!, optionIndex)}
      />
    );
  }
  if (item.kind === "voice" && item.mediaUrl) {
    return <VoiceMessageBubble uploadId={item.uploadState === "uploading" ? item.localId : undefined} uri={item.mediaUrl} durationMs={item.durationMs} onTimeLabel={onVoiceTimeLabel} />;
  }
  if (item.kind === "music" && item.mediaUrl) {
    return <MusicMessageBubble uploadId={item.uploadState === "uploading" ? item.localId : undefined} uri={item.mediaUrl} title={item.fileName || item.text} />;
  }
  if (item.kind === "sticker" && item.stickerId?.startsWith("gif-")) {
    return <GifMessageBubble stickerId={item.stickerId ?? null} mediaUrl={item.mediaUrl ?? null} size={280} />;
  }
  if (item.kind === "sticker") {
    return <StickerMessageBubble stickerId={item.stickerId ?? null} mediaUrl={item.mediaUrl ?? null} />;
  }
  if (item.kind === "video" && item.mediaUrl) {
    return <VideoMessageBubble caption={item.text && item.text !== "🎥 Video" && item.text !== "🎬 Video" ? item.text : undefined} uploadId={item.uploadState === "uploading" ? item.localId : undefined} uri={item.mediaUrl} size={280} borderRadius={5} senderName={item.from} sentAt={item.ts} onReply={onReply} />;
  }
  if (item.mediaUrl) {
    return <ChatImageBubble uri={item.mediaUrl} isAdult={item.isAdult} size={280} borderRadius={5} senderName={item.from} sentAt={item.ts} onReply={onReply} />;
  }
  return null;
}

type Reaction = { emoji: string; fromSocketId: string; fromName: string; fromAvatarUrl?: string | null };

// Ayni mesajdaki tepkileri emojiye gore gruplar - iki+ kisi AYNI emojiyi
// verdiyse tek grupta tek emoji gosterilsin diye (bkz. ReactionBox).
// Ilk gorulme sirasi korunur (farkli emojiler farkli grup acar).
function groupReactionsByEmoji(reactions: Reaction[]): { emoji: string; reactors: Reaction[] }[] {
  const order: string[] = [];
  const byEmoji = new Map<string, Reaction[]>();
  for (const r of reactions) {
    if (!byEmoji.has(r.emoji)) {
      byEmoji.set(r.emoji, []);
      order.push(r.emoji);
    }
    byEmoji.get(r.emoji)!.push(r);
  }
  return order.map((emoji) => ({ emoji, reactors: byEmoji.get(emoji)! }));
}

/** Gosterilecek en fazla 3 emojiyi secer - kullanici: "bir kutunun içinde
 * en fazla 3 tane farklı emoji olsa en çok yada ilk atılan emojiler
 * şeklinde" - en COK tepki alan emoji once sıralanir, esitlikte ilk
 * gorulme sirasi (groupReactionsByEmoji'nin kendi sirasi) kazanir. */
function topReactionGroups(groups: { emoji: string; reactors: Reaction[] }[], max = 3) {
  return groups
    .map((g, i) => ({ g, i }))
    .sort((a, b) => b.g.reactors.length - a.g.reactors.length || a.i - b.i)
    .slice(0, max)
    .map(({ g }) => g);
}

/** Bir mesajin aldigi tepkileri TEK bir kutuda gosterir - kullanici:
 * "pp'ler olmasa yalnızca tepkiler olsa" - artik avatar/donme animasyonu
 * YOK, sadece emoji karakterleri. Her emoji kutunun icinde KENDI basina
 * dokunulabilir - basinca o emojiyle kendi tepkini ekler/geri ceker (bkz.
 * onReactWithEmoji). */
function ReactionBox({
  groups,
  onPressEmoji,
  onLongPress,
}: {
  groups: { emoji: string; reactors: Reaction[] }[];
  onPressEmoji: (emoji: string) => void;
  onLongPress: () => void;
}) {
  return (
    <View style={styles.reactionBox}>
      {groups.map((g) => (
        <TouchableOpacity
          key={g.emoji}
          activeOpacity={0.7}
          onPress={() => onPressEmoji(g.emoji)}
          onLongPress={onLongPress}
          style={[styles.reactionBoxChip, { overflow: "hidden" }]}
        >
          <LinearGradient
            colors={["#2C5478", "#152F42"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <AnimatedEmoji emoji={g.emoji} size={15} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

// GroupChatScreen.tsx'teki BUBBLE_MINE_COLOR ile BIREBIR AYNI - kullanici
// "buraya atılan mesajlar gruptaki mesajlarla birebir aynısı şeklinde
// görünsün" dedigi icin theme.* tokenlari DEGIL, oradaki sabit degerler
// birebir kopyalandi.
const ROOM_BUBBLE_MINE_COLOR = "#1E293B";
const ROOM_BUBBLE_THEIRS_COLOR = "#1E293B";
const ROOM_BUBBLE_TEXT_COLOR = "#F5F0E6";

// GroupChatScreen.tsx'teki BubbleTail ile BIREBIR AYNI - balonun kosesinden
// fiskiran WhatsApp tarzi kuyruk (sadece bir gondericiden gelen ilk balonda
// gorunur).
function RoomBubbleTail({ color, mine }: { color: string; mine: boolean }) {
  const d = mine
    ? "M0,0 L5.2,0 Q7,0 6.093,1.556 L0.605,10.963 Q0,12 0,10.8 L0,0 Z"
    : "M7,0 L1.8,0 Q0,0 0.907,1.556 L6.395,10.963 Q7,12 7,10.8 L7,0 Z";
  return (
    <Svg width={7} height={12} viewBox="0 0 7 12" style={[styles.bubbleTailSvg, mine ? styles.bubbleTailSvgMine : styles.bubbleTailSvgTheirs]}>
      <Path d={d} fill={color} />
    </Svg>
  );
}

/** Zipliyan 3 nokta - klasik "yaziyor" animasyonu (bkz. TypingBubble). Her
 * nokta sirayla (150ms arayla) yukari ziplayip opaklasiyor, sonra geri
 * iniyor - sonsuza kadar donguyor. */
function TypingDots() {
  const dotsRef = useRef([new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)]).current;
  useEffect(() => {
    const loops = dotsRef.map((val, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 150),
          Animated.timing(val, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(val, { toValue: 0, duration: 300, useNativeDriver: true }),
          Animated.delay((2 - i) * 150),
        ])
      )
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [dotsRef]);
  return (
    <View style={styles.typingDotsRow}>
      {dotsRef.map((val, i) => (
        <Animated.View
          key={i}
          style={[
            styles.typingDot,
            {
              opacity: val.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
              transform: [{ translateY: val.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }],
            },
          ]}
        />
      ))}
    </View>
  );
}

/** "Yaziyor..." bildirimi - kullanici: "mesaj kutusu tarzı olsun" - diger
 * kisinin GERCEK mesaj balonuyla (ROOM_BUBBLE_THEIRS_COLOR, kuyruk, ayni
 * kose yuvarlamasi) BIREBIR AYNI gorunumde, ici zipliyan 3 noktali klasik
 * animasyon. Kalici bir ChatMessage DEGIL (bkz. typingUsers state'i),
 * sadece FlatList'in hemen altinda, bir sonraki mesajin dusecegi yerde
 * CANLI/gecici olarak gosteriliyor. */
function TypingBubble({ names }: { names: string[] }) {
  return (
    <View style={styles.messageRow}>
      <Avatar name={names[0]} size={32} />
      <View style={styles.bubbleCol}>
        <View style={styles.bubbleWrap}>
          <View style={[styles.bubble, styles.bubbleTheirs, styles.bubbleTheirsFirst, styles.typingBubblePad]}>
            <RoomBubbleTail color={ROOM_BUBBLE_THEIRS_COLOR} mine={false} />
            <TypingDots />
          </View>
        </View>
      </View>
    </View>
  );
}

/** Sohbetteki avatarin ustune, katilimcilar panelindekiyle AYNI konumda
 * (lider = tac, ustte / moderator = kalkan, sag altta) rozet ekler - bkz.
 * ParticipantsModal.tsx hostBadge/moderatorBadge. */
function ChatAvatar({ name, avatarUrl, isFriend, isHost, isModerator }: { name: string; avatarUrl?: string | null; isFriend: boolean; isHost: boolean; isModerator: boolean }) {
  return (
    <View style={styles.chatAvatarWrap}>
      <Avatar name={name} avatarUrl={avatarUrl} size={32} isFriend={isFriend} />
      {/* Kullanici: "o kurucudaki taci da kaldir" - sohbetteki avatarin
          ustunde tac artik gosterilmiyor (katilimcilar panelinde duruyor). */}
      {isModerator && (
        <View style={styles.chatModeratorBadge}>
          <ModeratorBadge size={10} color="#fff" />
        </View>
      )}
    </View>
  );
}

/** Gondermeyi bekleyen fotograflardan biri - ustune basinca bir cop kovasi
 * ikonu belirir, ona basinca o fotograf listeden kaldirilir (bkz.
 * pendingImages/removePendingImage). */
function PendingImageThumb({ uri, onRemove, disabled }: { uri: string; onRemove: () => void; disabled: boolean }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("selectPhoto")}
      activeOpacity={0.85}
      onPress={() => setRevealed((v) => !v)}
      style={styles.pendingImageThumbWrap}
      disabled={disabled}
    >
      <Image source={{ uri }} style={styles.pendingImageThumb} />
      {revealed && (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("remove")}
          style={styles.pendingImageTrashOverlay}
          onPress={() => {
            setRevealed(false);
            onRemove();
          }}
          hitSlop={6}
        >
          <Icon name="trash" size={22} color="#FFFFFF" />
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}

/** Sohbet mesaji satiri - kendi mesajimizi SAGDAN SOLA, baskasinin mesajini
 * SOLDAN SAGA kaydirinca yanitlama (reply) tetikleniyor (Rave'deki gibi).
 * Satir HER ZAMAN "flex-start" (en ustten hizali) - tek/coklu satir ayrimi
 * JS/onTextLayout ILE DEGIL, saf CSS ile cozuluyor: metin sutununun
 * (messageTextCol) minHeight'i avatar boyuyla ayni ve justifyContent:"center"
 * tasiyor - tek satirlik kisa metin bu kutunun icinde avatarin TAM ORTASINA
 * denk gelecek sekilde ortalanirken, iki+ satirlik metin kutuyu zaten
 * doldurup tasdigi icin ustten baslamaya devam ediyor. Bu sayede react-
 * native-web'de desteklenmeyen onTextLayout'a bagli kalinmiyor ve native'de
 * de ilk render'da dogru pozisyonla cikiyor - sonradan "ziplama" olmuyor. */
// Tepki rozetleri balonun altinda yan yana durur. Kisa mesajda (tek harf
// gibi) balon rozetlerden dar kaldigi icin rozetler disari tasiyordu;
// balona, rozetlerin sigacagi kadar en az genislik verilir.
function reactionMinWidth(count: number): number {
  return count > 0 ? 16 + count * 31 + (count - 1) * 2 : 0;
}

/** Sohbete YENI gelen satirin giris animasyonu: 0,2 sn'de belirir ve 8 px
 * asagidan yerine kayar. "animate" yalnizca ilk olusturulusta okunur. */
function ChatRowEnter({ animate, children }: { animate: boolean; children: React.ReactNode }) {
  const play = useRef(animate && !isReduceMotion()).current;
  const anim = useRef(new Animated.Value(play ? 0 : 1)).current;
  useEffect(() => {
    if (play) Animated.timing(anim, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View style={{ opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

function ChatBubbleRow({ item, isOwn, groupedWithPrev, onReply, onDoubleTap, onLongPressMessage, onLongPressAvatar, isFriend, senderIsHost, senderIsModerator, onReactWithEmoji, onVotePoll }: ChatBubbleRowProps) {
  const { t, i18n } = useTranslation();
  const translateX = useRef(new Animated.Value(0)).current;
  const lastTapRef = useRef(0);
  // bubbleCol'daki "maxWidth: '75%'" GroupChatScreen.tsx'te satirin kendisi
  // TAM GENISLIKTE oldugu icin (justifyContent ile hizalaniyor) dogru
  // calisiyor, ama Room'un satiri (messageRowOwn/messageRow) KASITLI olarak
  // icerigi kadar genis (alignSelf:flex-end/start, kaydirarak-yanitlama
  // ipucu balonun hemen kenarinda dursun diye) - yani '%'nin dayanacagi
  // SABIT bir genislik yok, bu da genis kartlarin (anket/konum/dosya vb.)
  // ekran disina tasmasina yol aciyordu. Ekran genisligi uzerinden SABIT bir
  // piksel degeri hesaplayip bubbleCol'a dogrudan veriyoruz.
  const { width: windowWidth } = useWindowDimensions();
  const bubbleColMaxWidth = (windowWidth - 24) * 0.75;
  // "Chat Mesajlarini Otomatik Cevir" - ceviri varsa varsayilan GOSTERILIR,
  // dokununca orijinal metne gecilip geri donulebilir (Instagram/WhatsApp'taki
  // "Cevirisini gor / Orijinali gor" deseniyle ayni mantik).
  const [showOriginal, setShowOriginal] = useState(false);
  const translation = item.translations?.[i18n.language];
  const displayText = translation && !showOriginal ? translation : item.text;

  // Basili tutunca acilan "kim ne tepki vermis" detay kutucugu - burada
  // UST SINIRSIZ (topReactionGroups'tan GECMEYEN) tam liste kullaniliyor,
  // ustteki reactionGroups ise sadece en fazla 3 kutucuk gosteren OZET.
  const [reactionSheetVisible, setReactionSheetVisible] = useState(false);

  // Mesaj metnine CIFT TIKLAYINCA Ayarlar'daki hizli tepki emojisini gonderir.
  function handleTap() {
    // Henuz gonderilmemis mesaj: gonderilemediyse dokunmak yeniden dener.
    if (item.uploadState) {
      if (item.uploadState === "failed" && item.localId) retryLocalUpload(item.localId);
      return;
    }
    const now = Date.now();
    if (now - lastTapRef.current < 300) onDoubleTap();
    lastTapRef.current = now;
  }

  // Ayni emojiyi veren herkes TEK bir kartta toplanir (bkz.
  // groupReactionsByEmoji) - farkli emoji farkli kart acar.
  const isViewOnce = !!item.viewOnce && !!item.mediaUrl && (item.kind === "video" || !item.kind);
  // Gonderilirken/yuklenemediginde saatin yaninda kucuk bir simge de var:
  // yazi ona degmesin diye ayrilan bosluk o kadar uzatilir.
  const viewOnceTimeSpacer = (item.uploadState ? "\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0" : "\u00A0\u00A0\u00A0") + formatMessageTime(item.ts, i18n.language);
  // Sesli mesajin suresi (oynarken kalan sure) - ozel mesajdaki gibi balonun
  // alt satirinda, saatin SOLUNDA gosterilir.
  const [voiceTimeLabel, setVoiceTimeLabel] = useState("0:00");
  // Bir kez dinlenir sesli mesaj: sonuna kadar dinlenince bu cihazda bir daha
  // acilamaz (tek seferlik fotograf/videoyla ayni kayit: openedViewOnceIds).
  const voiceOnceKey = item.id || item.mediaUrl || "";
  const isVoiceOnce = item.kind === "voice" && !!item.mediaUrl && !!item.viewOnce;
  const [voiceOnceConsumed, setVoiceOnceConsumed] = useState(() => isVoiceOnce && openedViewOnceIds.has(voiceOnceKey));
  const voiceOnceDone = isVoiceOnce && voiceOnceConsumed;
  const isVoice = item.kind === "voice" && !!item.mediaUrl && !voiceOnceDone;
  const mediaContent = isViewOnce ? (
    <RoomViewOnceRow item={item} isOwn={isOwn} timeSpacer={viewOnceTimeSpacer} onReply={onReply} />
  ) : voiceOnceDone ? (
    <View style={viewOnceStyles.row}>
      <View style={viewOnceStyles.iconWrap}>
        <VoiceOnceRingIcon size={40} color="#9A9A9A" />
      </View>
      <Text style={[viewOnceStyles.text, { color: "#9A9A9A" }]}>
        {t("dm.kindVoice")}
        <Text style={viewOnceStyles.spacer}>{viewOnceTimeSpacer}</Text>
      </Text>
    </View>
  ) : isVoiceOnce ? (
    <VoiceMessageBubble
      uploadId={item.uploadState === "uploading" ? item.localId : undefined}
      uri={item.mediaUrl!}
      durationMs={item.durationMs}
      onTimeLabel={setVoiceTimeLabel}
      viewOnceUnplayed
      onPlay={() => {
        openedViewOnceIds.add(voiceOnceKey);
        setVoiceOnceConsumed(true);
      }}
    />
  ) : (
    renderMediaContent(item, onReply, onVotePoll, setVoiceTimeLabel)
  );
  const reactionGroups = item.reactions && item.reactions.length > 0 ? topReactionGroups(groupReactionsByEmoji(item.reactions)) : [];
  const allReactionGroups = item.reactions && item.reactions.length > 0 ? groupReactionsByEmoji(item.reactions) : [];
  const reactionBadges = reactionGroups.length > 0 && (
    <ReactionBox groups={reactionGroups} onPressEmoji={onReactWithEmoji} onLongPress={() => setReactionSheetVisible(true)} />
  );

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_evt, g) => {
        const raw = isOwn ? Math.min(0, g.dx) : Math.max(0, g.dx);
        translateX.setValue(Math.max(-REPLY_SWIPE_MAX, Math.min(REPLY_SWIPE_MAX, raw)));
      },
      onPanResponderRelease: (_evt, g) => {
        const raw = isOwn ? Math.min(0, g.dx) : Math.max(0, g.dx);
        if (Math.abs(raw) >= REPLY_SWIPE_TRIGGER) onReply();
        Animated.spring(translateX, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
      },
    })
  ).current;

  const replyHintOpacity = translateX.interpolate({
    inputRange: isOwn ? [-REPLY_SWIPE_TRIGGER, 0] : [0, REPLY_SWIPE_TRIGGER],
    outputRange: isOwn ? [1, 0] : [0, 1],
    extrapolate: "clamp",
  });

  const rowStyleBase = isOwn ? styles.messageRowOwn : styles.messageRow;
  // GroupChatScreen.tsx'teki replyQuote ile BIREBIR AYNI - balonun USTUNDE
  // DEGIL, balonun kendi renkli arka planinin ICINDE, yari saydam beyaz bir
  // kutu (bu sayede hem kendi mavi balonumda hem baskasinin gri balonunda
  // AYNI gorunur).
  // GroupChatScreen.tsx'teki GroupBubbleRow ile BIREBIR AYNI "kind" bazli
  // balon dolgusu/kuyruk/saat yerlesimi (sesli mesaj ve tek-gorunumluk
  // haric - Room'da ikisi de yok).
  const isGifSticker = item.kind === "sticker" && !!item.stickerId?.startsWith("gif-");
  const isPlainSticker = item.kind === "sticker" && !isGifSticker;
  const isPhotoLike = (item.kind === "video" || (!item.kind && !!item.mediaUrl)) && !isPlainSticker && !isViewOnce;
  const isWideMedia = isPhotoLike || isGifSticker;
  const rowStyle = isWideMedia ? [rowStyleBase, styles.messageRowWideMedia] : rowStyleBase;
  const colMaxWidth = isWideMedia ? ("100%" as const) : bubbleColMaxWidth;
  const bubblePad =
    item.kind === "location"
      ? styles.bubbleLocationPad
      : item.kind === "file"
        ? styles.bubbleFilePad
        : item.kind === "poll"
          ? styles.bubblePollPad
          : item.kind === "contact"
            ? styles.bubbleContactPad
            : item.kind === "music"
              ? styles.bubbleMusicPad
              : isPhotoLike || isGifSticker
                ? styles.bubblePhotoPad
                : isVoice
                  ? styles.bubbleVoicePad
                  : undefined;
  const replyQuote = item.replyTo && (
    <View style={[styles.bubbleReplyQuote, !bubblePad && styles.bubbleReplyQuoteTextGap]}>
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
  );
  // Video'da gercek bir yazi (caption) olabilir, foto/sticker/diger
  // turlerde HICBIR ZAMAN ayri bir yazi yok (bkz. server/src/index.ts
  // chat:sendVideo/sendImage - sadece video "caption"i gercekten alir).
  const hasMediaCaption = !isViewOnce && item.kind === "video" && !!item.mediaUrl && !!item.text && item.text !== "🎥 Video";
  const metaOverlayStyle =
    isVoice
      ? styles.metaRowVoice
      : !isViewOnce && item.kind !== "location" && item.kind !== "file" && item.kind !== "music" && item.kind !== "poll" && item.kind !== "contact" && (item.kind !== "sticker" || isGifSticker) && (item.mediaUrl || isGifSticker) && !hasMediaCaption
      ? styles.metaRowPhotoOverlay
      : item.kind === "music"
        ? styles.metaRowMusicOverlay
        : item.kind === "poll"
          ? styles.metaRowPollOverlay
          : item.kind === "contact"
            ? styles.metaRowContactOverlay
            : item.kind === "file" && !hasMediaCaption
              ? styles.metaRowFileOverlay
              : item.kind === "sticker" && !isGifSticker
                ? styles.metaRowStickerOverlay
                : undefined;

  // GroupChatScreen.tsx'teki AYNI isimli degiskenlerle BIREBIR ayni mantik
  // (kullanici: "grup mesajlarindaki kutularin icindeki gibi konumlansin oda
  // ekranindaki mesaj kutulari da"): duz metinde saat ALT SATIRA inmez,
  // yazinin son satirinin sagina oturur - yazinin sonuna gorunmez bir bosluk
  // parcasi (metaSpacer) eklenir, gercek saat mutlak konumla onun ustune
  // gelir. Tepki kutusu da gruptaki gibi balonun ICINDE degil, alt kenarina
  // "asili" durur (kullanici: "odadaki mesajlarin tepkileri de gruptaki
  // gibi konumlansin" - bkz. reactionBox / bubbleWrapWithReaction), o yuzden
  // tepkili mesajda da saat ayni yerde kalir.
  const hasReactions = reactionGroups.length > 0;
  // Tek seferlik satir duz yazi balonu gibi yerlesir (dolgu ve saat ayni).
  const isPlainText = !mediaContent || isViewOnce || voiceOnceDone;
  const inlineTime = isPlainText;
  const inlineCaptionTime = hasMediaCaption;
  const metaSpacer = "\u00A0\u00A0\u00A0" + (item.editedAt ? t("chat.edited") + "\u00A0" : "") + formatMessageTime(item.ts, i18n.language);

  const bubbleInner = (
    <View
      style={[
        styles.bubble,
        isPlainText && styles.bubblePlainTextPad,
        hasReactions && { minWidth: reactionMinWidth(reactionGroups.length) },
        isOwn ? styles.bubbleMine : styles.bubbleTheirs,
        !groupedWithPrev && (isOwn ? styles.bubbleMineFirst : styles.bubbleTheirsFirst),
        bubblePad,
        (isPhotoLike || isGifSticker) && !hasMediaCaption && styles.bubblePhotoNoCaptionPad,
        isPlainSticker && styles.bubbleStickerNoBg,
      ]}
    >
      {!groupedWithPrev && (item.kind !== "sticker" || isGifSticker) && (
        <RoomBubbleTail color={isOwn ? ROOM_BUBBLE_MINE_COLOR : ROOM_BUBBLE_THEIRS_COLOR} mine={isOwn} />
      )}
      {!isOwn && !groupedWithPrev && <Text allowFontScaling={false} style={[styles.senderName, { color: colorForName(item.from || "?") }]}>{item.from}</Text>}
      <View style={!isOwn && !groupedWithPrev ? [styles.bubbleContentBelowSenderName, isPlainText && styles.bubbleContentBelowSenderNamePlain] : undefined}>
        {replyQuote}
        {mediaContent ? (
          <>
            {mediaContent}
            {/* Gonderilmekte olan fotograf: sol alt kosede yukleme isareti.
                Yuklenemediyse ayni yerde "yeniden dene" - dokununca dener. */}
            {!!item.uploadState && !isViewOnce && isWideMedia && (
              <TouchableOpacity
                accessibilityRole="button"
                activeOpacity={0.7}
                onPress={() => item.localId && (item.uploadState === "failed" ? retryLocalUpload(item.localId) : cancelUpload(item.localId))}
                hitSlop={10}
                style={uploadBadgeStyles.badge}
              >
                {item.uploadState === "failed" ? <RotateCw size={24} color="#FFFFFF" strokeWidth={2.2} /> : <UploadIndicator id={item.localId} size={40} color="#FFFFFF" />}
              </TouchableOpacity>
            )}
          </>
        ) : (
          <>
            {isEmojiRun(displayText || "") && inlineTime && !translation ? (
              <View style={styles.emojiRunRow}>
                <Text style={styles.emojiRunText}>{emojiNodes(displayText || "", 24)}</Text>
                <Text style={styles.metaInlineSpacer}>{metaSpacer}</Text>
              </View>
            ) : (
            <Text style={styles.bubbleText} selectable={false}>
              {/* Baglantilar tiklanabilir; *kalin* _italik_ ~cizili~ bicimlenir
                  (ozel mesaj ve grupla ayni). */}
              {splitLinks(displayText || "").map((part, i) =>
                part.url ? (
                  <Text key={i} style={styles.bubbleLink} onPress={() => Linking.openURL(toInAppLink(part.url!)).catch(() => {})}>
                    {part.text}
                  </Text>
                ) : (
                  splitMentions(part.text, roomMention.handles).map((piece, j) =>
                    piece.mentionUserId ? (
                      <Text key={`${i}-${j}`} style={[styles.mentionText, piece.mentionUserId === roomMention.mySocketId && styles.mentionTextMe]}>
                        {piece.text}
                      </Text>
                    ) : (
                      richNodes(piece.text, `${i}-${j}`)
                    )
                  )
                )
              )}
              {inlineTime && !translation && <Text style={styles.metaInlineSpacer}>{metaSpacer}</Text>}
            </Text>
            )}
            {translation && (
              <TouchableOpacity onPress={() => setShowOriginal((v) => !v)} hitSlop={6}>
                <Text style={styles.translatedHint}>{showOriginal ? t("room.showTranslation") : t("room.showOriginal")}</Text>
              </TouchableOpacity>
            )}
          </>
        )}
        {hasMediaCaption && (
          <Text style={styles.mediaCaption}>
            {item.text}
            {inlineCaptionTime && <Text style={styles.metaInlineSpacer}>{metaSpacer}</Text>}
          </Text>
        )}
        <View
          style={[
            styles.metaRow,
            !bubblePad && !inlineTime && styles.metaRowTextGap,
            hasMediaCaption && styles.metaRowCaptionGap,
            inlineTime && styles.metaRowInline,
            inlineCaptionTime && styles.metaRowInlineCaption,
            metaOverlayStyle,
          ]}
        >
          {/* Dosya/muzik gibi kisa balonlarda yukleme durumu saatin yaninda:
              gonderiliyor = saat simgesi, gonderilemedi = unlem (dokununca
              yeniden dener). Fotograf/videoda kosedeki isaret gorunur. */}
          {isVoice && <Text style={styles.voiceMetaTime}>{voiceTimeLabel}</Text>}
          {isVoice && <View style={{ flex: 1 }} />}
          {!!item.uploadState && !isWideMedia && (item.uploadState === "failed" ? <CircleAlert size={12} color="#F87171" strokeWidth={2.4} /> : <Clock size={12} color="rgba(255,255,255,0.65)" strokeWidth={2.4} />)}
          {!!item.editedAt && <Text style={styles.metaTime}>{t("chat.edited")}</Text>}
          <Text style={styles.metaTime}>{formatMessageTime(item.ts, i18n.language)}</Text>
        </View>
      </View>
    </View>
  );

  return (
    <>
    <Animated.View style={[rowStyle, { transform: [{ translateX }] }]} {...pan.panHandlers}>
      <Animated.View
        pointerEvents="none"
        style={[styles.replyHint, isOwn ? { right: scalePx(-26) } : { left: scalePx(-26) }, { opacity: replyHintOpacity }]}
      >
        <View style={{ transform: [{ scaleX: -1 }] }}><Icon name="undoArrow" size={16} color={theme.textMuted} /></View>
      </Animated.View>
      {isOwn ? (
        // GroupChatScreen.tsx'teki GroupBubbleRow ile BIREBIR AYNI: kendi
        // mesajimda HIC avatar yok (kullanici: "benim ppm grup mesajında
        // gözükmüyor buradada gözükmesin istiyorum") - sadece baloncuk,
        // sagdan hizali.
        <View style={[styles.bubbleCol, { maxWidth: colMaxWidth }]}>
          <TouchableOpacity activeOpacity={0.85} onPress={handleTap} onLongPress={onLongPressMessage} style={[styles.bubbleWrap, hasReactions && styles.bubbleWrapWithReaction]}>
            {bubbleInner}
            {reactionBadges}
          </TouchableOpacity>
        </View>
      ) : (
        <>
          {
            // Kullanici: "Karşımdakilerin mesajlarında bir kayma var" - ayni
            // genislikte SABIT bir yedek kutu (eskiden avatarSpacer: width 32)
            // ile GERCEK avatarin genisligi (Avatar.tsx'teki halka -
            // isFriend'e gore 2 ya da 1px ekliyor - bazen 32, bazen 34/36px)
            // TAM OLARAK ES DEGILDI, bu yuzden gruplanmis/gruplanmamis
            // mesajlar arasinda balon birkac piksel kayiyordu. Artik
            // gruplanmisken de AYNI ChatAvatar GERCEKTEN render ediliyor
            // (sadece gorunmez) - genislik HER ZAMAN birebir ayni.
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={groupedWithPrev || !onLongPressAvatar}
              onLongPress={onLongPressAvatar}
              delayLongPress={350}
              style={groupedWithPrev ? styles.avatarHidden : undefined}
            >
              <ChatAvatar name={item.from || "?"} avatarUrl={item.fromAvatarUrl} isFriend={isFriend} isHost={senderIsHost} isModerator={senderIsModerator} />
            </TouchableOpacity>
          }
          <View style={[styles.bubbleCol, { maxWidth: colMaxWidth }]}>
            <TouchableOpacity activeOpacity={0.85} onPress={handleTap} onLongPress={onLongPressMessage} style={[styles.bubbleWrap, hasReactions && styles.bubbleWrapWithReaction]}>
              {bubbleInner}
              {reactionBadges}
            </TouchableOpacity>
          </View>
        </>
      )}
    </Animated.View>
    <ReactionDetailsSheet visible={reactionSheetVisible} groups={allReactionGroups} onClose={() => setReactionSheetVisible(false)} />
    </>
  );
}

// "roomEvent" bilgilendirmesinin ikonu (bkz. server emitRoomEvent).
const ROOM_EVENT_META: Record<NonNullable<ChatMessage["roomEvent"]>, { icon: IconName }> = {
  hostTransferred: { icon: "crown" },
  modGranted: { icon: "shield" },
  modRevoked: { icon: "shield" },
  chatBanned: { icon: "chatMuted" },
  chatUnbanned: { icon: "chatBubble" },
  muted: { icon: "micOff" },
  unmuted: { icon: "mic" },
};

// "settings" bildiri kartindaki buyuk ikonu, server'in gonderdigi ham
// settingKey/settingRawValue'ya gore secer (bkz. RoomQuickCards.tsx
// PRIVACY_OPTIONS/PLAYBACK_INFO - ayni eslemeler, ikisi de tek yerde).
// Sadece "icon" alani okunuyor, "label" hic kullanilmiyor - bu yuzden
// getPrivacyOptions/getPlaybackInfo'ya gercek bir ceviri fonksiyonu yerine
// kimlik (identity) fonksiyonu veriliyor (gereksiz i18n baglantisi kurmadan).
const IDENTITY_T = (k: string) => k;
function settingsCardIcon(item: ChatMessage): IconName {
  if (item.settingKey === "privacy") {
    return getPrivacyOptions(IDENTITY_T).find((o) => o.key === item.settingRawValue)?.icon || "worldOpen";
  }
  if (item.settingKey === "playbackMode") {
    const info = getPlaybackInfo(IDENTITY_T);
    return info[item.settingRawValue as keyof typeof info]?.icon || "crown";
  }
  if (item.settingKey === "micOpenToAll") {
    return item.settingRawValue === "open" ? "mic" : "micOff";
  }
  return "settings";
}

// "nowPlaying" bildiri kartindaki buyuk ikonu ve aciklama metnini
// server'in gonderdigi nowPlayingReason'a gore secer.
const NOW_PLAYING_META: Record<NonNullable<ChatMessage["nowPlayingReason"]>, { icon: IconName; desc: (byName?: string) => string }> = {
  picked: { icon: "play", desc: (byName) => (byName ? i18n.t("room.npPicked", { name: byName }) : i18n.t("room.npPickedGeneric")) },
  previous: {
    icon: "play",
    desc: (byName) => (byName ? i18n.t("room.npPrevious", { name: byName }) : i18n.t("room.npPreviousGeneric")),
  },
  vote: { icon: "check", desc: () => i18n.t("room.npVote") },
  queue: { icon: "play", desc: () => i18n.t("room.npQueue") },
  autoplay: { icon: "autoplayQueue", desc: () => i18n.t("room.npAutoplay") },
};

type LoadedStore = { value: number; subs: Set<(v: number) => void> };

/** NowPlayingBar + canli pozisyon. Pozisyon (yarim saniyede bir) ve yuklenen
 * oran SADECE bu kucuk bileseni yeniden cizer, oda ekraninin tamamini degil. */
// YouTube tam ekraninda yeni mesaj: videonun EN ALTINDA, sagdan girip sola
// dogru kayarak gecen yazi (haber bandi gibi). Video KUCULMEZ (kullanici
// istegi). Art arda gelen mesajlar ust uste binmesin diye sira ile girer.
const FULLSCREEN_CHAT_STRIP_H = 34;
const FULLSCREEN_TICKER_SPEED = 90; // px / saniye
const FULLSCREEN_TICKER_GAP = scalePx(48); // iki mesaj arasi bosluk (px)
function FullscreenTickerItem({
  msg, containerW, fallbackName, photoLabel, reserveStart, onDone,
}: {
  msg: ChatMessage; containerW: number; fallbackName: string; photoLabel: string;
  reserveStart: (textWidth: number) => number; onDone: () => void;
}) {
  const x = useRef(new Animated.Value(containerW)).current;
  const startedRef = useRef(false);
  return (
    <Animated.View style={[styles.fullscreenTickerItem, { transform: [{ translateX: x }] }]}>
      <Text
        style={styles.fullscreenChatStripText}
        numberOfLines={1}
        onLayout={(e) => {
          if (startedRef.current) return;
          startedRef.current = true;
          const w = e.nativeEvent.layout.width;
          Animated.timing(x, {
            toValue: -w,
            duration: ((containerW + w) / FULLSCREEN_TICKER_SPEED) * 1000,
            delay: reserveStart(w),
            easing: Easing.linear,
            useNativeDriver: true,
          }).start(({ finished }) => {
            if (finished) onDone();
          });
        }}
      >
        <Text style={styles.fullscreenCaptionName}>{msg.from || fallbackName}: </Text>
        {msg.mediaUrl ? photoLabel : msg.text}
      </Text>
    </Animated.View>
  );
}

function FullscreenChatStrip({ message, fallbackName, photoLabel }: { message: ChatMessage | null; fallbackName: string; photoLabel: string }) {
  const [items, setItems] = useState<{ key: number; msg: ChatMessage }[]>([]);
  const [containerW, setContainerW] = useState(0);
  const keyRef = useRef(0);
  // Bir sonraki mesajin girebilecegi en erken an (ms).
  const nextFreeAtRef = useRef(0);
  useEffect(() => {
    if (!message) return;
    keyRef.current += 1;
    const key = keyRef.current;
    setItems((prev) => [...prev.slice(-5), { key, msg: message }]);
  }, [message]);
  const reserveStart = useCallback((w: number) => {
    const now = Date.now();
    const start = Math.max(now, nextFreeAtRef.current);
    nextFreeAtRef.current = start + ((w + FULLSCREEN_TICKER_GAP) / FULLSCREEN_TICKER_SPEED) * 1000;
    return start - now;
  }, []);
  // Boydan boya koyu serit: yalnizca icinden mesaj gecerken gorunur.
  const bandAnim = useRef(new Animated.Value(0)).current;
  const hasItems = items.length > 0;
  useEffect(() => {
    Animated.timing(bandAnim, { toValue: hasItems ? 1 : 0, duration: isReduceMotion() ? 0 : 220, useNativeDriver: true }).start();
  }, [hasItems, bandAnim]);
  return (
    <View style={styles.fullscreenChatStrip} pointerEvents="none" onLayout={(e) => setContainerW(e.nativeEvent.layout.width)}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.fullscreenChatBand, { opacity: bandAnim }]} />
      {containerW > 0 &&
        items.map((it) => (
          <FullscreenTickerItem
            key={it.key}
            msg={it.msg}
            containerW={containerW}
            fallbackName={fallbackName}
            photoLabel={photoLabel}
            reserveStart={reserveStart}
            onDone={() => setItems((prev) => prev.filter((p) => p.key !== it.key))}
          />
        ))}
    </View>
  );
}

function LiveNowPlayingBar({
  playback,
  getServerNow,
  loadedStore,
  ...rest
}: Omit<React.ComponentProps<typeof NowPlayingBar>, "positionSeconds" | "loadedFraction"> & {
  playback: RoomState["playback"];
  getServerNow: () => number;
  loadedStore?: LoadedStore;
}) {
  const [position, setPosition] = useState(playback.positionSeconds);
  const [loaded, setLoaded] = useState(loadedStore?.value ?? 0);
  const getNowRef = useRef(getServerNow);
  getNowRef.current = getServerNow;
  useEffect(() => {
    const tick = () => setPosition(playback.isPlaying ? expectedPosition(playback, getNowRef.current()) : playback.positionSeconds);
    tick();
    if (!playback.isPlaying) return;
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playback.positionSeconds, playback.isPlaying, playback.updatedAtMs, playback.playbackRate]);
  useEffect(() => {
    if (!loadedStore) return;
    setLoaded(loadedStore.value);
    loadedStore.subs.add(setLoaded);
    return () => {
      loadedStore.subs.delete(setLoaded);
    };
  }, [loadedStore]);
  return <NowPlayingBar {...rest} positionSeconds={position} loadedFraction={loadedStore ? loaded : undefined} />;
}

export default function RoomScreen({ initialRoom, onLeave, isFocused = true, onOpenParticipant }: Props) {
  const { t } = useTranslation();
  const socket = getSocket();
  const { width: windowWidth, height: screenHeight } = useWindowDimensions();
  const windowHeight = useRoomHeight();
  // Odadan cikinca olcumu birak - bir sonraki oda kendi olcumunu yapsin.
  useEffect(() => () => setRoomFrameHeight(null), []);
  const isDesktop = windowWidth >= DESKTOP_BREAKPOINT;
  const [room, setRoom] = useState<RoomState>(initialRoom);
  const roomRef = useRef(room);
  roomRef.current = room;
  // --- Hassas senkron (bkz. utils/playbackSync.ts) ---
  // Telefon saati ile sunucu saati arasindaki fark.
  const clockRef = useRef(new ClockOffset());
  const serverNow = () => Date.now() + clockRef.current.offsetMs;
  // Uzaktan gelen bir komutu (oynat/duraklat/atla) kendi oynaticimiza
  // uyguladiktan hemen sonra oynaticinin bildirdigi durum degisikligi YENI
  // bir komut gibi sunucuya geri gonderilmesin (yanki/ping-pong onlenir).
  const suppressEmitUntilRef = useRef(0);
  // Yeni yuklenen/atlanan oynaticiya toparlanmasi icin sure tanir.
  const holdSyncUntilRef = useRef(0);
  const nudgingRef = useRef(false);
  const driftFilterRef = useRef(new DriftFilter());
  // Atlama/yukleme sonrasi "video akmaya basladi mi" yoklamasi (bkz. syncTick).
  const seekProbeRef = useRef<{ startedAt: number; prevT: number; prevAt: number } | null>(null);
  // Sunucuya duzenli "saat kac" sorusu (bkz. ClockOffset.addPing): girer
  // girmez art arda birkac olcum, sonra seyrek tazeleme.
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let count = 0;
    const ping = () => {
      if (stopped) return;
      const sentAt = Date.now();
      socket.emit("ping:rtt", (serverNowMs: number) => {
        if (!stopped && typeof serverNowMs === "number") clockRef.current.addPing(sentAt, Date.now(), serverNowMs);
      });
      count += 1;
      timer = setTimeout(ping, count < 12 ? 200 : 5_000);
    };
    ping();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [socket]);
  // Oynaticiya BIZIM verdigimiz hizlar (son 3 sn). Oynaticidan gelen "hiz
  // degisti" bildirimi bunlardan biriyse kendi komutumuzun yankisidir;
  // degilse kullanici YouTube'un kendi ayar carkindan degistirmistir.
  const appliedRatesRef = useRef<{ rate: number; at: number }[]>([]);
  const lastAppliedRateRef = useRef<number | null>(null);
  const nextSyncDelayRef = useRef(1000);
  // Son olculen fark (saniye; + ileride, - geride) - test ve teshis icin.
  const lastDriftRef = useRef<number | null>(null);
  function applyPlayerRate(rate: number) {
    lastAppliedRateRef.current = rate;
    const now = Date.now();
    appliedRatesRef.current = [...appliedRatesRef.current.filter((r) => now - r.at < 3000), { rate, at: now }];
    playerRef.current?.setPlaybackRate(rate);
  }
  const seekLeadRef = useRef(0.3);
  const measureSeekRef = useRef(false);
  // Oynaticinin SON bildirdigi durum (null: henuz bildirmedi).
  const playerPlayingRef = useRef<boolean | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  // Mesaj kutusu yazdikca buyur (en fazla 10 satir, sonrasi kutunun icinde
  // kaydirilir). Yukseklik, ayni yazinin gorunmez bir kopyasindan olculur
  // (hem telefonda hem tarayicida ayni sonucu verir).
  // Olculer stillerde ekran olcegiyle carpiliyor (bkz. utils/screenScale.ts);
  // buradaki hesap da ayni oranla yapilmali.
  const [chatTextHeight, setChatTextHeight] = useState(scalePx(CHAT_LINE_HEIGHT));
  const chatHasText = chatInput.length > 0;
  const [chatFocused, setChatFocused] = useState(false);
  // Mesaj listesinin ince kaydirma cubugu (bkz. components/ThinScrollIndicator.tsx).
  const thinScroll = useThinScrollIndicator();
  // Su an yazan katilimcilar: socketId -> isim (bkz. handleTyping/notifyTyping
  // asagida). Sunucu HICBIR STATE tutmadigi icin (room:typing sadece
  // anlik iletilir), kullanicinin "durdu" olayi kacirilirsa (uygulama
  // kapanmasi/baglanti kopmasi gibi) gostergenin SONSUZA KADAR takili
  // kalmamasi icin her kisi icin ayri bir "sessizlik suresi dolunca otomatik
  // sil" zamanlayicisi tutuluyor.
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const typingTimeoutsRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const isTypingRef = useRef(false);
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Android'de geri tusu/dislari dokunarak klavyeyi kapatmak TextInput'un
  // "onBlur"unu HER ZAMAN tetiklemiyor (klavye kapanir ama React'e gore kutu
  // hala "odakli" kalabiliyor) - bu da gonder ikonunun kalici gorunmesine yol
  // aciyordu. Klavyenin GERCEKTEN kapandigini dogrudan dinleyip chatFocused'i
  // orada da sifirliyoruz, sadece onBlur'a guvenmiyoruz.
  // Klavye acilinca liste kisalir; son mesaj mesaj barinin ARKASINDA kalmasin
  // diye liste en alta kaydirilir (eskiden oldugu yerde kaliyordu).
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", () => {
      setTimeout(() => chatListRef.current?.scrollToEnd({ animated: false }), 60);
      setTimeout(() => chatListRef.current?.scrollToEnd({ animated: true }), 300);
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidHide", () => setChatFocused(false));
    return () => sub.remove();
  }, []);
  const [replyingTo, setReplyingTo] = useState<DMReply | null>(null);
  // Duzenlenen kendi mesajim (bkz. chat:edit) - ozel mesaj/gruptaki ile ayni akis.
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  // Yanit/duzenleme kutusu acikken yazi alani daha az satir buyur: kutu zaten
  // yer kapladigi icin bar videonun ustune cikmasin (kullanicinin onerisi).
  const chatInputHeight = Math.min(replyingTo || editingMessage ? CHAT_MAX_LINES_WITH_REPLY : CHAT_MAX_LINES, Math.max(1, Math.round(chatTextHeight / scalePx(CHAT_LINE_HEIGHT)))) * scalePx(CHAT_LINE_HEIGHT) + scalePx(CHAT_INPUT_PAD) * 2 - scalePx(CHAT_CLIP_INSET) * 2;
  const [pickerVisible, setPickerVisible] = useState(false);
  // Gonderilmeyi bekleyen fotograflar - birden fazla secilebilir, her biri
  // kendi "id"siyle tutulur ki ayni dosya iki kere secilse bile BIRBIRINDEN
  // AYRI silinebilsin (bkz. PendingImageThumb, removePendingImage).
  const [pendingImages, setPendingImages] = useState<{ id: string; uri: string }[]>([]);
  const [imageUploadProgress, setImageUploadProgress] = useState(0);
  const [mapVisible, setMapVisible] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Kullanici: "Mesaj gönderdiğimiz altbar grup mesajındakinin birebir
  // aynısı olsun ama sesli mesaj gönderme özelliği odada olmasın" -
  // GroupChatScreen.tsx'teki composer state'inin TAMAMI (sesli mesaj kaydi
  // HARIC) buraya tasindi. Yazi/fotograf gonderme zaten calisiyordu, bunlar
  // EK (emoji/sticker/gif, ek dosya menusu: galeri-video/konum/dosya/muzik/
  // kisi/anket, ani kamera cekimi).
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [attachSheetVisible, setAttachSheetVisible] = useState(false);
  const [emojiPanelVisible, setEmojiPanelVisible] = useState(false);
  const messageBarBottomPad = useMessageBarBottomPad(emojiPanelVisible);
  const [contactPickerVisible, setContactPickerVisible] = useState(false);
  const [galleryPickerVisible, setGalleryPickerVisible] = useState(false);
  const [galleryPickerMode, setGalleryPickerMode] = useState<"default" | "sticker" | "gif">("default");
  const [videoQueue, setVideoQueue] = useState<{ uri: string; mimeType?: string | null }[]>([]);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState(0);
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
  const [customStickers, setCustomStickers] = useState<CustomSticker[]>([]);
  const [customGifs, setCustomGifs] = useState<CustomGif[]>([]);
  const [creatingSticker, setCreatingSticker] = useState(false);
  const [creatingGif, setCreatingGif] = useState(false);
  const [gifVideoUri, setGifVideoUri] = useState<string | null>(null);

  useEffect(() => {
    getCustomStickers().then(setCustomStickers);
    getCustomGifs().then(setCustomGifs);
    supabase.auth.getUser().then(({ data }) => setMyUserId(data.user?.id ?? null));
  }, []);
  const [participantsVisible, setParticipantsVisible] = useState(false);
  // Katilimcilar kutusu suruklenerek tam ekrana genisletildi mi (bkz.
  // ParticipantsModal.tsx onExpandedChange) - profil secenekleri kutusunu
  // (ProfileOptionsSheet) kutunun O ANKI yarim/tam ekran yuksekligine gore
  // DIKEY ORTALAMAK icin gerekiyor (bkz. asagidaki profileOptionsCenterTop).
  const [participantsExpanded, setParticipantsExpanded] = useState(false);
  // Katilimcilar paneli (Modal, kendi ayri agacinda render edilir) ust barin
  // ALTINDAN baslasin diye - gercek yukseklik cihaza/masaustu-telefon
  // duzenine gore degistigi icin olculup burada tutuluyor.
  // Baslangic degeri 0 degil, tahmini bir yukseklik - onLayout olcumu
  // (Katilimcilar paneli acilmasi gibi cok erken bir anda) henuz
  // gelmemisse panel "top: 0" ile ust barin UZERINE binip, altta da
  // sinirlarin yanlis hesaplanmasina (bosluk) yol aciyordu.
  const [topBarHeight, setTopBarHeight] = useState(isDesktop ? 58 : 90);
  const [inviteFriendsVisible, setInviteFriendsVisible] = useState(false);
  // Discover'daki oda kartlarinda kullanilan mavi "arkadas halkasi" ile AYNI -
  // katilimcilar panelinde/sohbet avatarlarinda gercek arkadaslarimizi
  // ayirt edebilmek icin kendi arkadas listemizi (userId'ler) bir kere cekip
  // tutuyoruz (bkz. ParticipantsModal.tsx isFriend, Avatar.tsx).
  const [friendIds, setFriendIds] = useState<Set<string>>(new Set());
  // RoomQuickCards.tsx'teki "Arkadaslarini Davet Et" karti icin tam liste
  // (isim/avatar) gerekiyor, friendIds sadece id tutuyor.
  const [friends, setFriends] = useState<FriendUser[]>([]);
  // Hizli davet kartinda tik SADECE sunucu "room:invite" ack'inde basarili
  // dedikten sonra isaretlensin diye (bkz. RoomQuickCards.tsx sentIds).
  // Cikis onayi artik uygulamadaki diger uyari kutulariyla AYNI kutu
  // (CustomAlert) - kullanici: "diger uyari kutularimiz gibi olmali".
  function confirmLeave() {
    showAlert(t("room.leaveConfirmText"), undefined, [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("room.exit"), style: "destructive", onPress: () => leave() },
    ]);
  }
  const [settingsVisible, setSettingsVisible] = useState(false);
  // Video kontrol panelinin SAG USTUNDEKI cark (üst bardakinden AYRI) - bu
  // tercihlerin COGU (gizle/ayrintilar/kalite/altyazi) sadece BENIM kisisel
  // izleme tercihim, sunucuya gitmez, kimseyi etkilemez. TEK istisna
  // "oynatma hizi" - o oda genelinde ortak ve SADECE lider degistirebilir
  // (bkz. room.playback.playbackRate, VideoSettingsSheet.tsx).
  const [videoSettingsVisible, setVideoSettingsVisible] = useState(false);
  const [videoHidden, setVideoHidden] = useState(false);
  // "Videoyu gizle" artik bir siyah ortu DEGIL, video alaninin kendisini
  // YUKARI KAYDIRARAK (yuksekligini 0'a indirerek) yok etmesi - bkz.
  // videoCollapseAnim/videoNaturalHeight asagida, toggleHideVideo.
  const videoCollapseAnim = useRef(new Animated.Value(1)).current;
  // Baslangic degeri artik null degil, genislikten hesaplanmis 16:9 bir
  // tahmin - bazi cihazlarda mediaSection'in ilk onLayout olcumu hic
  // gelmiyor/cok gecikiyordu, bu da video alaninin GORUNMEZ (yukseklik 0)
  // kalmasina yol aciyordu (kaynak secilsin ya da secilmesin, "Henuz bir
  // medya secilmedi" yazisi bile gorunmuyordu). Dogru olcum gelince zaten
  // bu tahmini gercek degerle gunceller (asagidaki onLayout).
  const estimatedVideoWidth = isDesktop ? Math.max(200, windowWidth - 380 - 48) : windowWidth;
  const [videoNaturalHeight, setVideoNaturalHeight] = useState<number | null>(
    Math.round((estimatedVideoWidth * 9) / 16)
  );
  const [videoQuality, setVideoQualityState] = useState("default");
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(false);
  // Su an oynayan videonun GERCEKTEN altyazisi var mi - tercih (subtitlesEnabled)
  // DEGIL, videonun kendi durumu (bkz. MediaPlayer.tsx/YouTubePlayer.tsx
  // onCaptionsAvailabilityChange) - VideoSettingsSheet "Altyazılar" satirini
  // bu false'ken "Kullanılamıyor" gosterir.
  const [subtitlesAvailable, setSubtitlesAvailable] = useState(false);
  // Bu videoda GERCEKTEN birden fazla ses parcasi (dublaj) varsa dil
  // etiketleri - BELGELENMEMIS bir YouTube API'si denendigi icin (bkz.
  // YouTubePlayer.tsx setDubTrack) bos kalirsa Dublaj satiri "Kullanılamıyor"
  // gosterir, bu kullanicinin fark edecegi bir hata degildir.
  const [dubTracks, setDubTracks] = useState<string[]>([]);
  const [selectedDubIndex, setSelectedDubIndex] = useState(0);
  // SADECE hls/mp4'te gelir - su an oynayan video track'inin GERCEK
  // cozunurlugu (bkz. HlsPlayer.tsx onVideoResolutionChange). YouTube'da hep
  // null kalir, orada zaten kendi secilebilir kalite listesi var.
  const [videoResolution, setVideoResolution] = useState<{ width: number; height: number } | null>(null);
  // Sesli sohbetteki diger katilimcilarin sesi (WebRTC ile dogrudan gelen uzak ses parcalari).
  const [voiceVolume, setVoiceVolume] = useState(1);
  // Su an izlenen videonun/medyanin sesi - "external" kaynaklarda (DRM'li
  // platformlar) gercek bir oynaticimiz olmadigi icin etkisiz kalir.
  const [videoVolume, setVideoVolume] = useState(1);
  // Su an izlenen video "begenilmis" mi - sunucunun dondurdugu eventId,
  // begeniyi geri almak (room:unlike) icin saklaniyor. Oda kodu/video
  // degisince (asagidaki useEffect) sifirlanir - eski videonun begenisi
  // yeni videoya tasinmaz.
  // Begenilen videolar: video adresi -> begeni kaydi. Adrese gore tutuldugu
  // icin video degisince begeni yeni videoya TASINMAZ, eskisi de unutulmaz.
  const [likedByUrl, setLikedByUrl] = useState<Record<string, string>>({});
  const likedEventId = room.playback.source ? likedByUrl[room.playback.source.url] ?? null : null;
  // Video tam ekran mi - sadece BU ekranda gorsel bir mod, oda sohbeti/
  // katilimci durumu etkilenmez, sadece video alani buyuyup chat gizlenir.
  const [fullscreenVideo, setFullscreenVideo] = useState(false);
  // Tam ekranda ekrana dokununca VideoControlsOverlay'in butonlariyla
  // NowPlayingBar'in AYNI ANDA acilip kapanmasi icin (bkz. VideoControlsOverlay
  // onVisibilityChange) - normal (tam ekran olmayan) modda kullanilmiyor,
  // orada NowPlayingBar zaten her zaman gorunur kaliyor.
  const [controlsVisible, setControlsVisible] = useState(false);
  // Tam ekrandayken sohbete dusen yeni mesaji kisa sureligine altyazi gibi
  // gosterip otomatik kaybeden kucuk bar (bkz. asagidaki handleChat ve
  // render'daki fullscreenCaptionBar) - kullanici tam ekrani kapatmadan
  // sohbeti takip edebilsin diye.
  const [fullscreenCaption, setFullscreenCaption] = useState<ChatMessage | null>(null);
  const fullscreenCaptionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // YouTube, HER videonun basinda (controls:0/iv_load_policy ayarlarindan
  // BAGIMSIZ, hicbir resmi parametreyle kapatilamayan) birkac saniyeligine
  // kendi kanal adi/logo/bilgi katmanini gosteriyor - bu "duraklatildi"
  // durumuyla ilgili degil, SADECE yeni bir video yuklenince baslayan bir
  // zaman penceresi. Rave'in de yaptigi gibi, bu pencere boyunca da kendi
  // kapak gorselimizi ustune cekiyoruz (bkz. asagidaki kapak View'i).
  const [introCoverActive, setIntroCoverActive] = useState(false);
  useEffect(() => {
    if (room.playback.source?.type !== "youtube") {
      setIntroCoverActive(false);
      return;
    }
    setIntroCoverActive(true);
    const timer = setTimeout(() => setIntroCoverActive(false), 6000);
    return () => clearTimeout(timer);
  }, [room.playback.source?.url, room.playback.source?.type]);
  // Ayarlar ekranindaki "Hizli Tepki" tercihi - bir mesaja CIFT TIKLAYINCA
  // gonderilecek emoji budur (bkz. ProfileScreen.tsx default_reaction_emoji).
  const [quickReactionEmoji, setQuickReactionEmoji] = useState("❤️");
  // Ayarlar ekranindaki "Yetiskin Icerigini Gizle" tercihim - "+18 icerik"
  // isaretli bir odada video KENDI ekranimda bulanik gorunsun mu, "Atla"
  // oyu verebileyim mi diye (bkz. asagidaki adultBlurActive). Gercek deger
  // Supabase'den gelene kadar GUVENLI VARSAYILAN "true" (gizli) - "false"
  // ile baslarsak, oda +18 isaretliyse ve gercek tercihim "gizli" olsa
  // bile veri yuklenene kadar video kisa bir an bulaniksiz goruntulenirdi.
  const [myHideAdultContent, setMyHideAdultContent] = useState(true);
  // "Sohbeti otomatik cevir" artik KISISEL: herkes (uye/misafir dahil)
  // kendisi icin acar. Ilk deger Ayarlar > Oda Ayarlari'ndaki tercihim.
  const [myAutoTranslate, setMyAutoTranslate] = useState(false);
  useEffect(() => {
    const tell = () => socket.emit("room:myAutoTranslate", { enabled: myAutoTranslate }, () => {});
    tell();
    socket.on("connect", tell);
    return () => {
      socket.off("connect", tell);
    };
  }, [myAutoTranslate]);

  // Video Ayarlari panelindeki "Başka ses çalarken sessize al" kisayolu -
  // ProfileScreen.tsx'teki ile AYNI cihaz-bazli AsyncStorage tercihi (bkz.
  // src/utils/audioSettings.ts), odadan cikmadan da degistirilebilsin diye.
  const [muteOtherAudio, setMuteOtherAudioState] = useState(false);
  useEffect(() => {
    isMuteOnOtherAudioEnabled().then(setMuteOtherAudioState);
  }, []);
  function toggleMuteOtherAudio(enabled: boolean) {
    setMuteOtherAudioState(enabled);
    setMuteOnOtherAudioEnabled(enabled);
    playerRef.current?.setMuteOtherAudio(enabled);
  }

  const playerRef = useRef<MediaPlayerHandle>(null);
  const reactionsRef = useRef<ReactionsOverlayHandle>(null);
  // Kullanici: "oda gizliliği kutusu yeni mesaj atıldıkça yukarı kayıcak ve
  // belli bi mesaj geldiğinde tekrar en yukarı gelene kadar gözükmeyecek" -
  // GroupChatScreen.tsx'teki AYNI desen (onContentSizeChange ->
  // scrollToEnd): yeni mesaj/medya ekrana her girdiginde sohbet en alta
  // kayar, RoomQuickCards (ListHeaderComponent) da boylece ekrandan yukari
  // itilip gider - kullanici elle en yukari kaydirmadikca geri gelmez.
  const chatListRef = useRef<FlatList<ChatMessage>>(null);
  const voice = useVoiceChat();
  // Mesajlarin ustundeki "+" karesi (bkz. asagida voiceSquare) acik mi.
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  // Tam ekranda "+" surekli durmaz: ekrana dokununca (oynaticinin kendi
  // dugmeleriyle birlikte) gorunur, birkac saniye sonra kendiliginden
  // gizlenir. Menu acikken gizlenmez.
  const [fsPlusVisible, setFsPlusVisible] = useState(false);
  const fsPlusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  function showFsPlus() {
    setFsPlusVisible(true);
    if (fsPlusTimerRef.current) clearTimeout(fsPlusTimerRef.current);
    fsPlusTimerRef.current = setTimeout(() => setFsPlusVisible(false), 3500);
  }
  // Ekrana dokunma: "+" gizliyse gosterir, gorunuyorsa (oynaticinin kendi
  // dugmeleri gibi) gizler. Dokunulan sey "+"in KENDISI ya da acik menusu
  // ise gizlenmez, yalnizca sure yeniden baslar.
  const fsPlusTouchedRef = useRef(false);
  function handleFsTouch() {
    const onPlus = fsPlusTouchedRef.current;
    fsPlusTouchedRef.current = false;
    if (onPlus || quickMenuOpen || !fsPlusVisible) return showFsPlus();
    if (fsPlusTimerRef.current) clearTimeout(fsPlusTimerRef.current);
    setFsPlusVisible(false);
  }
  useEffect(() => () => {
    if (fsPlusTimerRef.current) clearTimeout(fsPlusTimerRef.current);
  }, []);
  const quickMenuAnim = useRef(new Animated.Value(0)).current;
  function toggleQuickMenu() {
    const next = !quickMenuOpen;
    setQuickMenuOpen(next);
    // Yukseklik animasyonu native surucuyle calismaz.
    Animated.timing(quickMenuAnim, { toValue: next ? 1 : 0, duration: isReduceMotion() ? 0 : 220, useNativeDriver: false }).start();
  }

  // "+" kutusu saga kaydirilinca ekranin sag kenarinda KUCUK bir serit olarak
  // kalir (kullanici istegi); serite dokununca ya da sola kaydirinca geri gelir.
  const [quickCollapsed, setQuickCollapsed] = useState(false);
  const quickEdgeAnim = useRef(new Animated.Value(0)).current;
  function setQuickEdge(collapsed: boolean) {
    if (collapsed && quickMenuOpen) toggleQuickMenu();
    setQuickCollapsed(collapsed);
    Animated.timing(quickEdgeAnim, { toValue: collapsed ? 1 : 0, duration: isReduceMotion() ? 0 : 200, useNativeDriver: false }).start();
  }
  const setQuickEdgeRef = useRef(setQuickEdge);
  setQuickEdgeRef.current = setQuickEdge;
  const quickEdgePan = useRef(
    PanResponder.create({
      // Kutu ekranin kenarina cok yakin (parmak en fazla ~30 px saga gidebilir),
      // o yuzden esikler kucuk; "Capture": icindeki dugmeler hareketi kapmasin.
      onMoveShouldSetPanResponderCapture: (_evt, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_evt, g) => {
        if (g.dx > 12) setQuickEdgeRef.current(true);
        else if (g.dx < -12) setQuickEdgeRef.current(false);
      },
    })
  ).current;

  const me = room.participants.find((p) => p.socketId === socket.id);
  // "@" ile etiketleme: kullanici adi olan katilimcilar onerilir.
  roomMention.handles = new Map();
  for (const p of room.participants) if (p.handle) roomMention.handles.set(p.handle.toLowerCase(), p.socketId);
  roomMention.mySocketId = socket.id ?? null;
  const isHost = me?.isHost ?? false;
  // Lider beni moderator yaptiysa - Odadan at/Mikrofonu Devre Disi Birak
  // yetkilerini kullanabilirim, ama SADECE baska bir moderator/lider
  // OLMAYAN birine karsi (bkz. ProfileOptionsSheet.tsx canModerateTarget,
  // server/src/rooms.ts canModerate). Liderligi ver/Moderator yap ise
  // moderatorlere HICBIR ZAMAN acik degil - SADECE gercek lider yapabilir
  // (bkz. rooms.ts transferHost/setModerator, bilerek canModerate
  // kullanmiyorlar). Sunucu tarafi KENDI kontrolunu ayrica yapar, bu
  // client-side hesap sadece dogru satirlari gosterip gizlemek icin.
  const isModerator = me?.isModerator ?? false;
  // Oynat/duraklat/sarma/ilerletme cubugu normalde HER modda sadece lidere
  // ozel - "Sadece Oynat" ("playOnly") modunda ISTISNA: adinin da soyledigi
  // gibi HERKES oynatabilir/duraklatabilir/sarabilir (bkz. server/src/
  // rooms.ts canControlTransport - sunucu tarafinda AYNI kural zorunlu
  // kilinir). Video SECME yetkisi (openMediaPicker/selectSource'ta ayrica
  // kontrol edilir) modlara gore baska turlu degisebilir ("vote"/"autoplay").
  // Moderatorler de oynat/durdur/sarma yapabilir (video SECEMEZ, mod degistiremez).
  const canControlTransport = isHost || isModerator || room.playbackMode === "playOnly";
  // "Kurucu" modunda videoyu secen/yoneten: kurucu ve liderler.
  const canLead = isHost || isModerator;
  // "Sadece Oynat" modunda HERKES video ekleyebilir (siraya girer, bkz.
  // selectSource) - "vote"/"autoplay" modlarinda da herkes oneri sunabilir
  // (oylamaya girer, autoplay'de SURESIZ - bkz. selectSource ve server/src/
  // index.ts "room:proposeSource"/advancePastCurrentVideo). Sadece "leader"
  // modunda secim hala tek basina host'a ozel.
  // Herkes video secebilir: "Lider" modunda uyelerin sectigi video ONERI
  // olur (secme ekraninda gorunur, lider oynatir) - bkz. selectSource.
  const canPickMedia = true;
  // "external" (Netflix/Disney+/Prime/HBO Max vb.) ARTIK syncable - gercek
  // oynaticisi var (bkz. DrmWebViewPlayer.tsx, uygulama ICI WebView'de
  // oynat/durdur/saniye yakalayip masaustu tarayici eklentimizle AYNI
  // "playback:update" protokolunu konusuyor).
  const syncable =
    room.playback.source?.type === "youtube" ||
    room.playback.source?.type === "hls" ||
    room.playback.source?.type === "mp4" ||
    room.playback.source?.type === "external";
  // YouTube, normal (tam ekran olmayan) gorunumde: oynaticinin onune hicbir
  // sey konmaz, LUNA dugmeleri videonun altinda durur. Tam ekranda altta yer
  // olmadigi icin dugmeler eskisi gibi videonun ustunde acilir.
  // Videonun yuklenmis kismi (0..1) - YouTube sure cubugunda gri gosterilir.
  // State DEGIL: her degisimde koca oda ekrani yeniden cizilmesin diye kucuk
  // bir "depo" - sadece sure cubugu (LiveNowPlayingBar) dinler.
  const loadedStoreRef = useRef<LoadedStore>({ value: 0, subs: new Set() });
  const setLoadedFraction = useCallback((f: number) => {
    loadedStoreRef.current.value = f;
    loadedStoreRef.current.subs.forEach((fn) => fn(f));
  }, []);
  const loadedVideoKey = room.playback.source?.url;
  useEffect(() => setLoadedFraction(0), [loadedVideoKey, setLoadedFraction]);
  const isYtSource = room.playback.source?.type === "youtube";
  // Sitenin KENDI dugmeleri kullanilan kaynaklar (YouTube + uygulama ici
  // site videolari - VK, Rutube, Netflix vb.): videonun ustune LUNA dugmesi/
  // sure cubugu konmaz; tam ekran/begen/sonraki video "+" menusundedir.
  const ownControls = isYtSource || (room.playback.source?.type === "external" && !isDriveFileUrl(room.playback.source.url));
  // NowPlayingBar.tsx'teki avatar icin - su anki video icin kalici bir "kim
  // sectiyi" bilgimiz olmadigindan (bkz. backlog), liderin kendisi kullanilir.
  const hostParticipant = room.participants.find((p) => p.isHost);
  // Oda "+18 icerik" isaretli VE ben kendi tercihimde "Yetiskin Icerigini
  // Gizle"yi actiysam - video SADECE BENIM ekranimda bulanik gorunur (bkz.
  // asagidaki BlurView). "Liderin Secimi" modunda "Atla" oyu islevsiz (sadece
  // lider video secebilir), o yuzden buton orada gosterilmiyor.
  const adultBlurActive = room.isAdult && myHideAdultContent;
  const canVoteSkipAdult = adultBlurActive && room.playbackMode !== "leader";
  // Discover karti/oda onizlemesiyle (RoomCard.tsx/RoomPreviewScreen.tsx)
  // AYNI kapak gorseli - canli videoyu bulanıklastirmak yerine (performansli
  // degil, hareket eden kareler bulanıklıkla bile sizabiliyor) sabit kapak
  // resmini bulanıklastiriyoruz.
  const adultCoverUrl = coverUrlForSource(room.playback.source);
  const [votedSkipAdult, setVotedSkipAdult] = useState(false);
  useEffect(() => {
    setVotedSkipAdult(false);
  }, [room.playback.source?.url]);
  function voteSkipAdult() {
    if (votedSkipAdult) return;
    socket.emit("room:voteSkipAdult", {}, (res: any) => {
      if (res?.ok) setVotedSkipAdult(true);
    });
  }

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const userId = data.user?.id;
      if (!userId) return;
      supabase
        .from("profiles")
        .select("default_reaction_emoji,hide_adult_content,default_auto_translate")
        .eq("id", userId)
        .maybeSingle()
        .then(({ data: profile }) => {
          if (profile?.default_reaction_emoji) setQuickReactionEmoji(profile.default_reaction_emoji);
          setMyHideAdultContent(profile?.hide_adult_content === true);
          if (profile?.default_auto_translate === true) setMyAutoTranslate(true);
        });
    });
  }, []);

  useEffect(() => {
    socket.emit("friends:list", {}, (res: any) => {
      if (res?.ok) {
        setFriendIds(new Set(res.friends.map((f: { userId: string }) => f.userId)));
        setFriends(res.friends);
      }
    });
  }, []);

  useEffect(() => {
    function handleRoomState(state: RoomState) {
      if (typeof state.serverNowMs === "number") clockRef.current.add(state.serverNowMs, Date.now());
      setRoom(state);
    }
    function handleChat(msg: ChatMessage) {
      setMessages((prev) => [...prev.slice(-199), msg]);
      // Sistem mesajlarini (katildi/kicked/vb.) altyazida gostermiyoruz,
      // sadece gercek kullanici mesajlarini.
      if (!msg.system) {
        setFullscreenCaption(msg);
        if (fullscreenCaptionTimerRef.current) clearTimeout(fullscreenCaptionTimerRef.current);
        fullscreenCaptionTimerRef.current = setTimeout(() => setFullscreenCaption(null), 4000);
      }
    }
    function handleMessageReaction({
      messageId,
      reactions,
    }: {
      messageId: string;
      reactions: { emoji: string; fromSocketId: string; fromName: string; fromAvatarUrl?: string | null }[];
    }) {
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, reactions } : m)));
    }
    // "Chat Mesajlarini Otomatik Cevir" - ceviri mesajdan birkac yuz ms sonra
    // ayri bir event'le gelir (bkz. server/src/index.ts chat:send), ilgili
    // mesaja id ile sonradan eklenir (bkz. ChatBubbleRow).
    function handleChatTranslation({ messageId, translations }: { messageId: string; translations: Record<string, string> }) {
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, translations } : m)));
    }
    function handleChatEdited({ messageId, text, editedAt }: { messageId: string; text: string; editedAt: number }) {
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, text, editedAt, translations: undefined } : m)));
    }
    function handleChatDeleted({ messageId }: { messageId: string }) {
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      setEditingMessage((cur) => (cur?.id === messageId ? null : cur));
    }
    function handleKicked() {
      showAlert(t("room.kickedTitle"), t("room.kickedBody"));
      onLeave();
    }
    // Ayni hesapla bu odaya baska bir cihazdan girildi - oda o cihaza gecti.
    function handleReplaced() {
      showAlert(t("room.replacedTitle"), t("room.replacedBody"));
      onLeave();
    }
    function handleTyping({ socketId, name, isTyping }: { socketId: string; name: string; isTyping: boolean }) {
      if (typingTimeoutsRef.current[socketId]) {
        clearTimeout(typingTimeoutsRef.current[socketId]);
        delete typingTimeoutsRef.current[socketId];
      }
      if (isTyping) {
        setTypingUsers((prev) => ({ ...prev, [socketId]: name }));
        typingTimeoutsRef.current[socketId] = setTimeout(() => {
          delete typingTimeoutsRef.current[socketId];
          setTypingUsers((prev) => {
            const { [socketId]: _removed, ...rest } = prev;
            return rest;
          });
        }, 5000);
      } else {
        setTypingUsers((prev) => {
          const { [socketId]: _removed, ...rest } = prev;
          return rest;
        });
      }
    }
    // Ankette oy verme/degistirme - digerlerinin (benim degil, bkz. votePoll
    // kendi oyunu zaten iyimser guncelliyor) oylarini da yansitir (bkz.
    // server/src/index.ts chat:votePoll).
    function handlePollVote({ messageId, votes }: { messageId: string; votes: number[] }) {
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, pollVotes: votes } : m)));
    }
    socket.on("room:state", handleRoomState);
    socket.on("room:chat", handleChat);
    socket.on("room:chatTranslation", handleChatTranslation);
    socket.on("room:chatEdited", handleChatEdited);
    socket.on("room:chatDeleted", handleChatDeleted);
    socket.on("room:messageReaction", handleMessageReaction);
    socket.on("room:pollVote", handlePollVote);
    socket.on("room:kicked", handleKicked);
    socket.on("room:replaced", handleReplaced);
    socket.on("room:typing", handleTyping);
    return () => {
      socket.off("room:state", handleRoomState);
      socket.off("room:chat", handleChat);
      socket.off("room:chatTranslation", handleChatTranslation);
      socket.off("room:chatEdited", handleChatEdited);
      socket.off("room:chatDeleted", handleChatDeleted);
      socket.off("room:messageReaction", handleMessageReaction);
      socket.off("room:pollVote", handlePollVote);
      socket.off("room:kicked", handleKicked);
      socket.off("room:replaced", handleReplaced);
      socket.off("room:typing", handleTyping);
      if (fullscreenCaptionTimerRef.current) clearTimeout(fullscreenCaptionTimerRef.current);
      Object.values(typingTimeoutsRef.current).forEach(clearTimeout);
      typingTimeoutsRef.current = {};
    };
  }, [t]);

  // Hassas senkron YouTube ve dogrudan video dosyalarinda kullanilir;
  // "external" (Netflix vb.) eski, daha gevsek duzeltmeyle calismaya devam eder.
  const preciseSync = usesPreciseSync(room.playback.source);
  // "Lider" modunda liderin oynaticisi olcudur; diger herkes (ve diger
  // modlarda lider de) odanin ortak saatine uyar.
  const hostIsClock = isHost && (room.playbackMode === "leader" || !preciseSync);

  // Oynaticiyi odanin olmasi gereken saniyesine getirir: kucuk farkta video
  // kesilmeden kisa sure biraz hizli/yavas oynar, buyuk farkta o saniyeye atlar.
  const syncTickRef = useRef<() => void>(() => {});
  syncTickRef.current = async () => {
    const current = roomRef.current;
    const pb = current.playback;
    // Sureli oylama = video bitti, sirada ne olacagi bekleniyor.
    if (!pb.source || current.buffering.anyoneBuffering || (current.poll && current.poll.deadlineMs != null)) return;
    if (Date.now() < holdSyncUntilRef.current) {
      // Atlama/yukleme sonrasi bekleme: sabit sureyi doldurmak yerine video
      // GERCEKTEN akmaya basladi mi diye sik sik bakilir (iki olcum arasinda
      // saniye, gecen sure kadar ilerlediyse akiyordur) - akiyorsa beklenmez.
      const probe = seekProbeRef.current;
      if (!probe || !pb.isPlaying) return;
      nextSyncDelayRef.current = 200;
      if (Date.now() - probe.startedAt < 400) return;
      let t: number | undefined;
      try {
        t = await playerRef.current?.getCurrentTime();
      } catch {
        return;
      }
      if (t === undefined) return;
      const at = Date.now();
      const elapsed = (at - probe.prevAt) / 1000;
      const flowing = probe.prevAt > 0 && elapsed >= 0.15 && elapsed < 1 && Math.abs(t - probe.prevT - elapsed * (pb.playbackRate || 1)) < 0.04;
      probe.prevT = t;
      probe.prevAt = at;
      if (!flowing) return;
      holdSyncUntilRef.current = 0;
    }
    seekProbeRef.current = null;
    // Oynat/duraklat durumu odayla ayni degilse once onu duzelt.
    if (playerPlayingRef.current !== null && playerPlayingRef.current !== pb.isPlaying) {
      suppressEmitUntilRef.current = Date.now() + 1200;
      if (pb.isPlaying) {
        // Video daha yeni baslatildi: akmaya baslayinca olculur (duran videoda
        // olcup duzeltmeye kalkmak bosa zaman kaybettiriyordu).
        playerRef.current?.play();
        nextSyncDelayRef.current = 250;
        return;
      }
      playerRef.current?.pause();
    }
    let actual: number | undefined;
    try {
      actual = await playerRef.current?.getCurrentTime();
    } catch {
      return;
    }
    if (actual === undefined) return;
    const expected = expectedPosition(pb, serverNow());
    // Videonun sonuna gelindiyse kovalamaya gerek yok.
    if (pb.durationSeconds && expected >= pb.durationSeconds - 1) return;
    if (measureSeekRef.current) {
      measureSeekRef.current = false;
      if (pb.isPlaying) seekLeadRef.current = nextSeekLead(seekLeadRef.current, actual - expected);
    }
    // Yakalama SIRASINDA her olcum oldugu gibi kullanilir (hedefi asmamak
    // icin); beklerken son 3 olcumun ortancasi (tek seferlik sicrama elenir).
    const rawDrift = actual - expected;
    // Belirgin farkta (0.1 sn ustu) beklemeden hemen harekete gecilir.
    const filtered = driftFilterRef.current.push(rawDrift);
    const drift = nudgingRef.current || !pb.isPlaying || Math.abs(rawDrift) > 0.1 ? rawDrift : filtered;
    lastDriftRef.current = rawDrift;
    const action = decideSync({
      actual: expected + drift,
      expected,
      isPlaying: pb.isPlaying,
      roomRate: pb.playbackRate || 1,
      nudging: nudgingRef.current,
      canNudge: true,
      // YouTube yalnizca 0.25'lik hiz adimlarini kabul eder.
      fineRate: pb.source.type !== "youtube",
      pulse: pb.source.type === "youtube",
      seekLead: seekLeadRef.current,
    });
    nextSyncDelayRef.current = action.recheckMs;
    if (action.kind === "seek") {
      suppressEmitUntilRef.current = Date.now() + 2500;
      holdSyncUntilRef.current = Date.now() + 2500;
      seekProbeRef.current = { startedAt: Date.now(), prevT: 0, prevAt: 0 };
      measureSeekRef.current = true;
      driftFilterRef.current.reset();
      if (nudgingRef.current) {
        nudgingRef.current = false;
        applyPlayerRate(pb.playbackRate || 1);
      }
      playerRef.current?.seekTo(action.to);
    } else if (action.kind === "pulse") {
      // Darbe bitene kadar yeni olcum yapilmaz; sonra temiz olcumle baslanir.
      driftFilterRef.current.reset();
      holdSyncUntilRef.current = Date.now() + action.recheckMs - 300;
      playerRef.current?.nudge(action.delta, action.roomRate, action.step);
    } else if (action.kind === "rate") {
      if (!action.nudging) driftFilterRef.current.reset();
      nudgingRef.current = action.nudging;
      if (lastAppliedRateRef.current !== action.rate) applyPlayerRate(action.rate);
    }
  };

  // Olcum araligi SABIT degil: beklerken saniyede bir, yakalarken farkin
  // kapanacagi ana gore (bkz. decideSync recheckMs) - boylece hedef asilmaz.
  useEffect(() => {
    if (!syncable || !preciseSync || hostIsClock) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const loop = async () => {
      if (stopped) return;
      nextSyncDelayRef.current = 1000;
      try {
        await syncTickRef.current();
      } catch {
        // bir olcum kacarsa sonraki tur yine calisir
      }
      if (!stopped) timer = setTimeout(loop, nextSyncDelayRef.current);
    };
    timer = setTimeout(loop, 1000);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      driftFilterRef.current.reset();
      if (nudgingRef.current) {
        nudgingRef.current = false;
        applyPlayerRate(roomRef.current.playback.playbackRate || 1);
      }
    };
  }, [syncable, preciseSync, hostIsClock]);

  // Sunucudan yeni bir oynatma durumu gelince (biri ileri/geri sardi vb.)
  // bir sonraki saniyeyi beklemeden hemen uygula.
  useEffect(() => {
    if (!syncable || !preciseSync || hostIsClock) return;
    syncTickRef.current();
  }, [room.playback.updatedAtMs, room.playback.positionSeconds, room.playback.isPlaying, syncable, preciseSync, hostIsClock]);

  // "external" kaynaklarda misafirler icin eski surukleme (drift) duzeltmesi.
  useEffect(() => {
    if (isHost || !syncable || preciseSync) return;
    const timer = setInterval(async () => {
      const current = roomRef.current;
      if (!current.playback.source || !current.playback.isPlaying || current.buffering.anyoneBuffering) return;
      const expected = expectedPosition(current.playback, serverNow());
      const actual = await playerRef.current?.getCurrentTime();
      if (actual !== undefined && Math.abs(actual - expected) > DRIFT_TOLERANCE_SECONDS) {
        playerRef.current?.seekTo(expected);
      }
    }, GUEST_RESYNC_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isHost, syncable, preciseSync]);

  // Olcu olan liderin kalp atisi: gercek konumunu bildirir. Her saniye kendi
  // konumunu odanin bildigi konumla karsilastirir; arada fark olusmussa
  // (orn. lider sardiktan sonra video bir an yuklendi) HEMEN bildirir,
  // yoksa seyrek (5 sn'de bir) bildirmekle yetinir.
  useEffect(() => {
    if (!hostIsClock || !syncable) return;
    let lastSentAt = 0;
    const timer = setInterval(async () => {
      const current = roomRef.current;
      if (!current.playback.source || !current.playback.isPlaying) return;
      let actual: number | undefined;
      try {
        actual = await playerRef.current?.getCurrentTime();
      } catch {
        return;
      }
      if (actual === undefined) return;
      // Bu arada duraklatildiysa bildirme (yoksa "oynuyor" diye geri acardi).
      if (playerPlayingRef.current === false || !roomRef.current.playback.isPlaying) return;
      const now = serverNow();
      const offBy = Math.abs(actual - expectedPosition(roomRef.current.playback, now));
      if (offBy < HOST_REPORT_DRIFT_SECONDS && Date.now() - lastSentAt < HOST_HEARTBEAT_INTERVAL_MS) return;
      lastSentAt = Date.now();
      // atMs: bu saniyenin OLCULDUGU an (sunucu saatiyle). Sunucu mesajin
      // yolda gecirdigi sureyi boylece hesaptan dusebilir.
      // Yalnizca KONUM bildirilir; oynat/duraklat durumuna dokunulmaz.
      socket.emit("playback:update", { positionSeconds: actual, atMs: now });
    }, 1000);
    return () => clearInterval(timer);
  }, [hostIsClock, syncable]);

  // Misafirlerde: sunucudan gelen yeni durumu yerel oynaticiya uygular.
  // "leader" modunda host bundan MUAF (kendi oynaticisi zaten otorite) -
  // ama playOnly/autoplay/vote modlarinda HERKES (host dahil) baskasinin
  // yaptigi oynat/duraklat/sec islemini uygulamak zorunda, aksi halde
  // host'un oynaticisi baskasinin durdurmasini hic gormez. Aktif bir oylama
  // varken (video bitmis, sirada ne olsun bekleniyor) eski videoyu tekrar
  // yuklemeye/oynatmaya calismiyoruz - biten videonun "isPlaying" durumu
  // dalgalanip host'un kendi oynaticisini sifirdan tekrar yukleyip onu
  // aninda tekrar "bitirmesine" (sonsuz playback:ended dongusune) yol acardi.
  const appliedSourceUrlRef = useRef<string | null>(null);
  useEffect(() => {
    const url = room.playback.source?.url ?? null;
    const hostIsAuthoritative = isHost && room.playbackMode === "leader";
    if (!syncable || room.poll) {
      appliedSourceUrlRef.current = url;
      return;
    }
    if (!url) return;
    if (appliedSourceUrlRef.current !== url) {
      appliedSourceUrlRef.current = url;
      // Host "leader" modundaysa selectSource() ZATEN dogrudan loadVideo
      // cagirmisti - ama o cagri, kaynak null'dan ilk videoya (veya bir
      // turden BASKA bir ture, orn. YouTube'dan Netflix'e) gecerken MediaPlayer
      // henuz DOGRU alt oynaticiyi (YouTubePlayer/DrmWebViewPlayer/HlsPlayer)
      // monte etmemisken calisiyordu - playerRef o anda hala ESKI (ya da hic
      // mevcut olmayan) oynaticiyi gosterdigi icin cagri sessizce hicbir sey
      // yapmiyordu (video hic acilmiyordu). Burada URL degisince HER ZAMAN
      // (host dahil) tekrar yukluyoruz - ayni videoyu iki kez yuklemek
      // zararsiz/idempotent, ama kacirilan ilk yuklemeyi guvenilir sekilde
      // telafi ediyor.
      // Yeni video: yuklenip toparlanana kadar senkron duzeltmesi bekler,
      // oynaticinin "basladim" bildirimi de sunucuya komut gibi gitmez.
      playerPlayingRef.current = null;
      nudgingRef.current = false;
      holdSyncUntilRef.current = Date.now() + 2500;
      seekProbeRef.current = { startedAt: Date.now(), prevT: 0, prevAt: 0 };
      if (!hostIsAuthoritative) suppressEmitUntilRef.current = Date.now() + 2500;
      playerRef.current?.loadVideo(url, hostIsAuthoritative ? 0 : expectedPosition(room.playback, serverNow()));
      if (!room.playback.isPlaying) playerRef.current?.pause();
      return;
    }
    // Ayni video, sadece oynat/duraklat durumu - host "leader" modundayken
    // kendi oynaticisi zaten otorite (bkz. yukaridaki yorum), burada AYRICA
    // play()/pause() cagirirsak henuz tamamlanmamis replaceAsync ile yarisip
    // "play() interrupted by pause()" hatasiyla videoyu kalici pause'da
    // birakir (goo.gl/LdLk22) - bu yuzden SADECE host degilken/leader
    // degilken senkronluyoruz.
    if (hostIsAuthoritative) return;
    suppressEmitUntilRef.current = Date.now() + 1200;
    if (room.playback.isPlaying && !room.buffering.anyoneBuffering) playerRef.current?.play();
    else playerRef.current?.pause();
  }, [room.playback.source?.url, room.playback.isPlaying, room.buffering.anyoneBuffering, room.playbackMode, isHost, room.poll, syncable]);

  const handleHostPlayerChange = useCallback(
    (playing: boolean, currentTime: number) => {
      playerPlayingRef.current = playing;
      if (!canControlTransport) return;
      // Uzaktan gelen komutu uygularken olusan degisiklik - yeni komut degil.
      if (Date.now() < suppressEmitUntilRef.current) return;
      const pb = roomRef.current.playback;
      const precise = usesPreciseSync(pb.source);
      // Oda zaten bu durumda ve bu saniyedeyse tekrar gondermeye gerek yok.
      if (precise && pb.isPlaying === playing && Math.abs(currentTime - expectedPosition(pb, serverNow())) < 1.5) return;
      // Kendi komutumuz sunucudan donene kadar senkron duzeltmesi karismasin.
      holdSyncUntilRef.current = Date.now() + 800;
      socket.emit("playback:update", { isPlaying: playing, positionSeconds: currentTime });
    },
    [canControlTransport]
  );

  const handleBuffering = useCallback((isBuffering: boolean) => {
    socket.emit("playback:buffering", { isBuffering });
  }, []);

  // SADECE "external" (DRM) kaynaklarda, SADECE host icin: uygulama ICI
  // WebView'de (bkz. DrmWebViewPlayer.tsx) baska bir basliga/sayfaya
  // gecilince yeni URL'i sunucuya "source" olarak bildiriyoruz - boylece
  // takipcilerin WebView'i de (syncable oldugu icin yukaridaki
  // appliedSourceUrlRef efekti otomatik loadVideo cagirir) ayni sayfaya
  // gider. Takipcinin KENDI WebView'inde dolasmasi ise odanin kaynagini
  // DEGISTIRMEMELI - bu yuzden isHost disinda hic bir sey yapmiyoruz.
  const handleDrmUrlChange = useCallback(
    (url: string, title?: string, cover?: string) => {
      if (!isHost || !room.playback.source) return;
      // AYNI icerik: Prime Video'da oynat'a basinca sayfanin adresi degisir
      // ama icerik aynidir (ayni kimlik). Bunu yeni video diye bildirmek
      // sohbete ikinci bir "secti" satiri dusuruyor ve oynatmayi basa
      // aliyordu - hicbir sey gonderilmez.
      const prevId = primeDetailId(room.playback.source.url);
      if (url === room.playback.source.url || (prevId && prevId === primeDetailId(url))) return;
      // Yeni sayfanin KENDI basligi video adidir; alinamazsa site adi yazilir
      // (onceki videonun adi yeni videoya kalmasin).
      const site = platformForUrl(url)?.label || bareDomain(url);
      // Prime Video'da icerik sayfasinin basligi ve kapagi da kullanilir.
      const titled = isVideoPageUrl(url) || !!primeDetailId(url);
      const label = (titled ? cleanPageTitle(title, site) : null) || site || room.playback.source.label;
      socket.emit("playback:update", {
        source: { type: "external", url, label, coverUrl: titled && cover ? cover : undefined },
        isPlaying: false,
        positionSeconds: 0,
      });
    },
    [isHost, room.playback.source]
  );

  // YouTube videoyu oynatamadiginda (kaldirilmis, gizli, baska sitelerde
  // oynatilmasi kapali vb.) her video icin BIR kez sebebini soyler.
  const playerErrorShownForRef = useRef<string | null>(null);
  const handlePlayerError = useCallback(
    (code: number) => {
      const url = roomRef.current.playback.source?.url ?? null;
      if (!url || playerErrorShownForRef.current === url) return;
      playerErrorShownForRef.current = url;
      const body =
        code === 101 || code === 150 || code === 153
          ? t("room.videoErrorEmbedBody")
          : code === 100
            ? t("room.videoErrorGoneBody")
            : t("room.videoErrorGenericBody");
      showAlert(t("room.videoErrorTitle"), body);
    },
    [t]
  );

  const lastDurationRef = useRef<number | null>(null);
  const handleDuration = useCallback(
    (seconds: number) => {
      if (!isHost || Math.round(seconds) === lastDurationRef.current) return;
      lastDurationRef.current = Math.round(seconds);
      socket.emit("playback:update", { durationSeconds: seconds });
    },
    [isHost]
  );

  // Sunucunun video onerisini/sira eklemeyi reddetme sebebini kullaniciya soyler.
  function showSourceError(error?: string) {
    if (error === "videoPlaying") showAlert(t("room.voteAfterVideoTitle"), t("room.voteAfterVideoBody"));
    else if (error === "pollFull") showAlert(t("room.pollFullTitle"), t("room.pollFullBody"));
    else if (error === "queueFull") showAlert(t("room.queueFullTitle"), t("room.queueFullBody"));
    else if (error === "tooFast") showAlert(t("room.tooFastTitle"), t("room.tooFastBody"));
  }

  // fromPanel: lider, oneri/secme ekranindaki bir karta dokundu (bilerek
  // secti) - o zaman dogrudan oynar. Platform ekranindan secilen video ise
  // (asagida) oynayan videoyu KESMEZ, oneri olarak secme ekranina duser.
  function selectSource(source: MediaSource, fromPanel = false) {
    // "Akis Durmaz"ta henuz HIC video oynamiyorsa (oda yeni acildi/mod yeni
    // degisti) kesilecek bir "akis" zaten YOK - bu durumda oy/oneri
    // mekanizmasina GIRMEDEN, ilk basilan video DOGRUDAN oynamaya baslar
    // (asagidaki varsayilan dal). Bir video OYNAMAYA basladiktan SONRAKI
    // secimler ise gercek birer oy/oneridir (bkz. asagisi).
    // "Herkes Oynatir"da da video oynarken yapilan secim bir oy/oneridir
    // (video bitince en cok oy alan oynar). "Lider" modunda uyelerin secimi
    // sadece oneridir - secme ekraninda gorunur, lider dokununca oynar.
    if (
      room.playbackMode === "vote" ||
      ((room.playbackMode === "autoplay" || room.playbackMode === "playOnly") && room.playback.source) ||
      // "Kurucu" modu da oylama gibi calisir (kullanici): uyenin secimi
      // yalnizca oneridir; kurucu/liderin secimi oydur, video bitince 10 sn
      // sayilir. Odada hic video yokken kurucu/liderin sectigi dogrudan oynar.
      (room.playbackMode === "leader" && (!canLead || Boolean(room.playback.source)))
    ) {
      // "Akis Durmaz"ta da AYNI oneri/oy mekanizmasi (bkz. server/src/
      // index.ts "room:proposeSource") - tek fark, SURESI YOK: video oynarken
      // toplanan oylar, video DOGAL olarak bitince (bkz. advancePastCurrentVideo)
      // hemen uygulanir, kimse oy vermemisse eski otomatik YouTube onerisine
      // duser - akis HICBIR ZAMAN "oylama bekleniyor" ekraniyla durmaz.
      socket.emit("room:proposeSource", { source }, (res?: { ok?: boolean; error?: string }) => showSourceError(res?.error));
      setPickerVisible(false);
      return;
    }
    if (room.playbackMode === "playOnly") {
      // Herkes ekleyebilir ama mevcut oynayani kesmez, siraya girer (bkz.
      // server/src/rooms.ts enqueueSource). Sunucudan room:state ile donen
      // yeni/degismeyen kaynagi yukardaki useEffect (satir ~344) zaten
      // yukleyip oynatacak - burada AYRICA loadVideo cagirmiyoruz.
      if (source.url) addToBlankPlaylist(source.url);
      socket.emit("room:enqueueSource", { source }, (res?: { ok?: boolean; error?: string }) => showSourceError(res?.error));
      return;
    }
    // "external" (Netflix/Disney+ vb.) icin de artik isPlaying true - host bu
    // kaynagi MediaPickerSheet icinde TEK BASINA gezinip GERCEKTEN bir seyi
    // oynatmaya basladiktan (bir <video> etiketi belirdikten) SONRA secmis
    // oluyor (bkz. MediaPickerSheet.tsx handleExternalVideoDetected), yani
    // oda acildiginda zaten oynatimin ortasindayiz.
    if (source.url) addToBlankPlaylist(source.url);
    socket.emit("playback:update", { source, isPlaying: true, positionSeconds: 0 });
    playerRef.current?.loadVideo(source.url, 0);
  }

  // Video dogal olarak bitince: "vote" modunda sunucu 10 saniyelik bir oylama
  // penceresi acar (asagidaki poll useEffect'i herkeste secim ekranini
  // otomatik acar); "playOnly" modunda sunucu kuyruktaki bir sonraki videoyu
  // otomatik oynatir (bkz. server/src/index.ts playback:ended, rooms.ts
  // advanceQueue); "autoplay" modunda (sadece YouTube kaynaklarda) sunucu
  // YouTube'un GERCEK ilgili video onerisine otomatik gecer (bkz.
  // youtubeRelated.ts) - hepsinde SADECE host'un oynaticisi tetikler.
  const handleEnded = useCallback(() => {
    // Prime gibi platformlarda bitisi sunucu kendi saatiyle bilemez; bolum
    // kimin telefonunda biterse o haber verir (sunucu ilkini kabul eder).
    const src = room.playback.source;
    if (!isHost && src?.type !== "external") return;
    if (room.playbackMode !== "autoplay" && room.poll?.deadlineMs != null) return;
    socket.emit("playback:ended", { url: src?.url });
  }, [isHost, room.playbackMode, room.poll, room.playback.source]);

  // Oylama yeni basladiginda (null -> dolu) HERKESTE secim ekranini otomatik
  // ac; oylama sonuclanip kapandiginda (dolu -> null) hala aciksa kapat.
  // Platform secme ekrani (Netflix/Disney+ logolari) DEGIL, dogrudan
  // Rave'deki gibi biten videonun "ilgili/alakali videolar" gorunumu acilsin
  // diye biten videonun YouTube id'sini de tasiyoruz.
  const [pollRelatedVideoId, setPollRelatedVideoId] = useState<string | null | undefined>(undefined);
  const hadPollRef = useRef(false);
  useEffect(() => {
    const hasPoll = Boolean(room.poll);
    if (hasPoll && !hadPollRef.current) {
      const endedSource = room.playback.source;
      if (endedSource?.url) {
        removeFromBlankPlaylist(endedSource.url);
        markMediaWatched(endedSource.url);
      }
      // Secim ekrani artik KENDILIGINDEN acilmiyor (kullanici istegi) -
      // isteyen buyutecle kendisi acar; acarsa ilgili videolar gorunur.
      setPollRelatedVideoId(endedSource?.type === "youtube" ? endedSource.url : null);
    } else if (!hasPoll && hadPollRef.current) {
      setPickerVisible(false);
      setPollRelatedVideoId(undefined);
    }
    hadPollRef.current = hasPoll;
  }, [room.poll]);

  function openMediaPicker() {
    if (!canPickMedia) {
      showAlert(t("room.hostOnlyPickTitle"), t("room.hostOnlyPickBody"));
      return;
    }
    setPickerOnPlaylist(false);
    setPickerVisible(true);
  }
  // "+" kutusundaki playlist kisayolu: ikona her basista secili playlist
  // bos -> muzik -> dizi/film -> bos diye doner (platform secme sayfasina
  // girmeden). Secim cihazda saklanir; medya secme ekrani acildiginda alttaki
  // playlist bolumu bu sekmede baslar. Ikona BASILI TUTUNCA ekran dogrudan
  // o playlistte acilir.
  const [quickPlaylistTab, setQuickPlaylistTab] = useState<PlaylistTab>("empty");
  const [pickerOnPlaylist, setPickerOnPlaylist] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(QUICK_PLAYLIST_TAB_KEY).then((v) => {
      if (v === "music" || v === "seriesFilm" || v === "empty") setQuickPlaylistTab(v);
    });
  }, []);
  function changeQuickPlaylistTab(tab: PlaylistTab) {
    setQuickPlaylistTab(tab);
    AsyncStorage.setItem(QUICK_PLAYLIST_TAB_KEY, tab).catch(() => {});
  }
  function cycleQuickPlaylistTab() {
    changeQuickPlaylistTab(quickPlaylistTab === "empty" ? "music" : quickPlaylistTab === "music" ? "seriesFilm" : "empty");
  }
  function openQuickPlaylist() {
    if (!canPickMedia) {
      showAlert(t("room.hostOnlyPickTitle"), t("room.hostOnlyPickBody"));
      return;
    }
    setPickerOnPlaylist(true);
    setPickerVisible(true);
  }

  /** Kalp: videoyu begenilenlere kaydeder / geri alir. "target" verilirse
   * sohbetteki o video kartinin videosu, verilmezse su an oynatilan video. */
  function toggleLike(target?: { url?: string; type?: string; coverUrl?: string | null }) {
    const url = target?.url || room.playback.source?.url;
    if (!url) return;
    const eventId = likedByUrl[url];
    if (eventId) {
      setLikedByUrl((m) => {
        const next = { ...m };
        delete next[url];
        return next;
      });
      socket.emit("room:unlike", { eventId, other: url !== room.playback.source?.url }, () => {});
      return;
    }
    socket.emit("room:like", target?.url && target.type ? { source: { url: target.url, type: target.type, coverUrl: target.coverUrl ?? null } } : {}, (res: any) => {
      if (res?.ok) setLikedByUrl((m) => ({ ...m, [url]: res.eventId }));
    });
  }

  // Video uzerine binen kontrollerin oynat/duraklat/±10sn butonlari - sadece
  // playerRef'i tetikliyor, GERCEK senkron zaten mevcut onStateChange
  // zincirinden (handleHostPlayerChange) geciyor, burada AYRICA emit
  // etmiyoruz (cift gonderim/yarisi onlenir).
  async function togglePlayPause() {
    if (!canControlTransport) return;
    const next = !room.playback.isPlaying;
    if (next) playerRef.current?.play();
    else playerRef.current?.pause();
    if (!preciseSync) return;
    // Komutu oynaticinin bildirimini beklemeden DOGRUDAN gonder - boylece
    // oynatici gec/hic bildirmese bile oda dogru duruma gecer.
    suppressEmitUntilRef.current = Date.now() + 1000;
    let actual: number | undefined;
    try {
      actual = await playerRef.current?.getCurrentTime();
    } catch {
      actual = undefined;
    }
    socket.emit("playback:update", { isPlaying: next, positionSeconds: actual ?? expectedPosition(room.playback, serverNow()) });
  }

  function seekTo(seconds: number) {
    if (!canControlTransport) return;
    const next = Math.max(0, seconds);
    // Kendi sarmamiz: oynaticinin bildirimi ikinci bir komut olarak gitmesin,
    // senkron duzeltmesi de oynatici toparlanana kadar beklesin.
    suppressEmitUntilRef.current = Date.now() + 1500;
    holdSyncUntilRef.current = Date.now() + 1500;
    playerRef.current?.seekTo(next);
    socket.emit("playback:update", { positionSeconds: next, isPlaying: room.playback.isPlaying });
  }

  async function skipBy(deltaSeconds: number) {
    if (!canControlTransport) return;
    const current = (await playerRef.current?.getCurrentTime()) ?? expectedPosition(room.playback, serverNow());
    seekTo(current + deltaSeconds);
  }

  // Ilerletme cubugundaki canli pozisyon - sunucu sadece degisiklik oldukca
  // (play/pause/seek, host kalp atisinda 5sn'de bir) gonderiyor, aradaki
  // sureyi "updatedAtMs'den bu yana gecen zaman" ile yerel olarak tahmin
  // ediyoruz (misafir surukleme duzeltmesindeki AYNI formul).
  // Canli pozisyon artik LiveNowPlayingBar'in ICINDE hesaplanir - burada
  // state olarak tutulunca oda ekraninin TAMAMI yarim saniyede bir yeniden
  // ciziliyor, suruklemeler/animasyonlar takiliyordu.

  // Tam ekrana girince telefon SAGA da SOLA da (hangisine cevrilirse) yatay
  // kalsin diye LANDSCAPE (tek bir yon degil) kilitliyoruz - cikinca dikeye
  // geri donuyor. Web'de (ve orientation API'si olmayan cihazlarda) sessizce
  // no-op gecer, catch ile yutulur - ekran zaten CSS ile yatay gibi davranacak.
  function toggleFullscreenVideo() {
    setFullscreenVideo((v) => {
      const next = !v;
      // Tam ekrana girince "+" kisa bir sure gorunur, sonra gizlenir.
      if (next) showFsPlus();
      if (next) ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
      else ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
      // Tam ekranda telefonun bildirim cubugu gizlenir, cikinca geri gelir.
      try {
        setStatusBarHidden(next, "fade");
      } catch {}
      // Android'de ekranin altindaki geri / ana ekran tuslari da gizlenir.
      if (Platform.OS === "android") {
        try {
          NavigationBar.setHidden(next);
        } catch {}
      }
      return next;
    });
  }

  // Oda ekranindan tam ekran acikken ayrilirsa (geri tusu, sohbetten cikis
  // vb.) telefon yatay kilitli kalmasin diye unmount'ta guvenlik agi.
  useEffect(() => {
    return () => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
      try {
        setStatusBarHidden(false, "fade");
        if (Platform.OS === "android") NavigationBar.setHidden(false);
      } catch {}
    };
  }, []);

  // Video Ayarlari sayfasindaki ("sağ üstteki çark") kisisel tercihler -
  // "videoyu gizle" yeni video gelince otomatik tekrar GOSTERILIR (yeni
  // videoyu kacirmayalim diye), kalite/altyazi tercihi KORUNUR ve yeni
  // oynatici orneginde (YouTube yeniden yuklenince, HLS replaceAsync
  // sonrasi) YENIDEN uygulanir - aksi halde her video degisiminde sifirlanirdi.
  useEffect(() => {
    setVideoHidden(false);
    // Yeni video - eskisinin altyazi/dublaj durumu gecerli degil, oynatici
    // kendi videosu icin GERCEK durumu tekrar bildirene kadar "yok" varsay.
    setSubtitlesAvailable(false);
    setDubTracks([]);
    setSelectedDubIndex(0);
    setVideoResolution(null);
  }, [room.playback.source?.url]);
  useEffect(() => {
    if (videoQuality !== "default") playerRef.current?.setQuality(videoQuality);
    if (subtitlesEnabled) playerRef.current?.setSubtitlesEnabled(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.playback.source?.url]);
  // Ayarlar > "Veri Tasarrufu" acikken video dusuk kalitede (360p) baslar -
  // kullanici Video Ayarlari'ndan bu video icin yine yukseltebilir (o zaman
  // secimi gecerli olur, bu efekt bir daha ezmez).
  useEffect(() => {
    let cancelled = false;
    isDataSaverEnabled().then((on) => {
      if (!cancelled && on) setVideoQualityState((q) => (q === "default" ? DATA_SAVER_QUALITY : q));
    });
    return () => {
      cancelled = true;
    };
  }, []);
  // Oynatici yeni videoyu yuklerken gelen kalite istegini kacirabiliyor -
  // "otomatik" disinda bir kalite seciliyken video degisince (ve secim
  // degisince) kisa araliklarla tekrar uyguluyoruz.
  useEffect(() => {
    if (videoQuality === "default") return;
    const timers = [1500, 5000].map((ms) => setTimeout(() => playerRef.current?.setQuality(videoQuality), ms));
    return () => timers.forEach(clearTimeout);
  }, [videoQuality, room.playback.source?.url]);

  // Oynatma hizi herkesin ekraninda AYNI olmali (kalite/altyazinin aksine) -
  // sunucudan gelen room.playback.playbackRate degistikce (lider degistirince
  // YA DA yeni bir video "normal" hizla basladiginda) HERKESIN oynaticisina
  // uygulanir, kisisel bir state TUTULMAZ.
  useEffect(() => {
    applyPlayerRate(room.playback.playbackRate);
  }, [room.playback.playbackRate, room.playback.source?.url]);

  // Hem dokunmatik butondan (Video Ayarlari) hem suruklemeden (asagidaki
  // iki PanResponder) ayni sekilde cagrilir - "next" yonune yumusak bir
  // sprinde "yapis"tirir (suruklerken parmagin biraktigi ARA deger neyse
  // oradan baslar, aniden siframadan tamamlar).
  function finishVideoDrag(hide: boolean) {
    setVideoHidden(hide);
    Animated.spring(videoCollapseAnim, { toValue: hide ? 0 : 1, useNativeDriver: false, bounciness: 4 }).start();
  }
  function toggleHideVideo() {
    finishVideoDrag(!videoHidden);
  }

  // PanResponder.create() SADECE ilk render'da calisir (useRef ile sabit
  // tutuluyor) - icindeki callback'ler videoHidden/videoNaturalHeight'in o
  // ANKI (hep ilk/stale) degerini "kapatir". Guncel degeri HER ZAMAN
  // gorebilmek icin (HlsPlayer.tsx'teki callbacksRef ile AYNI teknik) ref
  // uzerinden okuyoruz.
  const videoHiddenRef = useRef(videoHidden);
  videoHiddenRef.current = videoHidden;
  const videoNaturalHeightRef = useRef(videoNaturalHeight);
  videoNaturalHeightRef.current = videoNaturalHeight;

  // Kullanici: "üstlerinde kaydırmasını yapabildiğimiz hap" + "bu 2 boyutu
  // sürükleyerek değiştirebilmek için ya da kapatabilmek için" - kamera
  // sayfasinin (quickCameraOverlay) tepesindeki tutamac. EmojiKeyboardPanel'in
  // UC seviyeli surukleme'sinden FARKLI: burada AYRI bir "level" state'i YOK
  // - kamera sayfasinin boyutu zaten TEK KAYNAKTAN (videoHidden) turetiliyor
  // (bkz. quickCameraOverlay render'indaki height formulu), bu yuzden
  // tutamaci suruklemek sadece videoHidden'i DOGRUDAN degistiriyor
  // (finishVideoDrag - video'nun KENDI suruklemesiyle AYNI fonksiyon).
  // Video-gorunur boyutun da ALTINA (asagi yonde) fazla cekilirse kamera
  // sayfasi KAPANIR (setQuickCaptureActive(false)).
  const camShownHeight = Math.max(0, windowHeight - (topBarHeight + (videoNaturalHeight ?? 0)));
  const camHiddenHeight = Math.max(0, windowHeight - topBarHeight);
  const camShownHeightRef = useRef(camShownHeight);
  camShownHeightRef.current = camShownHeight;
  const camHiddenHeightRef = useRef(camHiddenHeight);
  camHiddenHeightRef.current = camHiddenHeight;
  const camDragStartHeightRef = useRef(0);
  const CAM_CLOSE_DRAG_PX = 80;
  // Kamera sayfasi suruklenirken parmagi takip eder (bkz. RoomAnchoredSheet).
  const camExtraY = useRef(new Animated.Value(0)).current;
  const finishVideoDragRef = useRef(finishVideoDrag);
  finishVideoDragRef.current = finishVideoDrag;
  function finishCamDrag(gesture: { dy: number }) {
    const current = camDragStartHeightRef.current - gesture.dy;
    const minH = camShownHeightRef.current;
    const maxH = camHiddenHeightRef.current;
    if (current < minH - CAM_CLOSE_DRAG_PX) {
      // Kutu parmagin biraktigi yerden asagi kayarak kapanir (birden kaybolmaz).
      Animated.timing(camExtraY, { toValue: minH, duration: 160, useNativeDriver: false }).start(() => {
        setQuickCaptureActive(false);
        camExtraY.setValue(0);
        finishVideoDragRef.current(false);
      });
      return;
    }
    Animated.timing(camExtraY, { toValue: 0, duration: 150, useNativeDriver: false }).start();
    finishVideoDrag(current >= (minH + maxH) / 2);
  }
  const camDragPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_evt, gesture) => Math.abs(gesture.dy) > 6,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        camDragStartHeightRef.current = videoHiddenRef.current ? camHiddenHeightRef.current : camShownHeightRef.current;
      },
      onPanResponderMove: (_evt, gesture) => {
        const current = camDragStartHeightRef.current - gesture.dy;
        const minH = camShownHeightRef.current;
        const maxH = camHiddenHeightRef.current;
        if (maxH > minH) videoCollapseAnim.setValue(Math.max(0, Math.min(1, (maxH - current) / (maxH - minH))));
        camExtraY.setValue(Math.max(0, minH - current));
      },
      onPanResponderRelease: (_evt, gesture) => finishCamDrag(gesture),
      onPanResponderTerminate: (_evt, gesture) => finishCamDrag(gesture),
    })
  ).current;

  // Kullanici: "ataç ikonuna basınca açılan kutuda bi değişiklik olmasın
  // ama ... 6 butonun açtığı sayfalarda böyle yarım ve tam açılabilir
  // sayfalar olsun" + "kamera sayfası gibi" - Galeri/Konum/Dosya-Müzik/
  // Anket/Kişi sayfalarinin hepsine AYNI RoomAnchoredSheet'i (kamera
  // sayfasindaki camDragPanResponder ile AYNI mantik) gecirmek icin TEK
  // bir prop nesnesi - her cagri sitesine tek tek topBarHeight/videoHidden/
  // videoNaturalHeight/finishVideoDrag yazmak yerine.
  const roomAnchor: RoomAnchor = { videoHidden, videoNaturalHeight, topBarHeight, onSetVideoHidden: finishVideoDrag, collapseAnim: videoCollapseAnim };

  // Video ACIKKEN, video alaninin KENDISINI yukari suruklemek onu kapatir -
  // cok az (<8px) ya da yatay agirlikli hareketler normal TIKLAMA olarak
  // (VideoControlsOverlay'in kontrollerini ac/kapa) gecsin diye sadece
  // belirgin, DIKEY agirlikli bir suruklemede devreye giriyor.
  // Oneriler paneli (video kutusunun ustunde): capraz kaydirmayla acilir/
  // kapanir; "Oda Oylasin" ve "Akis Durmaz" modlarinda calisir.
  const [pollPanelOpen, setPollPanelOpen] = useState(false);
  // Panel PARMAGI TAKIP EDEREK acilir/kapanir: pollOpenAnim 0 = kapali
  // (video tum alani kaplar), 1 = acik (video sol ustteki kutuda). Surukleme
  // sirasinda deger parmagin gittigi yol kadar degisir; birakinca en yakin
  // uca oturur.
  const [pollDragging, setPollDragging] = useState(false);
  const pollOpenAnim = useRef(new Animated.Value(0)).current;
  const pollPanelOpenRef = useRef(false);
  pollPanelOpenRef.current = pollPanelOpen;
  const pollDragSpanRef = useRef(140);
  const pollLastMoveAtRef = useRef(0);
  const pollDragEndedAtRef = useRef(0);
  function settlePollPanel(open: boolean) {
    Animated.timing(pollOpenAnim, { toValue: open ? 1 : 0, duration: 180, useNativeDriver: false }).start(() => {
      setPollPanelOpen(open);
      setPollDragging(false);
    });
  }
  const videoGestureKindRef = useRef<"hide" | "poll">("hide");
  const pollSwipeEnabledRef = useRef(false);
  // Secme ekrani TUM modlarda acilabilir.
  pollSwipeEnabledRef.current = true;
  const hideVideoPanResponder = useRef(
    PanResponder.create({
      // CAPTURE fazinda (cocuklardan ONCE) sorulur - video uzerindeki
      // VideoControlsOverlay'in kendi TouchableOpacity'si aksi halde normal
      // (capture olmayan) surumde dokunusu hemen kendine alip bu PanResponder'in
      // hic devreye girmesine izin vermiyordu.
      onMoveShouldSetPanResponderCapture: (_evt, g) => {
        if (videoHiddenRef.current) return false;
        const ax = Math.abs(g.dx);
        const ay = Math.abs(g.dy);
        // CAPRAZ kaydirma (sag alttan sol uste = oneriler acilir, tersi =
        // kapanir). Duz yukari kaydirmayla (videoyu kapatir) KARISMASIN diye
        // ikisi egime gore ayrilir: capraz = yatay ve dikey hareket birbirine
        // yakin (dikey/yatay orani 0.5-1.4) VE ikisi ayni yonde; duz yukari =
        // dikey hareket yatayin en az 1.5 kati.
        if (pollSwipeEnabledRef.current && ax > 12 && ay > 10 && ay >= ax * 0.5 && ay <= ax * 1.4 && g.dx * g.dy > 0) {
          // Kapaliyken sadece ACMA yonu (sol uste), acikken sadece KAPAMA yonu (sag alta).
          if (pollPanelOpenRef.current ? g.dx < 0 : g.dx > 0) return false;
          videoGestureKindRef.current = "poll";
          setPollDragging(true);
          return true;
        }
        // Videoyu gizleme artik videonun USTUNDEN yapilmaz: yalnizca videonun
        // altindaki haptan (bkz. showVideoPanResponder). Boylece videoya
        // dokunmak/kaydirmak videoyu yanlislikla kapatmaz.
        return false;
      },
      onPanResponderMove: (_evt, g) => {
        if (videoGestureKindRef.current === "poll") {
          const travelled = Math.max(0, Math.min(1, Math.abs(g.dx + g.dy) / 2 / pollDragSpanRef.current));
          pollOpenAnim.setValue(pollPanelOpenRef.current ? 1 - travelled : travelled);
          pollLastMoveAtRef.current = Date.now();
          return;
        }
        const h = videoNaturalHeightRef.current;
        if (!h) return;
        const upward = Math.min(0, g.dy); // asagi suruklemeyi yoksay, sadece yukari
        videoCollapseAnim.setValue(Math.max(0, Math.min(1, 1 + upward / h)));
      },
      onPanResponderRelease: (_evt, g) => {
        if (videoGestureKindRef.current === "poll") {
          // Yolun %35'ini gectiyse ya da hizli savurduysa hareket tamamlanir,
          // yoksa eski haline doner.
          pollDragEndedAtRef.current = Date.now();
          const travelled = Math.abs(g.dx + g.dy) / 2 / pollDragSpanRef.current;
          // Parmak durup SONRA birakildiysa eski hiz sayilmaz (savurma degil).
          const fast = Date.now() - pollLastMoveAtRef.current < 80 && Math.abs(g.vx) + Math.abs(g.vy) > 1.0;
          const done = travelled > 0.35 || fast;
          settlePollPanel(pollPanelOpenRef.current ? !done : done);
          return;
        }
        const h = videoNaturalHeightRef.current;
        if (!h) return;
        const passedThreshold = -g.dy > h * 0.25 || g.vy < -0.6;
        finishVideoDrag(passedThreshold);
      },
      onPanResponderTerminate: () => {
        if (videoGestureKindRef.current === "poll") {
          settlePollPanel(pollPanelOpenRef.current);
          return;
        }
        finishVideoDrag(videoHiddenRef.current);
      },
    })
  ).current;

  // Video gizliyken ust barin hemen altinda duran tutamac: dokununca ya da
  // asagi cekince video geri acilir (cekerken video parmagi takip eder).
  // Videonun altindaki hap: video ACIKKEN yukari cekince gizler, GIZLIYKEN
  // asagi cekince (ya da dokununca) geri acar. Video parmagi takip eder.
  const handleDragFromHiddenRef = useRef(false);
  const [videoHandleDragging, setVideoHandleDragging] = useState(false);
  // Hap birakilinca: gizlenecekse normal yol; acik kalacaksa video tam
  // boyuna kayarak doner ve ANCAK ondan sonra boy yeniden serbest birakilir.
  const endHandleDragRef = useRef((_hide: boolean) => {});
  endHandleDragRef.current = (hide: boolean) => {
    if (hide) {
      finishVideoDrag(true);
      setVideoHandleDragging(false);
      return;
    }
    setVideoHidden(false);
    Animated.spring(videoCollapseAnim, { toValue: 1, useNativeDriver: false, bounciness: 4 }).start(() => setVideoHandleDragging(false));
  };
  const showVideoPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        handleDragFromHiddenRef.current = videoHiddenRef.current;
        if (!videoHiddenRef.current) {
          // Acik videonun boyu normalde serbesttir; hap tutulunca boy
          // surukleme degerine baglanir ki video parmagi takip etsin.
          videoCollapseAnim.setValue(1);
          setVideoHandleDragging(true);
        }
      },
      onPanResponderMove: (_evt, g) => {
        const h = videoNaturalHeightRef.current;
        if (!h) return;
        const base = handleDragFromHiddenRef.current ? 0 : 1;
        videoCollapseAnim.setValue(Math.max(0, Math.min(1, base + g.dy / h)));
      },
      onPanResponderRelease: (_evt, g) => {
        const h = videoNaturalHeightRef.current || 1;
        if (handleDragFromHiddenRef.current) {
          const tapped = Math.abs(g.dy) < 6 && Math.abs(g.dx) < 6;
          finishVideoDrag(!(tapped || g.dy > h * 0.2 || g.vy > 0.5));
          return;
        }
        // Acikken: yeterince yukari cekildiyse (ya da hizli itildiyse) gizle.
        endHandleDragRef.current(-g.dy > h * 0.2 || g.vy < -0.5);
      },
      onPanResponderTerminate: () => endHandleDragRef.current(handleDragFromHiddenRef.current),
    })
  ).current;

  // Hiz herkes icin AYNI olmali. YouTube'un kendi carkindan degistirilirse:
  // lider degistirdiyse odaya yayilir, baskasi degistirdiyse oda hizina
  // geri alinir (yoksa o kisi surekli one kacip geri sarilirdi).
  function handlePlayerRateChange(rate: number) {
    if (!Number.isFinite(rate) || rate <= 0) return;
    const now = Date.now();
    const roomRate = room.playback.playbackRate || 1;
    if (Math.abs(rate - roomRate) < 0.01) return;
    if (appliedRatesRef.current.some((r) => now - r.at < 3000 && Math.abs(r.rate - rate) < 0.01)) return;
    if (isHost) {
      socket.emit("playback:setRate", { rate }, () => {});
    } else {
      applyPlayerRate(roomRate);
    }
  }

  // YouTube oynaticisinin icindeki onerilerden bir videoya dokunuldu:
  // YouTube uygulamasina gitmek yerine, platform seciminden secilmis gibi
  // islenir (moda gore oy/oneri ya da dogrudan oynatma - bkz. selectSource).
  // Oynaticidaki YouTube logosu / video adi / kanal baglantisi: YouTube
  // uygulamasina gitmek yerine uygulama ICI YouTube (platform secme ekrani).
  //  - kanal baglantisi  -> o kanalin sayfasi
  //  - video adi / YouTube tusu -> oynayan video onerilir/oylanir
  //    (ikisi de ayni adrese gider, bkz. handleOpenYouTubeUrl)
  const [pickerYouTubeUrl, setPickerYouTubeUrl] = useState<string | null>(null);
  // Ekran hangi yoldan kapanirsa kapansin bir sonraki acilis normal baslasin.
  useEffect(() => {
    if (!pickerVisible) setPickerYouTubeUrl(null);
  }, [pickerVisible]);
  function handleOpenYouTubeUrl(url: string) {
    // Oynaticidaki baglantilar (logo, video adi, kanal) DEGISTIRILMEDEN,
    // kendi adresleriyle LUNA'nin icindeki tarayicida acilir - bir
    // tarayicida gomulu videonun baglantisina basinca YouTube sayfasinin
    // ayni tarayicida acilmasi gibi. Baglanti baska bir yere cevrilmez,
    // kapatilmaz (YouTube'un kurali bunu yasakliyor).
    // KURAL (kullanici): LUNA'nin tarayicisi sadece video SECMEK icindir,
    // icinde video OYNAMAZ - secilen video hep odaya aktarilir.
    // Oynaticida bir VIDEOYA giden her baglanti (video adi da, "YouTube'da
    // izle" tusu da - gercek oynaticida olculdu: ikisi de ayni
    // watch?v=...&time_continue=... adresine gidiyor) tarayicida video
    // sayfasi ACMAZ; o video tarayicidan secilmis gibi odaya aktarilir
    // (oylama/oneri). Video dogrudan oynatilacak durumdaysa (zaten oynuyor)
    // bastan baslatilmaz, hicbir sey olmaz. Kanal baglantisi kanal sayfasini
    // acar; oradan secilen video yine odaya gider.
    const linkedVideoId = url.match(/[?&]v=([a-zA-Z0-9_-]{11})/)?.[1] ?? url.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/)?.[1] ?? null;
    if (linkedVideoId) {
      const isProposal =
        room.playbackMode === "vote" ||
        ((room.playbackMode === "autoplay" || room.playbackMode === "playOnly") && !!room.playback.source) ||
        (room.playbackMode === "leader" && !isHost);
      if (isProposal || linkedVideoId !== room.playback.source?.url) handlePickOtherYouTubeVideo(linkedVideoId);
      return;
    }
    if (fullscreenVideo) toggleFullscreenVideo();
    setPickerYouTubeUrl(url);
    setPickerVisible(true);
  }

  const pickingOtherRef = useRef<string | null>(null);
  async function handlePickOtherYouTubeVideo(videoId: string) {
    if (pickingOtherRef.current === videoId) return;
    pickingOtherRef.current = videoId;
    try {
      const [meta, durationSeconds] = await Promise.all([fetchYouTubeMeta(videoId), fetchYouTubeDuration(videoId)]);
      selectSource({
        type: "youtube",
        url: videoId,
        label: meta.title || t("mediaPicker.youtubeFallbackTitle"),
        channelName: meta.channelName || undefined,
        durationSeconds: durationSeconds ?? undefined,
      });
      // Onerinin eklendigi gorulsun diye secme ekrani acilir (tam ekranda degil).
      if (!fullscreenVideo && !(room.playbackMode === "leader" && isHost)) setPollPanelOpen(true);
    } finally {
      setTimeout(() => {
        if (pickingOtherRef.current === videoId) pickingOtherRef.current = null;
      }, 1500);
    }
  }

  function changePlaybackRate(rate: number) {
    if (!isHost) return;
    socket.emit("playback:setRate", { rate }, () => {});
  }
  function changeVideoQuality(quality: string) {
    setVideoQualityState(quality);
    playerRef.current?.setQuality(quality);
  }
  function toggleSubtitles() {
    setSubtitlesEnabled((v) => {
      const next = !v;
      playerRef.current?.setSubtitlesEnabled(next);
      return next;
    });
  }
  function changeDubTrack(index: number) {
    setSelectedDubIndex(index);
    playerRef.current?.setDubTrack(index);
  }

  // "Sıradakine gec" / "Onceki video" - "Liderin Secimi" modunda SADECE
  // lidere ozel (dogrudan, oylamasiz), DIGER butun modlarda (vote/sadece
  // oynat/otomatik oynat) artik HERKESE acik bir COGUNLUK OYU: kim hangi
  // yone basarsa o yone 1 oy ekler (zit yone verilmis onceki oyu iptal
  // eder), katilimcilarin yarisindan FAZLASI ayni yonde birikince sunucu
  // gercekten o eylemi uygular (bkz. server/src/rooms.ts voteSkipToNext/
  // voteGoToPrevious, index.ts "room:voteSkipNext"/"room:voteGoToPrevious").
  // Video degisince kendi oyum sifirlaniyor (yeni video icin yeniden
  // oylanabilsin diye). Butonlar ARTIK HER MODDA HERKESE GORUNUR -
  // "Liderin Secimi" modunda lider DISINDAKILER icin sadece soluk/
  // dokunulamaz kalir (gorunmez OLMAZ, bkz. VideoControlsOverlay canSkip).
  const canSkip = room.playbackMode !== "leader" || isHost;
  const [skipVoteDirection, setSkipVoteDirection] = useState<"next" | "previous" | null>(null);
  useEffect(() => {
    setSkipVoteDirection(null);
  }, [room.playback.source?.url]);

  // "Ileri" (sıradaki video) butonu ARTIK HER MODDA ayni temel isi
  // yapiyor: su an oynayan videoyu BITIRIR. "Liderin Secimi" modunda bu
  // dogrudan bir eylem (oylamasiz, sadece lider) - ESKIDEN burada
  // openMediaPicker() cagrilip platform secme ekrani aciliyordu, bu da
  // basinca video hic bitmeden (kullanici secimi iptal ederse HICBIR SEY
  // degismeden) kullaniciyi tam ekran bir secim akisina sokuyordu. Simdi
  // video dogrudan "Henuz bir medya secilmedi" durumuna duser (bkz.
  // MediaPlayer.tsx), yeni video secimi ayri bir adim (arama ikonu/"video
  // secme ekrani" - bkz. bir sonraki gorev). Diger modlarda (vote/
  // playOnly/autoplay) degisiklik yok - zaten bir COGUNLUK OYU ve oy
  // gecince advancePastCurrentVideo videoyu ayni sekilde bitiriyor.
  function skipToNext() {
    if (room.playbackMode === "leader") {
      if (!canLead) return;
      socket.emit("playback:update", { source: null, isPlaying: false, positionSeconds: 0 });
      return;
    }
    if (skipVoteDirection === "next") return; // zaten bu yone oy verdim
    socket.emit("room:voteSkipNext", {}, (res: any) => {
      if (res?.ok) setSkipVoteDirection("next");
    });
  }

  function goToPreviousVideo() {
    if (room.playbackMode === "leader") {
      if (!canLead || !room.hasPreviousVideo) return;
      socket.emit("room:previousVideo", {}, () => {});
      return;
    }
    if (!room.hasPreviousVideo || skipVoteDirection === "previous") return;
    socket.emit("room:voteGoToPrevious", {}, (res: any) => {
      if (res?.ok) setSkipVoteDirection("previous");
    });
  }

  // Davet et ekraninda (FriendsScreen inviteMode) isaretlenip "Davet At"a
  // basilan arkadaslara, zaten var olan ama eskiden hic client'tan
  // cagrilmayan "room:invite" uc noktasiyla tek tek davet gonderir.
  function sendRoomInvites(userIds: string[]) {
    if (userIds.length === 0) return;
    let remaining = userIds.length;
    let failed = 0;
    userIds.forEach((toUserId) => {
      socket.emit("room:invite", { toUserId }, (res: any) => {
        if (!res?.ok) failed++;
        remaining--;
        if (remaining === 0) {
          setInviteFriendsVisible(false);
          showAlert(
            failed === 0 ? t("room.inviteSentTitle") : t("room.inviteSentPartialTitle"),
            failed === 0
              ? t("room.inviteSentBody", { count: userIds.length })
              : t("room.inviteSentPartialBody", { sent: userIds.length - failed, count: userIds.length })
          );
        }
      });
    });
  }

  // "+" kutusundaki kagit ucak: Davet Et ekraninda gorunen UC listedeki
  // (arkadaslar, son zamanlarda ayni odada olunanlar, gelen istekler) herkese
  // tek seferde davet atar. Once kac kisi oldugunu soyleyen bir onay karti
  // cikar; "Bir daha gosterme" isaretlenip onaylanirsa sonraki basislarda
  // kart cikmadan dogrudan gonderilir. Odada zaten olanlar atlanir.
  const [inviteAllIds, setInviteAllIds] = useState<string[] | null>(null);
  const [inviteAllDontShow, setInviteAllDontShow] = useState(false);
  const inviteAllSkipConfirmRef = useRef(false);
  const inviteAllLoadingRef = useRef(false);
  useEffect(() => {
    AsyncStorage.getItem(INVITE_ALL_SKIP_CONFIRM_KEY).then((v) => {
      inviteAllSkipConfirmRef.current = v === "1";
    });
  }, []);
  function inviteEveryone() {
    if (inviteAllLoadingRef.current) return;
    inviteAllLoadingRef.current = true;
    socket.emit("friends:list", {}, (res: any) => {
      inviteAllLoadingRef.current = false;
      const inRoom = new Set(room.participants.map((p) => p.userId).filter(Boolean));
      const ids = new Set<string>();
      if (res?.ok) {
        for (const list of [res.friends, res.recentRoommates, res.incoming]) {
          for (const u of (list || []) as { userId?: string }[]) {
            if (u?.userId && !inRoom.has(u.userId)) ids.add(u.userId);
          }
        }
      }
      if (ids.size === 0) {
        showAlert(t("room.inviteAllNobodyTitle"), t("room.inviteAllNobodyBody"));
        return;
      }
      if (inviteAllSkipConfirmRef.current) {
        sendRoomInvites(Array.from(ids));
        return;
      }
      setInviteAllDontShow(false);
      setInviteAllIds(Array.from(ids));
    });
  }
  function confirmInviteEveryone() {
    if (!inviteAllIds) return;
    if (inviteAllDontShow) {
      inviteAllSkipConfirmRef.current = true;
      AsyncStorage.setItem(INVITE_ALL_SKIP_CONFIRM_KEY, "1").catch(() => {});
    }
    sendRoomInvites(inviteAllIds);
    setInviteAllIds(null);
  }


  // "Yakindakiler" (150 km) secilirse once telefonun konumu sunucuya
  // bildirilmeli - konumu kapali/izin vermeyen biri Yakindakiler odasi acamaz.
  async function changePrivacy(privacy: PrivacyLevel) {
    const showLocationAlert = () => showAlert(t("room.nearbyLocationTitle"), t("room.nearbyLocationBody"));
    if (privacy === "nearby" && !(await shareNearbyLocation(true))) return showLocationAlert();
    socket.emit("room:settings", { privacy }, (res: any) => {
      if (res?.error === "locationRequired") showLocationAlert();
    });
  }

  function changePlaybackMode(playbackMode: PlaybackMode) {
    if (!isHost) {
      showAlert(t("room.hostOnlyModeTitle"), t("room.hostOnlyModeBody"));
      return;
    }
    socket.emit("room:settings", { playbackMode }, () => {});
  }

  function toggleAutoTranslate(enabled: boolean) {
    setMyAutoTranslate(enabled);
  }

  function toggleAdult(isAdult: boolean) {
    socket.emit("room:settings", { isAdult }, () => {});
  }

  // Ayarlar panelindeki kisisel "Yetiskin Icerigini Gizle" kisayolu -
  // ProfileScreen.tsx'teki ile AYNI tercih, sadece buradan (odadan
  // cikmadan) da degistirilebilsin diye - yerel state'i hemen guncelleyip
  // video blurunu (adultBlurActive) aninda yansitir, sunucuya/Supabase'e
  // kaydetmeyi ise profile:hideAdultContent zaten yapiyor.
  function toggleMyHideAdultContent(enabled: boolean) {
    setMyHideAdultContent(enabled);
    socket.emit("profile:hideAdultContent", { enabled }, () => {});
  }

  function handleVoiceVolumeChange(v: number) {
    setVoiceVolume(v);
    voice.setRemoteVolume(v);
  }

  function handleVideoVolumeChange(v: number) {
    setVideoVolume(v);
    playerRef.current?.setVolume(v);
  }

  // Ayarlar > Oda Ayarlari'nda sectigim ses seviyeleri odaya girerken
  // baslangic degeri olur (bkz. utils/roomDefaults.ts) - oda icinde yine
  // degistirilebilir, o degisiklik SADECE bu oda icin gecerlidir.
  useEffect(() => {
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    getDefaultVolumes().then(({ voice, video }) => {
      if (cancelled) return;
      if (voice !== 1) handleVoiceVolumeChange(voice);
      if (video !== 1) {
        handleVideoVolumeChange(video);
        // Oynatici odaya girerken henuz hazir olmayabilir - hazir olunca da
        // ayni ses uygulansin diye iki kez daha deniyoruz.
        timers.push(setTimeout(() => playerRef.current?.setVolume(video), 1500));
        timers.push(setTimeout(() => playerRef.current?.setVolume(video), 5000));
      }
    });
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, []);

  // Yeni bir video yuklendiginde oynatici kendi varsayilan sesiyle (tam ses)
  // basliyor - kullanicinin secmis oldugu video sesini HER yeni kaynakta
  // tekrar uyguluyoruz.
  useEffect(() => {
    playerRef.current?.setVolume(videoVolume);
  }, [room.playback.source?.url]);

  function castVote(proposalId: string) {
    // "Kurucu" modunda yalnizca kurucu ve liderler oy verir.
    if (room.playbackMode === "leader" && !canLead) return;
    socket.emit("room:vote", { proposalId }, () => {});
  }
  // Secme ekraninda bir platform onerisine dokunuldu: moda gore oneri/oy
  // olarak gonderilir ya da (lider / oynayan video yokken) dogrudan oynar.
  function pickPollSuggestion(source: MediaSource) {
    selectSource(source, true);
  }

  // Ust cubugun ortasi: normalde LUNA logosu. Sureli oylama surerken yerine
  // geri sayim, odada biri mikrofonunu acinca yerine mikrofonu acik
  // olanlarin profil resimleri gelir - gecisler TopBarFlipSwap'te.
  // "Akis Durmaz"da da video bitince 10 sn'lik secme suresi var (geri sayim gorunur).
  const pollActive = usePollActive(room.poll ? room.poll.deadlineMs : null);
  // Oneriler paneli video kutusunu kapliyor mu (geri sayim suruyor YA DA
  // kullanici capraz kaydirip acti) - aciksa video kontrolleri gizlenir.
  // YouTube disi platformda (Prime vb.) herkes KENDI hesabiyla gordugu
  // icerikleri gorur; platforma giris yapmamis kiside bu liste bostur ve
  // odanin (YouTube) onerileri gosterilir.
  const myRelated = useMyRelated(room.playback.source?.type === "external" ? room.playback.source.url : null);
  const pollSuggestions = useMemo<MediaSource[]>(
    () => (myRelated.length > 0 ? myRelated.map((r) => ({ type: "external" as const, url: r.url, label: r.label, coverUrl: r.coverUrl })) : room.suggestions ?? []),
    [myRelated, room.suggestions]
  );
  // Kullanici: video bittikten sonra (ya da oynayan video yokken) gosterilecek
  // oneri varsa secme ekrani BUTUN modlarda ACIK KALIR - 10 sn'lik geri sayim
  // kimse secmeden bitse bile kapanmaz, "Henuz bir medya secilmedi" kutusu
  // yerine oneriler gorunur.
  const pollEndedOpen =
    (room.poll?.proposals.length ?? 0) + pollSuggestions.length > 0 &&
    (!room.playback.source || Boolean(room.videoEnded));
  const pollPanelShown = (pollActive || pollEndedOpen || pollPanelOpen || pollDragging) && !videoHidden && !fullscreenVideo;
  // "Lider" modunda kutulara sadece lider dokunabilir (dokununca oynar).
  const pollCanChoose = room.playbackMode !== "leader" || canLead;
  // Panel video OYNARKEN acildiysa (geri sayim yok, bir video var) oynayan
  // video izgaranin sol ustteki kutusunda oynamaya devam eder.
  const pollLiveSlot = pollPanelShown && !pollActive && !pollEndedOpen && Boolean(room.playback.source);
  const pollScrollX = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!pollLiveSlot) pollScrollX.setValue(0);
  }, [pollLiveSlot, pollScrollX]);
  // Parmagin capraz gitmesi gereken yol: kutunun yaklasik yarisi.
  const pollBoxW = estimatedVideoWidth;
  const pollBoxH = Math.round((estimatedVideoWidth * 9) / 16);
  pollDragSpanRef.current = Math.max(80, (pollBoxW + pollBoxH) / 4);
  const voicePeople = useMemo<VoicePerson[]>(() => {
    const myId = socket.id;
    const list: VoicePerson[] = [];
    for (const p of room.participants) {
      const isMe = p.socketId === myId;
      // Baskalarinin mikrofonu: sunucunun odadaki herkese yaptigi yayin
      // (roomMics) - biz sesli sohbete girmemis olsak da gelir.
      const micOn = isMe ? voice.connected && !voice.muted : Boolean(voice.roomMics[p.socketId] || voice.remoteMicOn[p.socketId]);
      // Mikrofonu kapali olan (kendimiz dahil) ust cubukta GORUNMEZ: sesimi
      // kapatinca fotografim kalkar, kimse konusmuyorsa LUNA logosu geri gelir
      // (onceden kendi fotografim soluk halde kaliyordu).
      if (!micOn) continue;
      list.push({
        id: p.socketId,
        name: p.name,
        avatarUrl: p.avatarUrl,
        level: micOn ? voice.speakingLevels[p.socketId] ?? voice.roomLevels[p.socketId] ?? 0 : 0,
        micOff: !micOn,
      });
    }
    return list;
  }, [voice.connected, voice.muted, voice.remoteMicOn, voice.roomMics, voice.speakingLevels, voice.roomLevels, room.participants]);
  // Oda kurulum suresi (ilk 10 sn, bkz. server rooms.ts ROOM_SETUP_MS): SADECE
  // kurucuda ust cubukta geri sayim doner ve sohbetin ustunde hizli ayar
  // kartlari cikar; bu surede oda Kesif'te kimseye gorunmez. Bitis ani sunucu
  // saatinden telefonun saatine cevrilir (oda acilirken bir kez).
  const [setupDeadline] = useState<number | null>(() =>
    room.setupEndsAtMs && room.serverNowMs && room.setupEndsAtMs > room.serverNowMs ? Date.now() + (room.setupEndsAtMs - room.serverNowMs) : null
  );
  // Kurulum arayuzu (ustteki geri sayim, iki kutu, "+"nin kenara cekilmesi)
  // odaya girdikten 1 sn SONRA baslar (kullanici): oda acilis gecisi bitmis
  // olur, animasyonlarin hepsi bastan sona gorunur.
  const [setupUiReady, setSetupUiReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSetupUiReady(true), 1000);
    return () => clearTimeout(timer);
  }, []);
  const setupActive = usePollActive(setupDeadline) && isHost && setupUiReady;
  // Seritler silinirken (animasyon surerken) de ekranda kalsin diye.
  const [setupLeaving, setSetupLeaving] = useState(false);
  // Kurulum kutulari gorunurken "+" kenara kuculur, kutular gidince geri gelir.
  const setupCardsShown = setupActive || setupLeaving;
  useEffect(() => {
    setQuickEdgeRef.current(setupCardsShown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setupCardsShown]);
  useEffect(() => {
    if (setupActive) setSetupLeaving(true);
  }, [setupActive]);
  const topBarCenterKey = voicePeople.length > 0 ? "voice" : setupActive ? "setup" : pollActive && room.poll ? "clock" : "logo";

  function removePendingImage(id: string) {
    setPendingImages((prev) => prev.filter((img) => img.id !== id));
  }

  // "chat-media" bucket'ina gonderen kullanicinin KENDI klasorune (avatars/
  // gallery ile ayni desen, bkz. 0015_chat_media.sql) TEK TEK yukler, her
  // birinin public URL'i ayri bir "chat:sendImage" ile odadaki herkese
  // iletilir. "+18 icerik" isareti artik BURADA elle belirlenmiyor - sunucu
  // fotografi indirip nsfwjs ile kendisi siniflandiriyor (bkz.
  // server/src/nsfwDetector.ts).
  // Fotograflari SIRAYLA yukleyip gonderir - her biri icin sunucunun
  // yayinlamayi BITIRDIGINE dair ack'ini bekliyoruz (bkz. server/src/index.ts
  // chat:sendImage) ki hem fotograflar birbirleri arasinda dogru sirada
  // gorunsun, hem de ayni anda yazilmis bir metin varsa (bkz.
  // sendPendingImagesAndText) o metin fotograflardan SONRA cikabilsin.
  // Basari/basarisizlik donduruyor ki metin, fotograflar BASARIYLA
  // gonderilmeden gonderilmesin.
  // --- Fotograf gonderme (WhatsApp duzeni) ---------------------------------
  // "Gonder"e basilir basilmaz fotograf sohbete DUSER (cihazdaki dosyadan),
  // kosesinde yukleme isareti doner. Yukleme arka planda yapilir; bitince
  // sunucudan gelen gercek mesaj yerini alir. Yuklenemezse fotograf
  // KAYBOLMAZ: kendiliginden 3 kez yeniden denenir, yine olmazsa balonda
  // "yeniden dene" isareti kalir, dokununca tekrar dener.
  const localUploadsRef = useRef(new Map<string, { uri: string; viewOnce?: boolean; onceSeconds?: number }>());

  function setLocalUploadState(localId: string, state: "uploading" | "failed") {
    setMessages((prev) => prev.map((m) => (m.localId === localId ? { ...m, uploadState: state } : m)));
  }

  // Yukleme ortak yoldan yapilir (bkz. utils/chatImageUpload.ts).
  async function uploadLocalImage(localId: string): Promise<string> {
    const job = localUploadsRef.current.get(localId);
    if (!job) throw new Error("no-job");
    return uploadChatImage(job.uri, (f) => setMsgUploadProgress(localId, f), localId);
  }

  // Yuklenen fotografi sohbete yollar ve cihazdaki gecici balonu kaldirir.
  async function finishLocalImage(localId: string, upload: Promise<string>) {
    try {
      const mediaUrl = await upload;
      const job = localUploadsRef.current.get(localId);
      if (!job) return; // iptal edildi
      const viewOnce = job?.viewOnce;
      const res: any = await new Promise((resolve) => socket.emit("chat:sendImage", { mediaUrl: withOnceSeconds(mediaUrl, job?.onceSeconds), viewOnce: viewOnce || undefined }, resolve));
      if (res && res.ok === false) throw new Error(res.error || "send-failed");
      localUploadsRef.current.delete(localId);
      setMessages((prev) => prev.filter((m) => m.localId !== localId));
    } catch {
      setLocalUploadState(localId, "failed");
    }
  }

  function retryLocalImage(localId: string) {
    if (!localUploadsRef.current.has(localId)) return;
    setLocalUploadState(localId, "uploading");
    finishLocalImage(localId, uploadLocalImage(localId));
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
        localUploadsRef.current.delete(localId);
        setMessages((prev) => prev.filter((m) => m.localId !== localId));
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
      setMessages((prev) => prev.filter((m) => m.localId !== localId));
    } catch {
      setMessages((prev) => prev.map((m) => (m.localId === localId ? { ...m, uploadState: "failed" as const } : m)));
    }
  }
  function sendLocal(fields: Record<string, unknown>, uri: string, ext: string, contentType: string, event: string, payload: Record<string, unknown>) {
    const localId = `local-${Date.now()}-${randomFileToken()}`;
    let mediaUrl: string | null = null;
    localJobsRef.current.set(localId, async () => {
      if (!mediaUrl) mediaUrl = await uploadChatFile(uri, ext, contentType, (f) => setMsgUploadProgress(localId, f), localId);
      if (isUploadCancelled(localId)) throw new Error("upload_cancelled");
      const res: any = await new Promise((resolve) => socket.emit(event, { mediaUrl, ...payload }, resolve));
      if (!res?.ok) throw new Error(res?.error || "send-failed");
      return res.message;
    });
    setMessages((prev) => [...prev, { localId, uploadState: "uploading", system: false, from: "", fromSocketId: socket.id, fromUserId: myUserId, text: "", ts: Date.now(), mediaUrl: uri, ...fields } as (typeof prev)[number]]);
    setTimeout(() => chatListRef.current?.scrollToEnd({ animated: false }), 60);
    setTimeout(() => chatListRef.current?.scrollToEnd({ animated: true }), 350);
    return runLocalJob(localId);
  }
  function retryLocalAny(localId: string) {
    if (localUploadsRef.current.has(localId)) return retryLocalImage(localId);
    if (!localJobsRef.current.has(localId)) return;
    setMessages((prev) => prev.map((m) => (m.localId === localId ? { ...m, uploadState: "uploading" as const } : m)));
    runLocalJob(localId);
  }
  retryLocalUpload = retryLocalAny;

  // Onizleme penceresinden (SendMediaSheet) "gonder"e basilinca cagrilir.
  // Pencere HEMEN kapanir. Mesaj kutusunda yazi varsa hemen gonderilir;
  // onizlemedeki "aciklama" fotograflardan sonra ayri bir yazi olarak duser
  // (odada fotografin kendi aciklama alani yok).
  async function sendPendingImagesAndText(caption?: string, viewOnce?: boolean, onceSeconds?: number) {
    const images = pendingImages;
    setPendingImages([]);
    sendChat();
    if (images.length === 0) return;
    const now = Date.now();
    const ids = images.map((img, i) => `local-${now}-${i}-${randomFileToken()}`);
    images.forEach((img, i) => localUploadsRef.current.set(ids[i], { uri: img.uri, viewOnce, onceSeconds }));
    setMessages((prev) => [
      ...prev,
      ...images.map(
        (img, i): ChatMessage => ({
          localId: ids[i],
          uploadState: "uploading",
          system: false,
          from: "",
          fromSocketId: socket.id,
          text: "📷 Fotoğraf",
          mediaUrl: img.uri,
          viewOnce: viewOnce || undefined,
          ts: now + i,
        })
      ),
    ]);
    // Yeni dusen fotograf gorunsun: onizleme kapanirken liste olcumu
    // gecikebildigi icin en alta kaydirma acikca (iki kez) yapilir.
    setTimeout(() => chatListRef.current?.scrollToEnd({ animated: false }), 60);
    setTimeout(() => chatListRef.current?.scrollToEnd({ animated: true }), 350);
    // Yuklemeler AYNI ANDA baslar; sohbete secildikleri sirayla dusurulur.
    const uploads = ids.map((id) => uploadLocalImage(id));
    uploads.forEach((p) => p.catch(() => {}));
    for (let i = 0; i < ids.length; i++) await finishLocalImage(ids[i], uploads[i]);
    const extra = caption?.trim();
    if (extra) socket.emit("chat:send", { text: extra, replyTo: null }, () => {});
  }

  // Oda haritasi - react-native-maps YERINE WebView+Leaflet kullaniyoruz
  // (bkz. RoomMapSheet.tsx) ki Expo Go'da native kod derlemeden calissin.
  // "Konumu Gizle" ACIKSA (varsayilan) GPS hic istenmez/gonderilmez - sadece
  // kapatip paylasmayi SECENLERIN konumu digerlerine gorunur.
  async function showMap() {
    const hidden = await isHideLocationEnabled();
    if (!hidden) {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.granted) {
        try {
          const pos = await Location.getCurrentPositionAsync({});
          socket.emit("room:location", { lat: pos.coords.latitude, lng: pos.coords.longitude });
        } catch {
          // Konum alinamadi (orn. cihazda GPS kapali) - sessizce yok say,
          // harita yine de digerlerinin konumuyla acilir.
        }
      }
    }
    setMapVisible(true);
  }

  // Sesli mesaj: mikrofon tusuna DOKUNUNCA kayit baslar; cubukta sure,
  // cop (iptal) ve gonder tusu gorunur. Kayit bitince ses modu geri alinir
  // (video/arama sesi etkilenmesin).
  // isMeteringEnabled: kilitli kayit cubugundaki canli ses dalgasi icin
  // gercek mikrofon seviyesi (ozel mesajdaki AYNI yontem).
  const voiceRecorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const VOICE_WAVE_BARS = 40;
  const voiceWaveRef = useRef<number[]>([]);
  const voiceWaveTickRef = useRef(-1);
  // Eklenen toplam ornek sayisi - dalga akici kaysin diye (bkz. LiveRecordWave).
  const voiceWaveSeqRef = useRef(0);
  // Duraklat -> dinle -> devam et (bkz. hooks/useVoiceSegments.ts).
  const voiceSeg = useVoiceSegments(voiceRecorder);
  const recordingPaused = voiceSeg.paused;
  // "Bir kez dinlenir" anahtari (kilitli kayit cubugunun sag ustunde).
  const [voiceOnceView, setVoiceOnceView] = useState(false);
  const voiceRecorderState = useAudioRecorderState(voiceRecorder, 200);
  const [voiceRecording, setVoiceRecording] = useState(false);
  // Ozel mesajdaki AYNI davranis: mikrofona BASILI TUTUNCA kayit baslar,
  // birakinca gonderilir; YUKARI kaydirinca kayit kilitlenir (parmak
  // kalksa da surer), SOLA kaydirinca iptal olur.
  const [recordingLocked, setRecordingLocked] = useState(false);
  const recordLockedRef = useRef(false);
  const micHeldRef = useRef(false);
  const recordDragX = useRef(new Animated.Value(0)).current;
  const recordDragY = useRef(new Animated.Value(0)).current;
  async function startVoiceRecording() {
    if (me?.chatBanned || voiceRecording) return;
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        showAlert(t("dm.permissionRequiredTitle"), t("dm.micPermissionRequiredBody"));
        return;
      }
      Keyboard.dismiss();
      setAttachSheetVisible(false);
      setEmojiPanelVisible(false);
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await voiceRecorder.prepareToRecordAsync();
      // Hazirlik surerken parmak kalktiysa (kisa dokunus) kayda baslama.
      if (!micHeldRef.current && !recordLockedRef.current) {
        setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
        return;
      }
      voiceRecorder.record();
      voiceWaveRef.current = [];
      voiceWaveSeqRef.current = 0;
      voiceWaveTickRef.current = -1;
      voiceSeg.begin();
      setVoiceOnceView(false);
      setVoiceRecording(true);
    } catch {
      setVoiceRecording(false);
    }
  }
  function endVoiceUi() {
    recordLockedRef.current = false;
    setRecordingLocked(false);
    setVoiceRecording(false);
    setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
  }
  async function stopVoiceRecorder() {
    await voiceSeg.cancel();
    endVoiceUi();
  }
  // Kilitli kayitta ara ver / devam et.
  function pauseResumeVoice() {
    if (voiceSeg.paused) void voiceSeg.resume();
    else void voiceSeg.pause(voiceRecorderState.durationMillis);
  }
  async function sendVoiceRecording() {
    const viewOnce = voiceOnceView;
    // Duraklatilip devam edilmis kayitta parcalar tek dosyada birlesir.
    const parts = await voiceSeg.finish(voiceRecorderState.durationMillis);
    endVoiceUi();
    if (parts.reduce((sum, part) => sum + part.durationMs, 0) < 500) return;
    for (const part of parts) {
      void sendLocal({ kind: "voice", text: "🎤 Sesli mesaj", durationMs: part.durationMs, viewOnce: viewOnce || undefined }, part.uri, "m4a", "audio/m4a", "chat:sendVoice", { durationMs: part.durationMs, viewOnce: viewOnce || undefined });
    }
  }
  // PanResponder ilk cizimdeki fonksiyonlari gorur; guncellerini ref'ten cagirir.
  const voiceFnsRef = useRef({ start: startVoiceRecording, send: sendVoiceRecording, cancel: stopVoiceRecorder });
  voiceFnsRef.current = { start: startVoiceRecording, send: sendVoiceRecording, cancel: stopVoiceRecorder };
  const VOICE_LOCK_DRAG = 70;
  const VOICE_CANCEL_DRAG = 90;
  const micPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        if (Platform.OS === "web" && typeof document !== "undefined") (document.body.style as any).userSelect = "none";
        micHeldRef.current = true;
        recordLockedRef.current = false;
        recordDragX.setValue(0);
        recordDragY.setValue(0);
        voiceFnsRef.current.start();
      },
      onPanResponderMove: (_evt, g) => {
        if (recordLockedRef.current) return;
        recordDragX.setValue(Math.min(0, g.dx));
        recordDragY.setValue(Math.min(0, g.dy));
        if (-g.dy > VOICE_LOCK_DRAG) {
          recordLockedRef.current = true;
          setRecordingLocked(true);
          Animated.spring(recordDragX, { toValue: 0, useNativeDriver: true }).start();
          Animated.spring(recordDragY, { toValue: 0, useNativeDriver: true }).start();
        }
      },
      onPanResponderRelease: (_evt, g) => {
        if (Platform.OS === "web" && typeof document !== "undefined") (document.body.style as any).userSelect = "";
        micHeldRef.current = false;
        if (recordLockedRef.current) return;
        Animated.spring(recordDragX, { toValue: 0, useNativeDriver: true }).start();
        Animated.spring(recordDragY, { toValue: 0, useNativeDriver: true }).start();
        if (-g.dx > VOICE_CANCEL_DRAG) voiceFnsRef.current.cancel();
        else voiceFnsRef.current.send();
      },
      onPanResponderTerminate: () => {
        if (Platform.OS === "web" && typeof document !== "undefined") (document.body.style as any).userSelect = "";
        micHeldRef.current = false;
        Animated.spring(recordDragX, { toValue: 0, useNativeDriver: true }).start();
        Animated.spring(recordDragY, { toValue: 0, useNativeDriver: true }).start();
        if (!recordLockedRef.current) voiceFnsRef.current.cancel();
      },
    })
  ).current;
  const recordCancelHintOpacity = recordDragX.interpolate({ inputRange: [-VOICE_CANCEL_DRAG, -10, 0], outputRange: [0, 1, 1], extrapolate: "clamp" });
  const voiceShownMs = voiceSeg.totalMs(voiceRecorderState.durationMillis);
  const voiceTimeLabel = `${Math.floor(voiceShownMs / 60000)}:${String(Math.floor((voiceShownMs % 60000) / 1000)).padStart(2, "0")}`;
  const voiceHolding = voiceRecording && !recordingLocked;
  if (voiceRecording && voiceRecorderState.durationMillis !== voiceWaveTickRef.current) {
    voiceWaveTickRef.current = voiceRecorderState.durationMillis;
    const db = typeof voiceRecorderState.metering === "number" ? voiceRecorderState.metering : -60;
    voiceWaveRef.current = [...voiceWaveRef.current, Math.max(0, Math.min(1, (db + 60) / 60))].slice(-RECORD_WAVE_KEEP);
    voiceWaveSeqRef.current += 1;
  }
  const voiceWaveHeights = Array.from({ length: VOICE_WAVE_BARS }, (_, i) => {
    const idx = voiceWaveRef.current.length - VOICE_WAVE_BARS + i;
    return 4 + (idx >= 0 ? voiceWaveRef.current[idx] : 0) * 14;
  });

  const activeMentionQuery = voiceRecording ? null : mentionQuery(chatInput);
  const mentionCandidates: MentionCandidate[] =
    activeMentionQuery === null
      ? []
      : room.participants
          .filter((p) => p.socketId !== socket.id && !!p.handle)
          .filter((p) => {
            const q = activeMentionQuery.toLowerCase();
            return !q || p.handle!.toLowerCase().startsWith(q) || p.name.toLowerCase().includes(q);
          })
          .slice(0, 20)
          .map((p) => ({ userId: p.socketId, name: p.name, handle: p.handle ?? null, avatarUrl: p.avatarUrl ?? null }));
  function pickMention(candidate: MentionCandidate) {
    if (!candidate.handle) return;
    const next = applyMention(chatInput, candidate.handle);
    setChatInput(next);
    notifyTyping(next);
  }

  function sendChat() {
    if (!chatInput.trim()) return;
    if (editingMessage) {
      const target = editingMessage;
      const text = chatInput.trim();
      setEditingMessage(null);
      setChatInput("");
      stopTyping();
      if (text === target.text || !target.id) return;
      socket.emit("chat:edit", { messageId: target.id, text }, (res: any) => {
        if (!res?.ok) showAlert(t("chat.editFailedTitle"), res?.error === "too_late" ? t("chat.editTooLate") : t("room.chatSendFailedBody"));
      });
      return;
    }
    socket.emit("chat:send", { text: chatInput, replyTo: replyingTo }, (res: any) => {
      if (res && !res.ok) showAlert(t("dm.sendFailedTitle"), res.error || t("room.chatSendFailedBody"));
    });
    setChatInput("");
    setReplyingTo(null);
    stopTyping();
  }

  // Mesaj kutusuna her karakter yazildiginda cagrilir - "yaziyor" durumunu
  // SPAM ETMEDEN (her tus vurusunda degil, sadece bos->dolu gecisinde) bir
  // kere bildirir, 3sn sessizlik sonrasinda (ya da kutu bosalinca) otomatik
  // "durdu" sinyali gonderir - bkz. server/src/index.ts "chat:typing".
  function notifyTyping(text: string) {
    const hasText = text.trim().length > 0;
    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    if (!hasText) {
      stopTyping();
      return;
    }
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      socket.emit("chat:typing", { isTyping: true });
    }
    typingStopTimerRef.current = setTimeout(stopTyping, 3000);
  }

  function stopTyping() {
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      socket.emit("chat:typing", { isTyping: false });
    }
  }

  // Kullanici: "Mesaj gönderdiğimiz altbar grup mesajındakinin birebir
  // aynısı olsun ama sesli mesaj gönderme özelliği olmasın" -
  // GroupChatScreen.tsx'teki AYNI composer handler'lari (sesli mesaj kaydi
  // HARIC), server/src/index.ts'teki yeni chat:send* olaylarina baglaniyor.
  // Oda mesajlari hicbir yerde kalici SAKLANMADIGI icin GroupChatScreen'in
  // aksine "res.message" ile elle setMessages YAPILMIYOR - sunucu zaten
  // "room:chat" ile HERKESE (gonderen dahil) yayinliyor, yukaridaki
  // handleChat listener'i bunu otomatik mesaj listesine ekliyor.
  function insertEmoji(emoji: string) {
    setChatInput((prev) => prev + emoji);
  }

  function openContactPicker() {
    setAttachSheetVisible(false);
    setContactPickerVisible(true);
  }
  function sendContacts(userIds: string[]) {
    if (!userIds.length) return;
    setContactPickerVisible(false);
    userIds.forEach((sharedUserId) => {
      socket.emit("chat:sendContact", { sharedUserId }, (res: any) => {
        if (!res?.ok) showAlert(t("dm.sendFailedTitle"), res?.error || t("dm.genericSendErrorBody"));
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
      socket.emit("chat:sendPoll", { question, options, optionImages: hasImages ? uploadedImages : undefined }, (res: any) => {
        if (res?.ok) setPollComposerVisible(false);
        else showAlert(t("dm.sendFailedTitle"), res?.error || t("dm.genericSendErrorBody"));
      });
    } catch (err: any) {
      showAlert(t("dm.sendFailedTitle"), err?.message || t("dm.genericSendErrorBody"));
    } finally {
      setSendingPoll(false);
    }
  }
  function votePoll(messageId: string, optionIndex: number) {
    const target = messages.find((m) => m.id === messageId);
    const optionsCount = target?.pollOptions?.length ?? 0;
    if (!optionsCount) return;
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
    socket.emit("chat:votePoll", { messageId, optionIndex, optionsCount }, () => {});
  }

  function openLocationPicker() {
    setAttachSheetVisible(false);
    setLocationPickerVisible(true);
  }
  function handleLocationPickerConfirm(loc: PickedLocation) {
    setLocationPickerVisible(false);
    socket.emit("chat:sendLocation", { latitude: loc.latitude, longitude: loc.longitude }, (res: any) => {
      if (!res?.ok) showAlert(t("dm.sendFailedTitle"), res?.error || t("dm.genericSendErrorBody"));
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
      void sendLocal({ kind: "file", ...info }, asset.uri, ext, asset.mimeType || "application/octet-stream", "chat:sendFile", info);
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
      void sendLocal({ kind: "music", ...info }, asset.uri, ext, asset.mimeType || "application/octet-stream", "chat:sendMusic", info);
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
    
    // Onizleme HEMEN kapanir; dosya sohbete duser, yukleme arkada surer.
    setFilePreviewVisible(false);
    setPendingFiles([]);
    setFileCaption("");
    const ext = asset.name.split(".").pop()?.toLowerCase() || "bin";
    const info = { fileName: asset.name, fileSize: asset.size, mimeType: asset.mimeType };
    void sendLocal({ kind: isMusic ? "music" : "file", ...info }, asset.uri, ext, asset.mimeType || "application/octet-stream", isMusic ? "chat:sendMusic" : "chat:sendFile", { ...info });
  }

  function sendSticker(stickerId: string | null, mediaUrl: string | null) {
    setEmojiPanelVisible(false);
    socket.emit("chat:sendSticker", { stickerId: stickerId ?? undefined, mediaUrl: mediaUrl ?? undefined }, (res: any) => {
      if (!res?.ok) showAlert(t("dm.sendFailedTitle"), res?.error || t("dm.genericSendErrorBody"));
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
    if (images.length) setPendingImages((prev) => [...prev, ...images.map((a) => ({ id: `${Date.now()}-${Math.random()}`, uri: a.uri }))]);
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
    if (images.length) setPendingImages((prev) => [...prev, ...images.map((a) => ({ id: `${Date.now()}-${Math.random()}`, uri: a.uri }))]);
    if (videos.length) setVideoQueue((prev) => [...prev, ...videos.map((a) => ({ uri: a.uri, mimeType: a.mimeType }))]);
  }

  async function sendPickedVideo(uri: string, mimeType: string | null | undefined, caption: string, viewOnce?: boolean) {
    if (!myUserId) return;
    setUploadingVideo(true);
    setVideoUploadProgress(0);
    try {
      // Onizleme HEMEN kapanir; video sohbete duser, yukleme arkada surer.
      const ext = uri.split(".").pop()?.toLowerCase().split("?")[0] || "mp4";
      const contentType = mimeType || (ext === "mov" ? "video/quicktime" : "video/mp4");
      void sendLocal({ kind: "video", text: caption || "", viewOnce: viewOnce || undefined }, uri, ext, contentType, "chat:sendVideo", { caption: caption || undefined, viewOnce: viewOnce || undefined });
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
          setPendingImages((prev) => [...prev, { id: `${Date.now()}-${Math.random()}`, uri: photo.uri }]);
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

  function startReply(item: ChatMessage, quickText?: string) {
    if (typeof quickText !== "string" && editingMessage) {
      setEditingMessage(null);
      setChatInput("");
    }
    // Kullanici: "grupta üstte isim altta emojisiz mesaj çıkıyordu bazılarında
    // ikon oluyordu" - ReplyPreviewContent (GroupChatScreen.tsx'teki AYNI
    // bilesen) kind/mediaUrl/stickerId olmadan sadece duz metne doner, bu
    // yuzden hangi turden yanitlandigi burada da yakalanip tasiniyor. Room'da
    // duz fotografin (item.kind yok, sadece mediaUrl var) ayri bir "kind"
    // etiketi yok - ReplyPreviewContent'in kucuk resim/ikon secebilmesi icin
    // burada "photo" olarak tamamlaniyor.
    const kind: DMReply["kind"] =
      item.kind === "video" ||
      item.kind === "location" ||
      item.kind === "file" ||
      item.kind === "contact" ||
      item.kind === "poll" ||
      item.kind === "music" ||
      item.kind === "sticker"
        ? item.kind
        : item.mediaUrl
          ? "photo"
          : undefined;
    const reply = {
      text: item.text,
      fromName: isMyMessage(item) ? t("dm.you") : item.from || "?",
      kind,
      // Tek seferlik icerigin kucuk resmi cevap kartinda GORUNMESIN.
      mediaUrl: item.viewOnce ? null : item.mediaUrl ?? null,
      viewOnce: item.viewOnce || undefined,
      stickerId: item.stickerId ?? null,
    };
    // Fotograf izleme ekranindaki yanit kutusundan gelen metin: mesaj
    // cubuguna ugramadan DOGRUDAN bu mesaja yanit olarak gonderilir.
    if (typeof quickText === "string" && quickText.trim()) {
      socket.emit("chat:send", { text: quickText.trim(), replyTo: reply }, (res: any) => {
        if (res && !res.ok) showAlert(t("dm.sendFailedTitle"), res.error || t("room.chatSendFailedBody"));
      });
      return;
    }
    setReplyingTo(reply);
  }

  function sendReaction(emoji: string) {
    reactionsRef.current?.sendReaction(emoji);
  }

  // Sohbette bir mesaja CIFT TIKLAYINCA Ayarlar'da secilen hizli tepki
  // emojisini gonderir (ayni emojiyle ikinci cift-tik sunucu tarafinda
  // geri alinir, bkz. server/src/index.ts message:react).
  function reactToMessage(item: ChatMessage) {
    if (!item.id) return;
    socket.emit("message:react", { messageId: item.id, emoji: quickReactionEmoji });
  }

  // Tepki kutusundaki bir emojiye DOKUNUNCA o emojiyle tepki verir - zaten o
  // emojiyle tepki vermissek sunucu geri ceker (bkz. ReactionBox,
  // server/src/index.ts message:react - ayni emoji = toggle).
  function reactToMessageWithEmoji(item: ChatMessage, emoji: string) {
    if (!item.id) return;
    socket.emit("message:react", { messageId: item.id, emoji });
  }

  // Mesaja BASILI TUTUNCA acilan kart (Rave'deki gibi) - bkz.
  // MessageOptionsSheet.tsx / ChatBubbleRow onLongPressMessage.
  const [optionsMessage, setOptionsMessage] = useState<ChatMessage | null>(null);

  function openMessageOptions(item: ChatMessage) {
    setOptionsMessage(item);
  }
  function closeMessageOptions() {
    setOptionsMessage(null);
  }
  async function copyOptionsMessage() {
    if (optionsMessage) await Clipboard.setStringAsync(optionsMessage.text);
    closeMessageOptions();
  }
  function replyToOptionsMessage() {
    if (optionsMessage) startReply(optionsMessage);
    closeMessageOptions();
  }
  // Yalnizca kendi mesajim: duz yazi ise ilk 15 dakika duzenlenebilir.
  // Mesaj benim mi: baglanti yenilenince socket.id degistigi icin hesapla da bakilir.
  function isMyMessage(m: { fromSocketId?: string; fromUserId?: string | null }): boolean {
    return m.fromSocketId === socket.id || (!!myUserId && m.fromUserId === myUserId);
  }
  const optionsMessageIsMine = !!optionsMessage?.id && isMyMessage(optionsMessage);
  const optionsMessageEditable =
    optionsMessageIsMine && !optionsMessage!.kind && !optionsMessage!.mediaUrl && !!optionsMessage!.text && Date.now() - optionsMessage!.ts < 15 * 60 * 1000;
  function editOptionsMessage() {
    if (optionsMessage) {
      setReplyingTo(null);
      setEditingMessage(optionsMessage);
      setChatInput(optionsMessage.text);
    }
    closeMessageOptions();
  }
  // Odadaki bir mesaji kisilere / gruplara iletme. Oda mesaji, ozel mesaj
  // iletmesinin bekledigi bicime cevrilir (bkz. server "dm:forwardMessage").
  // Tek seferlik mesajlar iletilmez. Anket oylari tasinmaz (0 oyla baslar).
  const [forwardRoomMessage, setForwardRoomMessage] = useState<ChatMessage | null>(null);
  const optionsMessageForwardable =
    !!optionsMessage &&
    !optionsMessage.system &&
    !optionsMessage.viewOnce &&
    !optionsMessage.uploadState;
  function forwardOptionsMessage() {
    if (optionsMessage) setForwardRoomMessage(optionsMessage);
    closeMessageOptions();
  }
  function sendRoomForward(ids: string[]) {
    const m = forwardRoomMessage;
    setForwardRoomMessage(null);
    if (!m || ids.length === 0) return;
    const { userIds, groupIds } = splitForwardTargets(ids);
    const kind = m.kind ? m.kind : m.mediaUrl ? "photo" : "text";
    const message = {
      kind,
      text: m.text,
      mediaUrl: m.mediaUrl ?? null,
      durationMs: m.durationMs ?? null,
      latitude: m.latitude ?? null,
      longitude: m.longitude ?? null,
      fileName: m.fileName ?? null,
      fileSize: m.fileSize ?? null,
      mimeType: m.mimeType ?? null,
      isAdult: m.isAdult === true,
      stickerId: m.stickerId ?? null,
      sharedUserId: m.sharedUserId ?? null,
      sharedUserName: m.sharedUserName ?? null,
      sharedUserHandle: m.sharedUserHandle ?? null,
      sharedUserAvatarUrl: m.sharedUserAvatarUrl ?? null,
      pollQuestion: m.pollQuestion ?? null,
      pollOptions: m.pollOptions ?? null,
      pollOptionImages: m.pollOptionImages ?? null,
    };
    socket.emit("dm:forwardMessage", { toUserIds: userIds, toGroupIds: groupIds, message }, (res: any) => {
      if (!res?.ok) showAlert(t("dm.sendFailedTitle"), t("dm.genericSendErrorBody"));
    });
  }
  function deleteOptionsMessage() {
    const id = optionsMessage?.id;
    closeMessageOptions();
    if (id) socket.emit("chat:delete", { messageId: id }, () => {});
  }
  function reportOptionsMessage() {
    if (optionsMessage?.id) {
      // Sebep sorulur; sunucu mesajin kopyasini sikayete kanit olarak ekler.
      openReport({
        roomMessageId: optionsMessage.id,
        contextType: "room_message",
        contextId: room.code,
        successBody: t("room.messageReportedBody"),
      });
    }
    closeMessageOptions();
  }
  // Uzun basma karti herhangi bir emojiyle tepki vermeyi destekler - cift
  // tikin aksine (reactToMessage, sadece sabit hizli tepki emojisi) burada
  // tam emoji klavyesinden SECILEN emoji dogrudan gonderiliyor.
  function reactToOptionsMessageWithEmoji(emoji: string) {
    if (optionsMessage?.id) socket.emit("message:react", { messageId: optionsMessage.id, emoji });
    closeMessageOptions();
  }

  function kick(targetSocketId: string) {
    socket.emit("host:kick", { targetSocketId }, () => {});
  }

  // "+" kutusundaki boks eldiveni (sadece lider/moderatorde gorunur): odaya
  // EN SON giren, atmaya yetkim olan kisiyi atar. Once "emin misin" karti
  // cikar; kartta "Bir daha gosterme" isaretlenip onaylanirsa tercih cihazda
  // saklanir ve sonraki basislarda kart cikmadan dogrudan atilir.
  const [kickLastTarget, setKickLastTarget] = useState<Participant | null>(null);
  const [kickLastDontShow, setKickLastDontShow] = useState(false);
  const kickLastSkipConfirmRef = useRef(false);
  useEffect(() => {
    AsyncStorage.getItem(KICK_LAST_SKIP_CONFIRM_KEY).then((v) => {
      kickLastSkipConfirmRef.current = v === "1";
    });
  }, []);
  function kickLastJoined() {
    // Sunucudaki canModerate ile AYNI kural: kendimi ve lideri atamam,
    // moderatorsem baska bir moderatoru de atamam.
    const target = room.participants
      .filter((p) => p.socketId !== socket.id && !p.isHost && (isHost || !p.isModerator))
      .sort((a, b) => (b.joinedAtMs ?? 0) - (a.joinedAtMs ?? 0))[0];
    if (!target) {
      showAlert(t("room.kickLastNobodyTitle"), t("room.kickLastNobodyBody"));
      return;
    }
    if (kickLastSkipConfirmRef.current) {
      kick(target.socketId);
      return;
    }
    setKickLastDontShow(false);
    setKickLastTarget(target);
  }
  function confirmKickLast() {
    if (!kickLastTarget) return;
    if (kickLastDontShow) {
      kickLastSkipConfirmRef.current = true;
      AsyncStorage.setItem(KICK_LAST_SKIP_CONFIRM_KEY, "1").catch(() => {});
    }
    kick(kickLastTarget.socketId);
    setKickLastTarget(null);
  }

  function makeLeader(targetSocketId: string) {
    socket.emit("host:transfer", { targetSocketId }, () => {});
  }

  function muteParticipant(targetSocketId: string, muted: boolean) {
    socket.emit("room:muteParticipant", { targetSocketId, muted }, () => {});
  }

  // Katilimci secenek paneli (bkz. ProfileOptionsSheet.tsx) - Rave'deki gibi
  // bir katilimciya BASILI TUTUNCA acilir (bkz. ParticipantsModal.tsx
  // onLongPressParticipant).
  const [profileOptionsTarget, setProfileOptionsTarget] = useState<ProfileOptionsTarget | null>(null);
  // Sadece BENIM icin kisilmis katilimcilarin socketId'leri (bkz.
  // useVoiceChat.ts setParticipantVolume) - oda geneline etki etmez, bu
  // yuzden sunucuya hic bildirilmiyor.
  const [locallyMutedIds, setLocallyMutedIds] = useState<Set<string>>(new Set());
  // Sadece BENIM ekranimda sohbetten gizlenmis katilimcilarin socketId'leri -
  // locallyMutedIds ile AYNI mantikta, oda geneline etki etmez, sunucuya hic
  // bildirilmez (bkz. asagidaki chat FlatList filtrelemesi).
  const [locallyChatMutedIds, setLocallyChatMutedIds] = useState<Set<string>>(new Set());
  // Sistem mesajlari (katildi/ayrildi vb.) HER ZAMAN gorunur kalir - sadece
  // sohbet susturulan kisinin KENDI yazdigi mesajlar gizlenir.
  const visibleMessages = useMemo(
    () => (locallyChatMutedIds.size ? messages.filter((m) => m.system || !m.fromSocketId || !locallyChatMutedIds.has(m.fromSocketId)) : messages),
    [messages, locallyChatMutedIds]
  );
  // Giris animasyonu yalnizca YENI gelen satirlarda oynar: listede geri
  // kaydirinca yeniden olusan eski satirlar tekrar oynamaz.
  const enterFromRef = useRef(0);
  useEffect(() => {
    enterFromRef.current = visibleMessages.length;
  }, [visibleMessages.length]);

  function openProfileOptions(p: Participant) {
    setProfileOptionsTarget({
      userId: p.userId,
      socketId: p.socketId,
      name: p.name,
      handle: p.handle,
      avatarUrl: p.avatarUrl,
      isHost: p.isHost,
      isModerator: p.isModerator,
      // Ilk anlik tahmin (arkadas listesinden, SENKRON) - "outgoing"/
      // "blocked" durumunu bilemeyiz, onun icin asagida sunucuya soruyoruz;
      // cevap gelince ayni p.socketId'li hedefse guncelliyoruz (kart kapanip
      // baskasi acilmissa UYGULANMAZ).
      friendStatus: p.userId && friendIds.has(p.userId) ? "friends" : undefined,
      micDisabled: p.muted,
      chatBanned: p.chatBanned,
      locallyMuted: locallyMutedIds.has(p.socketId),
      locallyChatMuted: locallyChatMutedIds.has(p.socketId),
    });
    if (p.userId) {
      socket.emit("friend:status", { withUserId: p.userId }, (res: any) => {
        if (!res?.ok) return;
        setProfileOptionsTarget((prev) => (prev && prev.socketId === p.socketId ? { ...prev, friendStatus: res.status } : prev));
      });
    }
  }
  function closeProfileOptions() {
    setProfileOptionsTarget(null);
  }
  function openParticipantProfile(target: ProfileOptionsTarget) {
    if (!target.userId) return;
    onOpenParticipant({ userId: target.userId, name: target.name, handle: target.handle ?? undefined });
  }
  function toggleLocalMute(target: ProfileOptionsTarget) {
    if (!target.socketId) return;
    const next = !locallyMutedIds.has(target.socketId);
    setLocallyMutedIds((prev) => {
      const nextSet = new Set(prev);
      if (next) nextSet.add(target.socketId!);
      else nextSet.delete(target.socketId!);
      return nextSet;
    });
    voice.setParticipantVolume(target.socketId, next ? 0 : 1);
  }
  function toggleLocalChatMute(target: ProfileOptionsTarget) {
    if (!target.socketId) return;
    const next = !locallyChatMutedIds.has(target.socketId);
    setLocallyChatMutedIds((prev) => {
      const nextSet = new Set(prev);
      if (next) nextSet.add(target.socketId!);
      else nextSet.delete(target.socketId!);
      return nextSet;
    });
  }
  // Oda-ici (isModerator/micDisabled/chatBanned) alanlar "room:state"
  // yayınlarıyla zaten CANLI geliyor (bkz. asagidaki liveProfileOptionsTarget),
  // ama arkadaslik/engelleme durumu (friendStatus) oyle bir yayin KANALINA
  // sahip degil - basarili bir istekten sonra kart ACIK KALIRKEN dogru
  // butonu gosterebilmesi icin burada ELLE guncelliyoruz.
  function patchProfileOptionsTarget(socketId: string | null | undefined, patch: Partial<ProfileOptionsTarget>) {
    if (!socketId) return;
    setProfileOptionsTarget((prev) => (prev && prev.socketId === socketId ? { ...prev, ...patch } : prev));
  }
  function sendFriendRequestFromProfile(target: ProfileOptionsTarget) {
    if (!target.userId) return;
    socket.emit("friend:request", { toUserId: target.userId }, (res: any) => {
      if (res?.ok) {
        // Karsi taraf zaten istek gondermisse sunucu ikisini hemen arkadas yapar.
        if (res.accepted) {
          patchProfileOptionsTarget(target.socketId, { friendStatus: "friends" });
          return;
        }
        showAlert(t("discover.requestSentTitle"), t("discover.requestSentBody", { name: target.name }));
        patchProfileOptionsTarget(target.socketId, { friendStatus: "outgoing" });
      }
    });
  }
  function cancelFriendRequestFromProfile(target: ProfileOptionsTarget) {
    if (!target.userId) return;
    socket.emit("friend:cancel", { toUserId: target.userId }, () => {
      patchProfileOptionsTarget(target.socketId, { friendStatus: "none" });
    });
  }
  function removeFriendFromProfile(target: ProfileOptionsTarget) {
    if (!target.userId) return;
    socket.emit("friend:remove", { userId: target.userId }, (res: any) => {
      if (res?.ok) {
        setFriendIds((prev) => {
          const next = new Set(prev);
          next.delete(target.userId!);
          return next;
        });
        patchProfileOptionsTarget(target.socketId, { friendStatus: "none" });
      }
    });
  }
  // Moderatorluk ver/geri al - sunucu KENDI yetki kontrolunu de yapiyor
  // (bkz. server/src/rooms.ts canModerate/setModerator, en fazla
  // MAX_MODERATORS=2 kisi ayni anda moderator olabilir), ack basarisizsa
  // (orn. kontenjan dolu) kullaniciya nedenini soyluyoruz.
  function makeModerator(target: ProfileOptionsTarget) {
    if (!target.socketId) return;
    socket.emit("host:setModerator", { targetSocketId: target.socketId, value: true }, (res: any) => {
      if (!res?.ok) showAlert(t("room.moderatorLimitTitle"), t("room.moderatorLimitBody"));
    });
  }
  function removeModerator(target: ProfileOptionsTarget) {
    if (!target.socketId) return;
    socket.emit("host:setModerator", { targetSocketId: target.socketId, value: false }, () => {});
  }
  function enableMicFromProfile(target: ProfileOptionsTarget) {
    if (!target.socketId) return;
    muteParticipant(target.socketId, false);
  }
  // "Chati Kapat/Ac" - sadece ses degil, SOHBETE YAZMAYI kapatir (bkz.
  // server/src/index.ts "chat:send" - chatBanned olan bir mesaj hic
  // yayinlanmaz). kick/mute ile AYNI yetki kurali (canModerateTarget).
  function disableChatFromProfile(target: ProfileOptionsTarget) {
    if (!target.socketId) return;
    socket.emit("room:setChatBanned", { targetSocketId: target.socketId, banned: true }, () => {});
  }
  function enableChatFromProfile(target: ProfileOptionsTarget) {
    if (!target.socketId) return;
    socket.emit("room:setChatBanned", { targetSocketId: target.socketId, banned: false }, () => {});
  }
  function blockFromProfile(target: ProfileOptionsTarget) {
    if (!target.userId) return;
    socket.emit("friend:block", { userId: target.userId }, (res: any) => {
      if (res?.ok) {
        showAlert(t("discover.blockedTitle"), t("discover.blockedBody", { name: target.name }));
        patchProfileOptionsTarget(target.socketId, { friendStatus: "blocked" });
      }
    });
  }
  function unblockFromProfile(target: ProfileOptionsTarget) {
    if (!target.userId) return;
    socket.emit("friend:unblock", { userId: target.userId }, () => {
      patchProfileOptionsTarget(target.socketId, { friendStatus: "none" });
    });
  }
  function reportParticipant(target: ProfileOptionsTarget) {
    if (!target.userId) return;
    openReport({
      targetUserId: target.userId,
      targetName: target.name,
      contextType: "room",
      contextId: room.code,
      successBody: t("discover.reportedBody"),
    });
  }

  // Baglanti kopup geri gelince sunucu bizi odadan cikmis sayar - ayni odaya
  // sessizce geri gir. Oda kapanmissa / atilmissak bunu soyle ve cik.
  const roomCodeRef = useRef(room.code);
  roomCodeRef.current = room.code;
  const onLeaveRef = useRef(onLeave);
  onLeaveRef.current = onLeave;
  useEffect(() => {
    return onReconnected(() => {
      socket.timeout(8000).emit("room:join", { code: roomCodeRef.current }, (err: any, res: any) => {
        if (!err && res?.ok && res.room) {
          setRoom(res.room);
          return;
        }
        // Zaman asimi: baglanti yine kopmus olabilir - bir sonraki yeniden
        // baglanmada tekrar denenir, kullanici odadan atilmaz.
        if (err) return;
        voice.leave();
        showAlert(t("room.rejoinFailedTitle"), t("room.rejoinFailedBody"));
        onLeaveRef.current();
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Android GERI tusu: sol ustteki X ile AYNI "odadan cikmak istiyor musun"
  // kutusunu acar (kutu zaten aciksa kapatir). Eskiden geri tusu ekrandan
  // dogrudan cikiyordu - sunucuya "odadan ciktim" bilgisi gitmedigi icin
  // kisi odada "hayalet katilimci" olarak kaliyordu.
  // Acik bir panel varsa geri tusu once ONU kapatir (emoji, kamera, atac
  // menusu ve sayfalari, tam ekran video); hicbiri acik degilse cikis kutusu.
  useAndroidBack(isFocused, () => {
    if (fullscreenVideo) toggleFullscreenVideo();
    else if (quickCaptureActive) setQuickCaptureActive(false);
    else if (emojiPanelVisible) setEmojiPanelVisible(false);
    else if (pollComposerVisible) setPollComposerVisible(false);
    else if (filePreviewVisible) setFilePreviewVisible(false);
    else if (locationPickerVisible) setLocationPickerVisible(false);
    else if (galleryPickerVisible) setGalleryPickerVisible(false);
    else if (contactPickerVisible) setContactPickerVisible(false);
    else if (attachSheetVisible) setAttachSheetVisible(false);
    else if (quickMenuOpen) setQuickMenuOpen(false);
    else confirmLeave();
  });

  function leave() {
    socket.emit("room:leave");
    voice.leave();
    onLeave();
  }

  // Oda mikrofonu acikken (room.micOpenToAll, Ayarlar'dan degisir) HERKES
  // mikrofon acabilir; kapaliyken SADECE kurucu acabilir. Mikrofonu KAPATMAK
  // her zaman serbest, sadece ACMAK kisitlanir. AYRICA host beni Katilimcilar
  // panelinden ozel olarak susturmus olabilir (me?.muted) - bu, oda geneli
  // acik olsa bile gecerli.
  const canOpenMic = isHost || ((room.micOpenToAll || isModerator) && !me?.muted);
  function handleMicPress() {
    if (!voice.connected) {
      voice.join(!canOpenMic);
      return;
    }
    if (voice.muted && !canOpenMic) {
      showAlert(
        t("room.micLockedTitle"),
        me?.muted ? t("room.micMutedByHost") : t("room.micHostOnly")
      );
      return;
    }
    voice.toggleMute();
  }

  // Ayarlar panelindeki "MİKROFON AÇIK/KAPALI" seceneklerinin dogrudan
  // kontrolu - yukaridaki handleMicPress'ten FARKLI, bu KENDI mikrofonuma
  // DOKUNMUYOR, sadece oda politikasini (room.micOpenToAll) degistiriyor.
  // Sunucu zaten sadece lider ise izin veriyor (bkz. rooms.ts
  // setHostMicOpen), burada da ekstra guvenlik icin ayni kontrol var.
  function setRoomMicLock(open: boolean) {
    if (!isHost && !isModerator) return;
    socket.emit("voice:hostMicOpen", { open });
  }

  // Oda mikrofonu (room.micOpenToAll) YALNIZCA Ayarlar'dan degisir (bkz.
  // yukarida setRoomMicLock). Onceden kurucunun kendi mikrofonunu acip
  // kapatmasi oda ayarini da degistiriyordu - kullanicinin karariyla kaldirildi.

  // Lider sesli sohbeti kilitlerse (micOpenToAll false olursa) ZATEN
  // baglanmis ve mikrofonu acik olan misafirleri otomatik susturuyoruz -
  // sunucu da ayni anda "voice:forceMute" gonderiyor ve diger dinleyiciler
  // bu kisinin sesini kendi taraflarinda kisiyor (blockedPublisherKey).
  useEffect(() => {
    if (canOpenMic || !voice.connected || voice.muted) return;
    voice.toggleMute();
  }, [canOpenMic, voice.connected, voice.muted, voice.toggleMute]);

  // Oda kurallarina gore su an KONUSMA IZNI OLMAYANLAR (host degil VE
  // sesli sohbet host'a kilitli ya da host bu kisiyi susturmus) - sunucunun
  // "voice:micState" kontroluyle AYNI kural. Ses artik cihazlar arasi
  // dogrudan gittigi icin bu kisilerin sesi BENIM cihazimda da kisilir.
  const blockedPublisherKey = room.participants
    .filter((p) => !p.isHost && ((!room.micOpenToAll && !p.isModerator) || p.muted))
    .map((p) => p.socketId)
    .sort()
    .join(",");
  useEffect(() => {
    voice.setBlockedPublishers(blockedPublisherKey ? blockedPublisherKey.split(",") : []);
  }, [blockedPublisherKey, voice.setBlockedPublishers]);

  function handleMicLongPress() {
    if (!voice.connected) return;
    showAlert(t("room.leaveVoiceConfirmTitle"), t("room.leaveVoiceConfirmBody"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("room.exit"), style: "destructive", onPress: voice.leave },
    ]);
  }

  // Haritada gosterilecek katilimcilar - sadece "Konumu Gizle"yi KAPATIP
  // paylasmayi secenlerin location'i dolu gelir (bkz. showMap / server
  // rooms.ts setParticipantLocation).
  const mapMarkers = room.participants
    .filter((p) => p.location)
    .map((p) => ({ name: p.name, lat: p.location!.lat, lng: p.location!.lng, isMe: p.socketId === socket.id, avatarUrl: p.avatarUrl ?? null }));
  const hiddenParticipantCount = room.participants.length - mapMarkers.length;

  // Profil karti ACIK KALIRKEN (artik hicbir aksiyon otomatik kapatmiyor,
  // bkz. ProfileOptionsSheet.tsx act/actAndClose) oda-ici alanlar (lider/
  // moderator/mikrofon/chat) "room:state" yayinindan CANLI turetiliyor -
  // boylece "Moderator yap"a basinca sunucu onayladiktan hemen sonra satir
  // kendiliginden "Moderatorlugu al"a donusuyor, elle guncellemeye gerek yok.
  const liveProfileParticipant = profileOptionsTarget
    ? room.participants.find((p) => p.socketId === profileOptionsTarget.socketId)
    : undefined;
  const profileOptionsTargetInRoom = Boolean(profileOptionsTarget && liveProfileParticipant);
  const liveProfileOptionsTarget: ProfileOptionsTarget | null = profileOptionsTarget
    ? {
        ...profileOptionsTarget,
        isHost: liveProfileParticipant?.isHost ?? profileOptionsTarget.isHost,
        isModerator: liveProfileParticipant?.isModerator ?? profileOptionsTarget.isModerator,
        micDisabled: liveProfileParticipant?.muted ?? profileOptionsTarget.micDisabled,
        chatBanned: liveProfileParticipant?.chatBanned ?? profileOptionsTarget.chatBanned,
        locallyMuted: profileOptionsTarget.socketId ? locallyMutedIds.has(profileOptionsTarget.socketId) : false,
        locallyChatMuted: profileOptionsTarget.socketId ? locallyChatMutedIds.has(profileOptionsTarget.socketId) : false,
      }
    : null;
  // Katilimcilar kutusundaki 3 nokta artik KENDI satirimda da gosteriliyor
  // (bkz. ParticipantsModal.tsx) - acilan menude kendim uzerinde anlamsiz/
  // tehlikeli satirlar (odadan at, liderligi devret, arkadas ekle, engelle,
  // bildir vb.) gorunmesin diye asagida ilgili prop'lar bu hedef kendim
  // oldugunda ayiklanir.
  const isProfileOptionsTargetSelf = Boolean(liveProfileOptionsTarget && liveProfileOptionsTarget.socketId === socket.id);

  // "+" hizli menusu: normalde sohbetin sag ustunde; YouTube tam ekraninda
  // videonun YANINDAKI bos seritte (bkz. asagida fullscreenVideo && isYtSource).
  const quickMenuEl = (
      <Animated.View
        onTouchStart={() => { fsPlusTouchedRef.current = true; }}
        {...(fullscreenVideo ? {} : quickEdgePan.panHandlers)}
        style={[
          styles.voiceSquare,
          !fullscreenVideo && { transform: [{ translateX: quickEdgeAnim.interpolate({ inputRange: [0, 1], outputRange: [0, scalePx(30)] }) }] },
          { height: quickMenuAnim.interpolate({ inputRange: [0, 1], outputRange: [scalePx(40), scalePx(40 + ((isHost || isModerator ? 4 : 3) + (ownControls ? 3 : 0)) * 42 + 4)] }) },
        ]}
      >
        {quickCollapsed && !fullscreenVideo && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("a11y.quickSettings")}
            style={styles.voiceSquareEdgeTab}
            onPress={() => setQuickEdge(false)}
            activeOpacity={0.8}
            hitSlop={{ top: 10, bottom: 10, left: 16, right: 0 }}
          >
            <ChevronLeft size={24} color="#0B1B33" strokeWidth={3} />
          </TouchableOpacity>
        )}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.quickSettings")} style={styles.voiceSquareItem} onPress={toggleQuickMenu} activeOpacity={0.7} hitSlop={6}>
          {/* Kapaliyken "+" (25 px). Acilinca donerek carpiya donusur; carpi
              capraz durdugu icin ayni boyutta KUCUK gorunuyordu - acikken
              biraz daha buyuk cizilen ikinciye gecilir. */}
          <Animated.View style={{ opacity: quickMenuAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ rotate: quickMenuAnim.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "135deg"] }) }] }}>
            <Plus size={25} color="#0B1B33" strokeWidth={2.8} />
          </Animated.View>
          <Animated.View pointerEvents="none" style={{ position: "absolute", opacity: quickMenuAnim, transform: [{ rotate: quickMenuAnim.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "135deg"] }) }] }}>
            <Plus size={32} color="#0B1B33" strokeWidth={(2.9 * 24) / 32} />
          </Animated.View>
        </TouchableOpacity>
        <Animated.View style={{ opacity: quickMenuAnim }} pointerEvents={quickMenuOpen ? "auto" : "none"}>
          {/* Sira (kullanici istegi): tam ekran, playlist, begen, sonraki video,
              ses, davet, at. Tam ekran/begen/sonraki yalnizca YouTube videosu acikken. */}
          {ownControls && (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.fullscreen")}
                style={[styles.voiceSquareItem, styles.voiceSquareItemBelow]}
                onPress={toggleFullscreenVideo}
                activeOpacity={0.7}
              >
                {fullscreenVideo ? (
                <Minimize size={21} color="#0B1B33" strokeWidth={(2.5 * 24) / 21} />
              ) : (
                <Maximize size={21} color="#0B1B33" strokeWidth={(2.5 * 24) / 21} />
              )}
              </TouchableOpacity>
          )}
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.playlist")}
            style={[styles.voiceSquareItem, styles.voiceSquareItemBelow]}
            onPress={cycleQuickPlaylistTab}
            onLongPress={openQuickPlaylist}
            activeOpacity={0.7}
          >
            {quickPlaylistTab === "music" ? (
              <Music size={22} color="#0B1B33" strokeWidth={2.7} />
            ) : quickPlaylistTab === "seriesFilm" ? (
              <Clapperboard size={22} color="#0B1B33" strokeWidth={2.7} />
            ) : (
              <ListVideo size={23} color="#0B1B33" strokeWidth={2.6} />
            )}
          </TouchableOpacity>
          {ownControls && (
            <>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.like")}
                style={[styles.voiceSquareItem, styles.voiceSquareItemBelow]}
                onPress={() => toggleLike()}
                activeOpacity={0.7}
              >
                {/* Cizgi kalinligi ucak ikonuyla ayni: ekranda 2.5 px. */}
                <Heart size={23} color={likedEventId ? "#E34848" : "#0B1B33"} fill={likedEventId ? "#E34848" : "none"} strokeWidth={(2.5 * 24) / 23} />
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.nextVideo")}
                style={[styles.voiceSquareItem, styles.voiceSquareItemBelow, !canSkip && { opacity: 0.35 }]}
                onPress={skipToNext}
                disabled={!canSkip}
                activeOpacity={0.7}
              >
                <SkipForwardIcon size={23} color="#0B1B33" strokeWidth={(2.5 * 24) / 23} filled={room.playbackMode !== "leader" && !!room.nextVideoVoteCount} />
              </TouchableOpacity>
            </>
          )}
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.microphone")}
            style={[styles.voiceSquareItem, styles.voiceSquareItemBelow]}
            onPress={handleMicPress}
            onLongPress={handleMicLongPress}
            activeOpacity={0.7}
          >
            <View style={styles.voiceSquareMicWrap}>
              {/* Ses cubuklari ikonunun ustu cizili hazir hali yok - mikrofon
                  kapaliyken ikon soluk gosterilir. */}
              <Svg width={25} height={25} viewBox="0 0 24 24" opacity={!(voice.connected && !voice.muted) && !canOpenMic ? 0.35 : 1}>
                {/* Hazir "graphic-eq" ikonuyla ayni sekil, cubuklar ekranda
                    2.5 px kalinliginda olsun diye elle cizildi. Renkler:
                    mikrofonum acik = yesil; kendim kapattim / hic acmadim =
                    normal (gece mavisi); lider ya da moderator kapatti /
                    oda kilitli (acamam) = soluk gri. */}
                <Path d="M4 10v4M8 6v12M12 2v20M16 6v12M20 10v4" stroke={voice.connected && !voice.muted ? QUICK_MIC_LIVE_COLOR : "#0B1B33"} strokeWidth={(2.5 * 24) / 25} fill="none" />
              </Svg>
            </View>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.inviteAll")}
            style={[styles.voiceSquareItem, styles.voiceSquareItemBelow]}
            onPress={() => {
              // Kutu ACIK kalir; toplu davet (bkz. inviteEveryone).
              inviteEveryone();
            }}
            activeOpacity={0.7}
          >
            <PlaneOutlineIcon size={24} color="#0B1B33" />
          </TouchableOpacity>
          {(isHost || isModerator) && (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.kickLast")}
              style={[styles.voiceSquareItem, styles.voiceSquareItemBelow]}
              onPress={() => {
                // Kutu ACIK kalir (kullanici istegi).
                kickLastJoined();
              }}
              activeOpacity={0.7}
            >
              <GloveOutlineIcon size={24} color="#0B1B33" />
            </TouchableOpacity>
          )}
        </Animated.View>
      </Animated.View>
  );

  return (
    // Android'de de "padding": eskiden "height" idi; o kip tablette klavye
    // acilinca ekrani her zaman kisaltmiyor, mesaj bari klavyenin ARKASINDA
    // kaliyordu (kisi mesajlari ekrani hep "padding" kullaniyor ve calisiyor).
    // Ekranin olculen yuksekligi eskisi gibi klavyeyle kisalsin diye olcum
    // Android'de icteki kutudan alinir.
    <KeyboardAvoidingView
      style={styles.container}
      behavior="padding"
      onLayout={Platform.OS === "android" ? undefined : (e) => setRoomFrameHeight(e.nativeEvent.layout.height)}
    >
    <View style={styles.container} onLayout={Platform.OS === "android" ? (e) => setRoomFrameHeight(e.nativeEvent.layout.height) : undefined}>
      {/* Ust bar (Rave'deki X / ayarlar / logo / ara / katilimci duzeni) - medya
          alaninin uzerine binmez, kendi satirinda durur, video tam altinda baslar.
          Tam ekran yatay modda TAMAMEN gizlenir - video butun ekrani kaplar,
          geri cikis NowPlayingBar'daki tam ekran ikonundan olur. */}
      {!fullscreenVideo && (
      <View
        style={[styles.topBar, isDesktop && styles.topBarDesktop]}
        onLayout={(e) => setTopBarHeight(e.nativeEvent.layout.height)}
      >
        {/* Dort ikonun cizgisi ekranda AYNI kalinlikta (3px) olsun diye
            kalinlik her ikonun kendi boyutuna gore hesaplanir. */}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("participants")} style={[styles.iconTouch, styles.iconTouchNudge]} onPress={() => setParticipantsVisible(true)} hitSlop={8}>
          <Users size={26.8} color={theme.text} strokeWidth={(2.8 * 24) / 26.8} />
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("settings")} style={styles.iconTouch} onPress={() => setSettingsVisible(true)} hitSlop={8}>
          <Cog size={24.1} color={theme.text} strokeWidth={(2.8 * 24) / 24.1} />
        </TouchableOpacity>
        {/* Deneme: logo geri geldi. */}
        <View style={styles.topBarLogoSlot}>
          <TopBarFlipSwap swapKey={topBarCenterKey}>
            {topBarCenterKey === "setup" && setupDeadline ? (
              <PollCountdown deadlineMs={setupDeadline} />
            ) : topBarCenterKey === "clock" && room.poll ? (
              <PollCountdown deadlineMs={room.poll.deadlineMs ?? 0} />
            ) : topBarCenterKey === "voice" ? (
              <VoiceAvatarStack people={voicePeople} />
            ) : (
              <LunaLogo width={84} noStars style={styles.topBarLogoNudge} />
            )}
          </TopBarFlipSwap>
        </View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("chooseVideo")} style={[styles.iconTouch, styles.iconTouchNudge, !canPickMedia && styles.topIconDim]} onPress={openMediaPicker} hitSlop={8}>
          <Icon name="search" size={26.8} color={theme.text} strokeWidth={(2.8 * 24) / 26.8} />
        </TouchableOpacity>
        {/* Deneme: grup ikonu mikrofonun eski yerinde. */}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.leaveRoom")} style={[styles.iconTouch, styles.iconTouchNudge]} onPress={confirmLeave} hitSlop={8}>
          <LogOut size={26.8} color={theme.text} strokeWidth={(2.8 * 24) / 26.8} />
        </TouchableOpacity>
      </View>
      )}

      {/* PC'de (DESKTOP_BREAKPOINT ustu genislik) video solda buyuk, sohbet
          saginda sabit genislikte DAIMA ACIK bir panel olarak yan yana durur -
          telefon genisliginde ayni JSX tek sutun halinde ustte video, altinda
          sohbet olarak akar (roomBody/videoCol/chatCol sadece DESKTOP'ta
          ekstra stil alir, mobilde gorunum ESKISI GIBI kalir). */}
      <View style={[styles.roomBody, isDesktop && styles.roomBodyDesktop]}>
        <View style={[isDesktop && styles.videoColDesktop, fullscreenVideo && styles.videoColFullscreen]} onTouchStart={fullscreenVideo ? handleFsTouch : undefined}>
          {/* Medya alani - ust barin hemen altinda, ustune binmeden. Tam ekran
              yatay modda flex:1 ile TUM ekrani kaplar (bkz. mediaSectionFullscreen).
              "Videoyu gizle" bu Animated.View'in yuksekligini 0'a indirip
              alttaki icerigin (NowPlayingBar/sohbet) YUKARI KAYMASINI saglar -
              video siyah bir ortuyle KAPATILMIYOR, alani KENDISI yok oluyor. */}
          <Animated.View
            style={
              // Tam ekran yatay modda bu View'in flex:1 ALMASI sart - aksi
              // halde (stil "undefined" kalirsa) kendi icerigine (videonun
              // DOGAL 16:9 yuksekligine) gore kuculuyor, bu da onu saran
              // videoColFullscreen'in (justifyContent:"center") onu dikeyde
              // ORTALAMASINA ve ekrandan TASIP ust/alt kontrollerin
              // YARIM gorunmesine yol aciyordu.
              // Normal (gizli olmayan) durumda bu View'e KASITLI OLARAK
              // hicbir yukseklik/overflow stili VERMIYORUZ - eskiden
              // "videoHidden" false olsa bile interpolate()'in sonucu
              // (videoCollapseAnim tam olarak 1.0'a OTURMAMISSA, orn. spring
              // animasyonu cok ufak bir fark ile "bitmis" sayilsa) mediaSection'i
              // KENDI gercek boyutundan BIRAZ daha kucuk kirpabiliyordu - bu da
              // hem videonun alt kenarinin kesilmesine HEM DE dokunma algilama
              // alaninin (VideoControlsOverlay touchArea) o kirpilan kismi hic
              // gormesine yol aciyordu (normal ekranda dokunma hic calismiyordu).
              // Kirpma/interpolasyon ARTIK SADECE "videoyu gizle" surukleme
              // hareketi/sonucu sirasinda devreye giriyor.
              fullscreenVideo
                ? styles.mediaAnimatedFullscreen
                : (videoHidden || videoHandleDragging) && videoNaturalHeight != null
                ? {
                    height: videoCollapseAnim.interpolate({ inputRange: [0, 1], outputRange: [0, videoNaturalHeight] }),
                    overflow: "hidden",
                  }
                : undefined
            }
            {...(fullscreenVideo ? {} : hideVideoPanResponder.panHandlers)}
          >
            <View
              style={[
                styles.mediaSection,
                // GERCEK KOK NEDEN: bu kutunun yuksekligi, icindeki
                // WebView/placeholder'in aspectRatio:16/9 stilinin PARENT'tan
                // (flex/stretch zinciri uzerinden) bir GENISLIK alabilmesine
                // bagliydi - bu zincir bir yerde kopunca (ornegin bu cihazda)
                // mediaSection'in KENDI dogal yuksekligi 0 kaliyordu; ustteki
                // Animated.View'e yuksekli ver(se bile) mediaSection kendi
                // icerigine gore boyutlandigi icin hicbir sey degismiyordu -
                // bu yuzden "Henuz bir medya secilmedi" yazisi/video HICBIR
                // ZAMAN gorunmuyordu. Artik genislik/yukseklik dogrudan ekran
                // genisliginden PIKSEL olarak hesaplanip veriliyor, flex/
                // aspectRatio zincirine hic ihtiyac yok.
                !fullscreenVideo && {
                  width: estimatedVideoWidth,
                  height: Math.round((estimatedVideoWidth * 9) / 16),
                },
                fullscreenVideo && styles.mediaSectionFullscreen,
                // YouTube tam ekrani: oynatici ekranin YUKSEKLIGINI tam
                // doldurur (16:9). Eskiden iki yanda "+" menusu icin sabit
                // 56 px serit ayriliyordu; dar ekranlarda bu, videoyu
                // kucultup ustte ve altta bosluk birakiyordu (kullanici:
                // "yukarıdan ve aşağıdan boşluk bırakılmış"). "+" menusu
                // yanda yer varsa orada, yoksa kosede durur.
                fullscreenVideo && ownControls && {
                  alignSelf: "center" as const,
                  width: Math.min(windowWidth, Math.round((screenHeight * 16) / 9)),
                },
              ]}
              onLayout={(e) => {
                if (!videoHidden) setVideoNaturalHeight(e.nativeEvent.layout.height);
              }}
            >
            <ReactionsOverlay ref={reactionsRef} fullscreen={fullscreenVideo}>
              <Animated.View
                style={
                  pollLiveSlot
                    ? {
                        // Boyut DEGISMEZ, sadece kucultulerek cizilir (oynatici
                        // yeniden yerlesmez) - sol ust koseye dogru, panelin
                        // acilma oraniyla (pollOpenAnim) orantili.
                        // Izgaranin USTUNDE durur: video buyurken diger
                        // kutular yerinde kalir, video onlarin ustunu orter.
                        flex: 1,
                        zIndex: 5,
                        transformOrigin: "left top",
                        transform: [
                          { translateX: Animated.multiply(pollScrollX, -1) },
                          { scaleX: pollOpenAnim.interpolate({ inputRange: [0, 1], outputRange: [1, (pollBoxW - POLL_GRID_GAP) / 2 / pollBoxW] }) },
                          { scaleY: pollOpenAnim.interpolate({ inputRange: [0, 1], outputRange: [1, (pollBoxH - POLL_GRID_GAP) / 2 / pollBoxH] }) },
                        ],
                      }
                    : { flex: 1 }
                }
              >
              <MediaPlayer
                ref={playerRef}
                source={room.playback.source}
                onStateChange={handleHostPlayerChange}
                onBuffering={handleBuffering}
                onDuration={handleDuration}
                onLoadedFraction={setLoadedFraction}
                onEnded={handleEnded}
                onPlayerError={handlePlayerError}
                onPlayerRateChange={handlePlayerRateChange}
                onPickOtherVideo={handlePickOtherYouTubeVideo}
                onOpenYouTubeUrl={handleOpenYouTubeUrl}
                onUrlChange={handleDrmUrlChange}
                fullscreen={fullscreenVideo}
                onSubtitlesAvailabilityChange={setSubtitlesAvailable}
                onDubTracksChange={setDubTracks}
                onVideoResolutionChange={setVideoResolution}
              />
              {/* Video DURDURULUNCA YouTube'un kendi arayuzu (logo/paylas/
                  onerilen video karti) ortaya cikiyor - bunlara biz
                  dokunamayiz (YouTube'un gomulu oynatici kurallarinin bir
                  parcasi), ama Rave'in de yaptigi gibi USTUNE kendi opak
                  "duraklatildi" ekranimizi koyup altini tamamen gizleyebiliriz -
                  YouTube'un oynaticisina hic dokunmuyoruz, sadece onun
                  ONUNE kendi gorselimizi cekiyoruz. */}
              {room.playback.source?.type === "youtube" &&
                // Normal ekranda YouTube'un onune hicbir sey konmaz (bkz. ytDocked).
                !isYtSource &&
                (introCoverActive || !room.playback.isPlaying || room.buffering.anyoneBuffering) &&
                !adultBlurActive && (
                <View style={StyleSheet.absoluteFill} pointerEvents="none">
                  <Image
                    source={{ uri: `https://img.youtube.com/vi/${room.playback.source.url}/hqdefault.jpg` }}
                    style={StyleSheet.absoluteFill}
                    resizeMode="cover"
                  />
                </View>
              )}
              {/* Kullanici: "her yerden kaldir" - videonun ortasindaki LUNA
                  yukleme halkasi artik hicbir kaynakta gosterilmez. */}
              {/* Kucuk videoya dokununca panel kapanir (dokunus oynaticiya gitmez). */}
              {pollLiveSlot && (
                <TouchableOpacity
                  style={StyleSheet.absoluteFill}
                  activeOpacity={1}
                  onPress={() => {
                    // Surukleme biter bitmez gelen "dokunma" sayilmaz (yoksa az
                    // cekip birakinca panel yanlislikla kapaniyordu).
                    if (Date.now() - pollDragEndedAtRef.current < 350) return;
                    settlePollPanel(false);
                  }}
                />
              )}
              </Animated.View>
              {syncable && !videoHidden && !pollPanelShown && !ownControls && (
                <VideoControlsOverlay
                  isPlaying={room.playback.isPlaying}
                  canControlTransport={canControlTransport}
                  liked={Boolean(likedEventId)}
                  onToggleLike={() => toggleLike()}
                  likeCount={room.likeCount}
                  onPlayPause={togglePlayPause}
                  onSkip={skipBy}
                  canSkip={canSkip}
                  hasPreviousVideo={room.hasPreviousVideo}
                  onSkipPrevious={goToPreviousVideo}
                  onSkipNext={skipToNext}
                  showVoteBadges={room.playbackMode !== "leader"}
                  nextVoteCount={room.nextVideoVoteCount}
                  previousVoteCount={room.previousVideoVoteCount}
                  onSettings={() => setVideoSettingsVisible(true)}
                  showMic={fullscreenVideo}
                  micConnected={voice.connected}
                  micMuted={voice.muted}
                  onMicPress={handleMicPress}
                  onMicLongPress={handleMicLongPress}
                  onVisibilityChange={setControlsVisible}
                />
              )}
              {/* Oylama surerken oneriler video kutusunun ICINDE gosterilir. */}
              {pollPanelShown && (
                <PollVideoOverlay
                  poll={room.poll ?? null}
                  participants={room.participants}
                  suggestions={pollSuggestions}
                  currentUrl={room.playback.source?.url ?? null}
                  canChoose={pollCanChoose}
                  onVote={castVote}
                  onPick={pickPollSuggestion}
                  liveSlot={pollLiveSlot}
                  scrollX={pollScrollX}
                />
              )}
              {adultBlurActive && (
                <View style={StyleSheet.absoluteFill}>
                  {/* Canli videoyu degil, Discover karti/oda onizlemesiyle
                      (RoomCard.tsx/RoomPreviewScreen.tsx) AYNI sabit kapak
                      resmini bulanıklastiriyoruz - hareketli bir goruntu
                      bulanıklıkla bile kare kare sizdirabilir, sabit bir
                      kapak resmi daha guvenli VE daha az kaynak tuketir. */}
                  <RoomCover coverUrl={adultCoverUrl} style={StyleSheet.absoluteFill} logoWidth={210} />
                  <BlurView intensity={90} tint="dark" style={styles.adultBlurHint}>
                    <AdultBadge size={44} />
                    <Text style={styles.adultBlurText}>{t("room.adultWarning")}</Text>
                    {canVoteSkipAdult ? (
                      <TouchableOpacity
                        style={[styles.adultSkipBtn, votedSkipAdult && styles.adultSkipBtnDisabled]}
                        onPress={voteSkipAdult}
                        disabled={votedSkipAdult}
                      >
                        <Text style={styles.adultSkipBtnText}>
                          {votedSkipAdult
                            ? t("room.voted", { count: room.adultSkipVoteCount, total: room.participants.length })
                            : t("room.skip")}
                        </Text>
                        {!votedSkipAdult && <Icon name="skipForward" size={14} color="#FFFFFF" />}
                      </TouchableOpacity>
                    ) : (
                      // "Liderin Secimi" modunda oylama yok - dogrudan tek
                      // basina atlama var, ama SADECE lider icin (bkz. skipToNext
                      // ve yukaridaki canSkip ile ayni mantik): lider olmayanlara
                      // buton yine de gorunur ama soluk/dokunulamaz kalir.
                      <TouchableOpacity
                        style={[styles.adultSkipBtn, !isHost && styles.adultSkipBtnDisabled]}
                        onPress={skipToNext}
                        disabled={!isHost}
                      >
                        <Text style={styles.adultSkipBtnText}>{t("room.skip")}</Text>
                        <Icon name="skipForward" size={14} color="#FFFFFF" />
                      </TouchableOpacity>
                    )}
                  </BlurView>
                </View>
              )}
            </ReactionsOverlay>

            {/* NowPlayingBar artik HER MODDA (tam ekran da, normal da) videonun
                ALTINDA ayri bir satir degil, videonun KENDISININ uzerine binen,
                kontrol butonlarinin (ortadaki -10/oynat/+10) ALTINDA kalan bir
                overlay - boylece sohbetten net ayrisiyor, "sohbetin bir parcasi"
                gibi gorunmuyor. */}
            {syncable && controlsVisible && !ownControls && (
              <View style={styles.nowPlayingBarOverlay}>
                <LiveNowPlayingBar
                  playback={room.playback}
                  getServerNow={serverNow}
                  source={room.playback.source}
                  durationSeconds={room.playback.durationSeconds ?? null}
                  canSeek={canControlTransport}
                  onSeek={seekTo}
                  isFullscreen={fullscreenVideo}
                  onToggleFullscreen={toggleFullscreenVideo}
                  hostName={hostParticipant?.name || t("room.hostFallback")}
                  hostAvatarUrl={hostParticipant?.avatarUrl}
                />
              </View>
            )}

            {/* Tam ekrandayken chat gizlendigi icin kullanici mesajlari hic
                goremiyordu - yeni bir mesaj gelince 4 saniyeligine altyazi
                gibi gosterip otomatik kaybolan kucuk bar (bkz. yukaridaki
                handleChat). NowPlayingBar gorunuyorsa onun USTUNDE kalsin
                diye bottom degeri degisiyor. */}
            {fullscreenVideo && fullscreenCaption && !ownControls && (
              <View
                style={[
                  styles.fullscreenCaptionBar,
                  syncable && controlsVisible && styles.fullscreenCaptionBarRaised,
                ]}
                pointerEvents="none"
              >
                <Text style={styles.fullscreenCaptionText} numberOfLines={2}>
                  <Text style={styles.fullscreenCaptionName}>{fullscreenCaption.from || t("room.systemFallback")}: </Text>
                  {fullscreenCaption.mediaUrl ? t("room.photoCaption") : fullscreenCaption.text}
                </Text>
              </View>
            )}
            </View>
          </Animated.View>

          {fullscreenVideo && ownControls && (
            <FullscreenChatStrip message={fullscreenCaption} fallbackName={t("room.systemFallback")} photoLabel={t("room.photoCaption")} />
          )}
          {fullscreenVideo && ownControls && (fsPlusVisible || quickMenuOpen) && quickMenuEl}
          {/* Video hapi artik burada DEGIL: yer kaplamasin diye ekranin ustune
              bindirilmis halde ciziliyor (bkz. asagida videoPillTouch). */}

          {/* YouTube: LUNA dugmeleri videonun USTUNDE degil ALTINDA durur;
              videoya dokunus dogrudan YouTube'a gider (Watch2Gether gibi). */}
          {/* Video gizliyken de gorunur kalir: ayarlar carkindan video geri acilir. */}
          {/* YouTube'da videonun ALTINDA LUNA dugmesi/cubugu YOK (kullanici
              istegi): oynat/sar/ilerleme YouTube'un kendi cubugunda; begen,
              sonraki video ve tam ekran "+" hizli menusunde (bkz. asagi). */}

          {/* Videonun altindaki oylama kutusu kaldirildi (kullanici istegi);
              kalan sure ust cubukta logonun yerindeki saatte gorunur. */}
        </View>

        {!fullscreenVideo && (
        <View style={[styles.chatCol, isDesktop && styles.chatColDesktop]}>
          <ChatWallpaper />
      {/* Sohbet - medyanin hemen altinda, gradyanla ona "batmis" gibi baslar */}
      {/* Mesajlarin ustunde, sag ustte duran beyaz kare. Kapaliyken sadece
          "+" gorunur. Basinca "+" donerek carpiya donusur ve kare asagi
          dogru uzayip icindeki ikonlari gosterir: mikrofon (sesli sohbete
          katil / mikrofonu ac-kapat, basili tut: cik), arkadas davet etme
          (davet ekranini acar), playlist (her basista bos -> muzik ->
          dizi/film diye doner, basili tutunca o playlisti acar) ve - SADECE lider/moderatorde - odaya son
          gireni atma (bkz. kickLastJoined). Carpiya basinca tekrar kareye doner. */}
      {quickMenuEl}
      <FlatList
        ref={chatListRef}
        {...thinScroll.listProps}
        onContentSizeChange={(w, h) => {
          thinScroll.onContentSizeChange(w, h);
          chatListRef.current?.scrollToEnd({ animated: false });
        }}
        style={styles.chatList}
        contentContainerStyle={styles.chatContent}
        ListHeaderComponent={
          // Sure bitince seritler animasyonla silinir (bkz. RoomSetupCardsFading);
          // silinis bitince baslik tamamen kaldirilir ki listenin ustunde
          // fazladan bir aralik kalmasin.
          setupActive || setupLeaving ? (
            <RoomSetupCardsFading visible={setupActive} onGone={() => setSetupLeaving(false)} privacy={room.privacy} playbackMode={room.playbackMode} onChangePrivacy={changePrivacy} onChangePlaybackMode={changePlaybackMode} />
          ) : undefined
        }
        data={visibleMessages}
        keyExtractor={(_, i) => String(i)}
        renderItem={({ item, index }) => {
          // Rave'de oldugu gibi: arka arkaya gelen mesajlarda ayni
          // gondericinin avatari/ismi sadece grubun ilkinde gosteriliyor,
          // devaminda sadece metin aliniyor.
          const prev = visibleMessages[index - 1];
          const groupedWithPrev = !!prev && !prev.system && !item.system && (prev.fromSocketId === item.fromSocketId || (!!item.fromUserId && prev.fromUserId === item.fromUserId));
          const sender = room.participants.find((p) => p.socketId === item.fromSocketId) ?? (item.fromUserId ? room.participants.find((p) => p.userId === item.fromUserId) : undefined);
          const row = !item.system ? (
            <ChatBubbleRow
              item={item}
              isOwn={isMyMessage(item)}
              groupedWithPrev={groupedWithPrev}
              onReply={(text?: string) => startReply(item, text)}
              onDoubleTap={() => reactToMessage(item)}
              onLongPressMessage={() => openMessageOptions(item)}
              onLongPressAvatar={sender ? () => openProfileOptions(sender) : undefined}
              isFriend={Boolean(sender?.userId && friendIds.has(sender.userId))}
              senderIsHost={Boolean(sender?.isHost)}
              senderIsModerator={Boolean(sender?.isModerator)}
              onReactWithEmoji={(emoji) => reactToMessageWithEmoji(item, emoji)}
              onVotePoll={votePoll}
            />
          ) : item.kind === "joined" || item.kind === "left" ? (
            // Kullanici "atıldı kutusu gibi olsa" dedi - avatarli
            // joinLeaveBadge yerine kicked/settings ile AYNI eventRow +
            // kickedBadge pill yapisi kullanildi. Solundaki ikon yerine
            // (kullanici: "solda ikonlar yerine ppleri olsa") katilan/ayrilan
            // kisinin GERCEK profil fotografi (Avatar) kullanildi.
            <View style={styles.eventRow}>
              <View style={styles.kickedBadge}>
                {/* Kutu (kickedBadge) boyutu SABIT kalsin diye pp buyutulunce
                    eklenen fazla alan negatif margin'le geri alindi - kullanici:
                    "kutu büyüklüğüne dokunmadan pp büyüklüğünü arttırsan". */}
                <View style={{ marginVertical: scalePx(-4), marginLeft: scalePx(-8) }}>
                  <Avatar name={item.targetName || "?"} avatarUrl={item.targetAvatarUrl} size={24} ring={false} />
                </View>
                <Text style={styles.eventText} numberOfLines={1}>
                  <Text style={styles.eventBold}>{item.targetName}</Text>{" "}
                  {item.kind === "joined" ? t("room.joinedSuffix") : t("room.leftSuffix")}
                </Text>
              </View>
            </View>
          ) : item.kind === "nowPlaying" ? (
            // Kullanici onceki pill denemesini begenmedi ("bi önceki hali
            // daha iyiydi") - avatarli/buyuk ikonlu tam genislikte karta
            // (settingsCard) GERI DONULDU.
            (() => {
              const meta = NOW_PLAYING_META[item.nowPlayingReason || "picked"];
              return (
                <View style={styles.settingsCard}>
                  {!!item.byName && <Avatar name={item.byName} avatarUrl={item.byAvatarUrl} size={36} ring={false} />}
                  <View style={styles.settingsIconWrap}>
                    <Icon name={meta.icon} size={26} color="#FFFFFF" />
                  </View>
                  <View style={styles.settingsTextCol}>
                    <Text style={styles.settingsValue} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.settingsDesc} numberOfLines={1}>
                      {meta.desc(item.byName)}
                    </Text>
                  </View>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("like")} onPress={() => toggleLike({ url: item.npUrl, type: item.npType, coverUrl: item.npCoverUrl })} hitSlop={8}>
                    <Icon name={likedByUrl[item.npUrl || room.playback.source?.url || ""] ? "heart" : "heartOutline"} size={20} color={theme.danger} />
                  </TouchableOpacity>
                  {/* Kullanici: "çöp kutusunun yanına kalp koy" - begen (kalp)
                      butonu KALDI, yanina EK olarak basinca bu karti SADECE bu
                      cihazin yerel messages state'inden kaldiran (sunucuya
                      hicbir sey gonderilmiyor, digerlerinde kart gorunmeye
                      devam ediyor) bir cop kutusu eklendi. */}
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("delete")} onPress={() => setMessages((prev) => prev.filter((m) => m !== item))} hitSlop={8}>
                    <Icon name="trash" size={20} color={theme.textMuted} />
                  </TouchableOpacity>
                </View>
              );
            })()
          ) : item.kind === "kicked" ? (
            <View style={styles.eventRow}>
              <View style={styles.kickedBadge}>
                <KickIcon size={22} color={theme.textMuted} variant="launched" />
                <Text style={styles.eventText} numberOfLines={1}>
                  {t("room.kickedEventText", { target: item.targetName, by: item.byName })}
                </Text>
              </View>
            </View>
          ) : item.kind === "roomEvent" && item.roomEvent && ROOM_EVENT_META[item.roomEvent] ? (
            // Liderlik devri / moderatorluk / sohbet yasagi / susturma -
            // "atildi" kutusuyla AYNI hap. Olay benimle ilgiliyse "sen" yazar.
            <View style={styles.eventRow}>
              <View style={styles.kickedBadge}>
                <Icon name={ROOM_EVENT_META[item.roomEvent].icon} size={16} color={theme.textMuted} />
                <Text style={styles.eventText} numberOfLines={1}>
                  {item.targetSocketId === socket.id
                    ? t(`room.event.${item.roomEvent}You`)
                    : t(`room.event.${item.roomEvent}`, { target: item.targetName })}
                </Text>
              </View>
            </View>
          ) : item.kind === "settings" ? (
            // Kullanici: "Gizlilik ayarıda bu tarafından atıldı kutusu gibi
            // olsa" - eskiden avatarli/buyuk ikonlu tam genislikte bir kart
            // (settingsCard) idi, artik kickedBadge ile BIREBIR AYNI hap.
            <View style={styles.eventRow}>
              <View style={styles.kickedBadge}>
                <Icon name={settingsCardIcon(item)} size={16} color={theme.textMuted} />
                <Text style={styles.eventText} numberOfLines={1}>
                  <Text style={styles.eventBold}>{item.settingValue}</Text>{" "}
                  {item.settingInitial ? item.settingLabel : t("room.settingChangedBy", { label: item.settingLabel, by: item.byName })}
                </Text>
              </View>
            </View>
          ) : (
            <Text style={styles.systemMsg}>{item.text}</Text>
          );
          // Yeni gelen bilgi/mesaj kutusu hafifce belirip alttan kayarak gelir.
          return <ChatRowEnter animate={index >= enterFromRef.current}>{row}</ChatRowEnter>;
        }}
        // "Yazıyor..." göstergesi - kalıcı bir sohbet mesajı DEĞİL, sadece
        // canlı/geçici bir durum (bkz. typingUsers/handleTyping). Kullanici:
        // "yazıyor balonu neden atılan son mesajın altında değil" -
        // FlatList'in DISINDA, sabit bir sibling olarak durunca listenin
        // GERCEK icerik akisinin parcasi olmuyor, ekranin EN ALTINDA (az
        // mesaj varsa son mesajdan uzak bos alanin ardindan) sabit kalıyordu.
        // ListFooterComponent kullanilinca listenin KENDI scroll edilen
        // icerigine dahil oluyor - artik HER ZAMAN son mesajin hemen
        // altinda (scrollToEnd de footer'i da kapsiyor).
        ListFooterComponent={
          Object.keys(typingUsers).length > 0 ? <TypingBubble names={Object.values(typingUsers)} /> : undefined
        }
      />
      {thinScroll.indicator}

      {/* Cevap blogu artik burada DEGIL: gruptaki gibi mesaj kutusunun
          ICINDE, ustte bir kart olarak duruyor (bkz. replyPreviewCard). */}

      {/* Secilen fotograflarin onizlemesi - eskiden ayri bir onay modali
          (SendMediaSheet) acardik, simdi replyBar ile AYNI desende alt
          bari uzatan bir satir. Birden fazla fotograf yan yana kayan bir
          serit olarak durur; silmek icin X YOK - fotografin USTUNE basinca
          beliren cop kovasina basiliyor (bkz. PendingImageThumb). "+18
          icerik" isareti artik ELLE isaretlenmiyor, sunucu fotografi
          otomatik siniflandiriyor (bkz. sendPickedImages). Gondermek icin
          alt bardaki gonder okuna basiliyor. */}
      {/* Fotograf onizlemesi artik gruptaki ile AYNI pencere (SendMediaSheet,
          asagida). Eski kucuk resim seridi kaldirildi. */}

      {/* Alt bar - mikrofon (CANLI sesli sohbet acma/kapama, "sesli mesaj"
          ile KARISTIRILMASIN) / mesaj kutusu (emoji + yazi + ek dosya +
          kamera) / gonder. Kullanici: "Mesaj gönderdiğimiz altbar grup
          mesajındakinin birebir aynısı olsun ama sesli mesaj gönderme
          özelliği odada olmasın yani yalnızca gönder butonu çıksın" -
          GroupChatScreen.tsx'teki composer GORUNUMU/duzeni birebir
          tasindi, ama sag taraftaki yuvarlak buton ORADA oldugu gibi
          bos yazarken mikrofona (sesli mesaj kaydi) DONUSMUYOR - HER
          ZAMAN gonder oku olarak kalıyor (bos/yaziyorken aynı buton,
          disabled degil - bos basinca sendChat zaten no-op).
          GUNCEL: kullanici sonradan "Odaya ... sesli mesajı ekleyebiliriz"
          dedi - yazi yokken buton artik mikrofon (bkz. startVoiceRecording). */}
      {voiceHolding && (
        <View style={styles.mentionAnchor} pointerEvents="none">
          <Animated.View style={[styles.voiceLockHint, { transform: [{ translateY: recordDragY }] }]}>
            <LockClosedIcon size={17} color="#FFFFFF" strokeWidth={2} />
            <ChevronUp size={15} color="#FFFFFF" style={{ marginTop: scalePx(-2) }} />
          </Animated.View>
        </View>
      )}
      <View style={styles.mentionAnchor}>
        <MentionSuggestions candidates={mentionCandidates} onPick={pickMention} />
      </View>
      <View ref={registerBottomBar("Room")} style={[styles.bottomBar, { paddingBottom: messageBarBottomPad }]}>
        {/* Kullanici: "en sol alttaki sesli görüşme tuşunu şimdilik kaldır
            ben ona yeni yer yapıcam" - CANLI sesli sohbet mikrofon butonu
            (handleMicPress/handleMicLongPress, "sesli mesaj" ile
            KARISTIRILMASIN) alt composer bar'dan GECICI olarak kaldirildi.
            Fonksiyonlar hala burada duruyor - baska bir yere (kullanicinin
            kendi sececegi) baglanmayi bekliyor. */}
        <View style={[styles.inputPill, (replyingTo || editingMessage) && styles.inputPillWithReply]}>
          {editingMessage && (
            <View style={styles.replyPreviewCard}>
              <View style={styles.replyBarAccent} />
              <View style={styles.replyBarText}>
                <ReplyPreviewContent fromName={t("chat.editingTitle")} text={editingMessage.text} variant="composer" />
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={a11y("cancelReply")}
                onPress={() => {
                  setEditingMessage(null);
                  setChatInput("");
                }}
                hitSlop={8}
                style={styles.replyBarClose}
              >
                <Icon name="close" size={16} color={theme.textMuted} />
              </TouchableOpacity>
            </View>
          )}
          {replyingTo && !editingMessage && (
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
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("cancelReply")} onPress={() => setReplyingTo(null)} hitSlop={8} style={styles.replyBarClose}>
                <Icon name="close" size={16} color={theme.textMuted} />
              </TouchableOpacity>
            </View>
          )}
          {voiceRecording && recordingLocked && (
            // Ozel mesajdaki kilitli kayit cubuguyla AYNI duzen: ustte sure +
            // canli ses dalgasi, altta sil / duraklat-devam / gonder.
            <View style={styles.voiceLockedCol}>
              <View style={styles.voiceLockedTopRow}>
{recordingPaused && voiceSeg.canPreview ? (
                  // Duraklatilinca sure yerine oynat/durdur tusu (cop kutusunun
                  // tam ustunde); sure saga, tek-gonderimlik isaretinin soluna gecer.
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={voiceSeg.previewPlaying ? t("dm.recordListenStop") : t("dm.recordListen")} onPress={voiceSeg.togglePreview} hitSlop={8} style={styles.voicePreviewBtn}>
                    {voiceSeg.previewPlaying ? <Square size={19} color="#FFFFFF" fill="#FFFFFF" strokeWidth={1.9} /> : <Play size={24} color="#FFFFFF" fill="#FFFFFF" strokeWidth={1.9} />}
                  </TouchableOpacity>
                ) : (
                  <Text style={[styles.voiceLockedTime, { marginLeft: 12 }]}>{voiceTimeLabel}</Text>
                )}
                <LiveRecordWave samples={voiceWaveRef.current} seq={voiceWaveSeqRef.current} color="rgba(255,255,255,0.55)" />
                {recordingPaused && voiceSeg.canPreview && <Text style={styles.voicePausedTime}>{voiceTimeLabel}</Text>}
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("viewOnce")} onPress={() => setVoiceOnceView((v) => !v)} hitSlop={8} style={styles.voiceOnceBtn}>
                  {voiceOnceView ? <VoiceOnceFilledIcon size={52} color="#FFFFFF" /> : <VoiceOnceRingIcon size={52} color="#9A9A9A" />}
                </TouchableOpacity>
              </View>
              <View style={styles.voiceLockedBottomRow}>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("deleteRecording")} onPress={stopVoiceRecorder} hitSlop={8} style={styles.voiceDeleteGlass}>
                  <Trash2 size={20} color="#FF6B6D" strokeWidth={1.9} />
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" onPress={pauseResumeVoice} hitSlop={8} style={styles.voicePausePill}>
                  {recordingPaused ? <Play size={18} color="#E5E7EB" fill="#E5E7EB" strokeWidth={1.9} /> : <Pause size={18} color="#E5E7EB" fill="#E5E7EB" strokeWidth={1.9} />}
                  <Text style={styles.voicePausePillText}>{recordingPaused ? t("dm.recordResume") : t("dm.recordPause")}</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("send")} style={styles.barSendBtn} onPress={sendVoiceRecording} hitSlop={8}>
                  <View style={{ transform: [{ translateX: -1 }, { translateY: 1 }] }}>
                    <Send size={22} color="#141210" strokeWidth={2.1} />
                  </View>
                </TouchableOpacity>
              </View>
            </View>
          )}
          <View style={[styles.inputIconsRow, replyingTo || editingMessage ? styles.inputIconsRowStacked : styles.inputIconsRowNormal, voiceRecording && recordingLocked && { display: "none" }]}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("emoji")}
            onPress={() => {
              Keyboard.dismiss();
              setAttachSheetVisible(false);
              setEmojiPanelVisible((v) => !v);
            }}
            hitSlop={6}
            style={[styles.barSlot, voiceHolding && { display: "none" }]}
          >
            <View style={styles.barGlassBig}>
              <Smile size={24} color="#E5E7EB" strokeWidth={1.9} />
            </View>
          </TouchableOpacity>
          {voiceHolding && (
            <View style={styles.voiceHoldInfo}>
              <View style={styles.voiceRecDot} />
              <Text style={styles.voiceRecTime}>{voiceTimeLabel}</Text>
              <Animated.Text style={[styles.voiceCancelHint, { opacity: recordCancelHintOpacity, transform: [{ translateX: recordDragX }] }]} numberOfLines={1}>
                {"‹ " + t("dm.recordSlideToCancel")}
              </Animated.Text>
            </View>
          )}
          <View style={[styles.chatInputWrap, voiceHolding && { display: "none" }]}>
          {/* Yuksekligi olcmek icin yazinin gorunmez kopyasi (sondaki bos satir
              da sayilsin diye sonuna gorunmez bir karakter eklenir). */}
          <Text style={styles.chatInputMirror} pointerEvents="none" onLayout={(e) => setChatTextHeight(e.nativeEvent.layout.height)}>
            {chatInput + "\u200b"}
          </Text>
          <TextInput
            style={[styles.chatInput, { height: chatInputHeight }]}
            multiline
            scrollEnabled
            // Tarayicida (PC) Enter gonderir, Shift+Enter alt satira gecer;
            // telefonda Enter alt satira gecer, gonder dugmesi gonderir.
            onKeyPress={(e) => {
              const ev = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
              if (Platform.OS === "web" && ev.key === "Enter" && !ev.shiftKey) {
                (e as unknown as { preventDefault?: () => void }).preventDefault?.();
                sendPendingImagesAndText();
              }
            }}
            placeholder={me?.chatBanned ? t("room.chatDisabledPlaceholder") : t("room.messagePlaceholder")}
            placeholderTextColor={theme.textMuted}
            value={chatInput}
            onChangeText={(text) => {
              setChatInput(text);
              notifyTyping(text);
            }}
            onSubmitEditing={() => sendPendingImagesAndText()}
            onFocus={() => {
              setChatFocused(true);
              setAttachSheetVisible(false);
              setEmojiPanelVisible(false);
            }}
            onBlur={() => {
              setChatFocused(false);
              stopTyping();
            }}
            editable={!me?.chatBanned}
          />
          </View>
          <View style={styles.inputPillIconsRow}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("attach")}
              onPress={() => {
                Keyboard.dismiss();
                setEmojiPanelVisible(false);
                setAttachSheetVisible((v) => !v);
              }}
              hitSlop={6}
              style={voiceHolding && { display: "none" }}
            >
              {/* Yazi yazilinca kamera kalkar, yazi alani genisler. */}
              <View style={styles.barGlassSmall}>
                <Paperclip size={20} color="#D1D5DB" strokeWidth={1.9} />
              </View>
            </TouchableOpacity>
            {!chatHasText && !voiceHolding && (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("camera")} onPress={startQuickCapture} hitSlop={6}>
                <View style={styles.barGlassSmall}>
                  <Camera size={22} color="#D1D5DB" strokeWidth={1.9} />
                </View>
              </TouchableOpacity>
            )}
            {/* Gonder tusu artik kutunun ICINDE (tek parca bar); tek beyaz tus. */}
            {chatHasText || editingMessage ? (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("send")} style={styles.barSendBtn} onPress={sendChat} hitSlop={8}>
              {/* Fotograf yuklenirken de KULLANILIR: yukleme arka planda
                  surer, tus kilitlenmez ve donen halka gostermez. */}
              <View style={{ transform: [{ translateX: -1 }, { translateY: 1 }] }}>
                <Send size={22} color="#141210" strokeWidth={2.1} />
              </View>
            </TouchableOpacity>
            ) : (
              // Yazi yokken ozel mesajdaki AYNI ses cubuklari ikonu: sesli mesaj.
              <View accessibilityRole="button" accessibilityLabel={a11y("voiceMessage")} style={styles.barSendBtn} {...micPan.panHandlers}>
                <Svg width={22} height={22} viewBox="0 0 24 24">
                  <Path d="M4 10v4M8 6v12M12 2v20M16 6v12M20 10v4" stroke="#141210" strokeWidth={(2.3 * 24) / 22} fill="none" />
                </Svg>
              </View>
            )}
          </View>
          </View>
        </View>
      </View>

      <SendMediaSheet
        visible={pendingImages.length > 0}
        images={pendingImages.map((img) => img.uri)}
        uploading={uploadingImage}
        uploadProgress={imageUploadProgress}
        onCancel={() => setPendingImages([])}
        onRemoveImage={(index) => setPendingImages((prev) => prev.filter((_, i) => i !== index))}
        onAddMore={pickImage}
        onReplaceImage={(index, uri) => setPendingImages((prev) => prev.map((img, i) => (i === index ? { ...img, uri } : img)))}
        onSend={(caption, viewOnce, onceSeconds) => sendPendingImagesAndText(caption, viewOnce, onceSeconds)}
      />

      {attachSheetVisible && (
        <View style={styles.attachSheet}>
          <View style={styles.attachGrid}>
            <TouchableOpacity style={styles.attachGridItem} onPress={pickImage}>
              <View style={styles.attachIconWrap}>
                <ImageIcon size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.attachGridText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{t("room.attachGallery")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachGridItem} onPress={openLocationPicker}>
              <View style={styles.attachIconWrap}>
                <MapPin size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.attachGridText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{t("dm.attachLocation")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachGridItem} onPress={openFilePreview}>
              <View style={styles.attachIconWrap}>
                <FileTextIcon size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.attachGridText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{t("dm.attachFile")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachGridItem} onPress={() => setInviteFriendsVisible(true)}>
              <View style={styles.attachIconWrap}>
                <Icon name="personAdd" size={26} color="#FFFFFF" strokeWidth={2.2} />
              </View>
              <Text style={styles.attachGridText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{t("room.inviteScreenTitle")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachGridItem} onPress={openPollComposer}>
              <View style={styles.attachIconWrap}>
                <BarChart2 size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.attachGridText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{t("dm.attachPoll")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachGridItem} onPress={openMusicPicker}>
              <View style={styles.attachIconWrap}>
                <Music size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.attachGridText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{t("dm.attachMusic")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachGridItem} onPress={openContactPicker}>
              <View style={styles.attachIconWrap}>
                <UserIcon size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.attachGridText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{t("dm.attachContact")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachGridItem} onPress={showMap}>
              <View style={styles.attachIconWrap}>
                <Icon name="locate" size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.attachGridText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{t("roomMap.title")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Video hapi: videonun alt kenarinin hemen altinda, sohbetin USTUNE
          binmis kucuk bir hap. Yer KAPLAMAZ (bosluk/serit yok) ve yalnizca
          hapin kendisinden tutulunca calisir. Video gizliyken ust barin
          hemen altinda durur. Bu alan (sohbet sutunu) zaten videonun alt
          kenarindan basladigi icin hap en ustte (top: 0) durur ve video
          kuculup buyudukce kendiliginden onunla birlikte hareket eder. */}
      {!fullscreenVideo && (
        <View style={styles.videoPillTouch} {...showVideoPanResponder.panHandlers}>
          <View style={styles.showVideoHandle} />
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
          topOffset={topBarHeight + (videoHidden ? 0 : videoNaturalHeight ?? 0)}
          fullTopOffset={topBarHeight}
          onClose={() => setEmojiPanelVisible(false)}
        />
      )}

      {quickCaptureActive && cameraPermission?.granted && (
        <Animated.View
          style={[
            styles.quickCameraOverlay,
            // Kullanici: "videonun altına video yoksa üst barın altına kadar
            // yükselebilicek sekilde" - EmojiKeyboardPanel/RoomSettingsSheet'teki
            // AYNI topOffset formulu, ama SURUKLEME YOK (kullanici: "1 hayır").
            // DIKKAT: "top" DEGIL "height" kullaniliyor - bu View'in en yakin
            // konumlu (position:relative) ebeveyni EKRANIN KENDISI DEGIL,
            // mesaj listesini saran ic ice bir sarmalayici (o da zaten
            // video'nun hemen altindan basliyor) - "top" versek BU
            // EBEVEYNE GORE ikinci kez video yuksekligini EKLERDI (cift
            // sayim). "height" + "bottom:0" (bkz. asagidaki stil) ise
            // EmojiKeyboardPanel'deki gibi SADECE ekranin gercek altina
            // (bottom:0 zincirle en disa kadar tasiniyor) ve kendi
            // yuksekligine bagli - ebeveynin konumundan BAGIMSIZ, dogru.
            // Yukseklik videonun acik olma oranindan gelir - suruklerken
            // parmagi takip eder, birakinca en yakin hale oturur.
            {
              height: videoCollapseAnim.interpolate({ inputRange: [0, 1], outputRange: [camHiddenHeight, camShownHeight], extrapolate: "clamp" }),
              transform: [{ translateY: camExtraY }],
            },
          ]}
        >
          <CameraView ref={cameraRef} style={styles.quickCameraView} facing={quickCameraFacing} flash={quickCameraFlash} onCameraReady={handleQuickCameraReady} />
          <View style={styles.quickCameraDragHandleWrap} {...camDragPanResponder.panHandlers}>
            <View style={styles.quickCameraDragHandle} />
          </View>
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
        </Animated.View>
      )}

      <GifFromVideoSheet uri={gifVideoUri} onClose={() => setGifVideoUri(null)} onCreated={async (gifUrl) => setCustomGifs(await addCustomGif(gifUrl))} />
      <SendVideoSheet
        visible={videoQueue.length > 0}
        uri={videoQueue[0]?.uri ?? null}
        uploading={uploadingVideo}
        uploadProgress={videoUploadProgress}
        onCancel={() => setVideoQueue((prev) => prev.slice(1))}
        onSend={(caption, meta) => sendPickedVideo(videoQueue[0].uri, videoQueue[0].mimeType, caption, meta?.viewOnce)}
      />

      <GalleryPickerModal
        visible={galleryPickerVisible}
        onClose={() => setGalleryPickerVisible(false)}
        onConfirm={handleGalleryPickerConfirm}
        roomAnchor={roomAnchor}
      />

      <LocationPickerModal
        visible={locationPickerVisible}
        onClose={() => setLocationPickerVisible(false)}
        onConfirm={handleLocationPickerConfirm}
        roomAnchor={roomAnchor}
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
        roomAnchor={roomAnchor}
      />

      <PollComposerModal
        visible={pollComposerVisible}
        sending={sendingPoll}
        onCancel={() => setPollComposerVisible(false)}
        onSend={sendPoll}
        roomAnchor={roomAnchor}
      />

      {/* Kisi secici - FriendsScreen'in KENDISI roomAnchor BILMIYOR (baska
          navigasyon akislarinda da kullanilan paylasimli bir ekran), bu
          yuzden sarmalayici secimi DOGRUDAN burada yapiliyor (digerleri
          gibi FriendsScreen.tsx'e dokunmaya gerek yok). */}
      {contactPickerVisible &&
        (() => {
          const friendsScreen = (
            <FriendsScreen
              onBack={() => setContactPickerVisible(false)}
              onOpenDM={() => {}}
              onOpenParticipant={() => {}}
              inviteMode
              hideInviteExtras
              excludeUserIds={[]}
              headerTitle={t("dm.contactPickerTitle")}
              confirmButtonLabel={(count) => t("dm.contactShareSendCount", { count })}
              compactTop
              onSendInvites={sendContacts}
            />
          );
          return (
            <RoomAnchoredSheet visible={contactPickerVisible} onClose={() => setContactPickerVisible(false)} {...roomAnchor}>
              {friendsScreen}
            </RoomAnchoredSheet>
          );
        })()}

      {!!forwardRoomMessage && (
        <RoomAnchoredSheet visible onClose={() => setForwardRoomMessage(null)} {...roomAnchor}>
          <FriendsScreen
            onBack={() => setForwardRoomMessage(null)}
            onOpenDM={() => {}}
            onOpenParticipant={() => {}}
            inviteMode
            hideInviteExtras
            excludeUserIds={[]}
            headerTitle={t("dm.forwardTitle")}
            confirmButtonLabel={(count) => t("dm.forwardSendCount", { count })}
            compactTop
            includeGroups
            onSendInvites={sendRoomForward}
          />
        </RoomAnchoredSheet>
      )}

      {voice.error && <Text style={styles.errorText}>{voice.error}</Text>}
        </View>
        )}
      </View>

      <MediaPickerSheet
        visible={pickerVisible}
        onClose={() => {
          setPickerVisible(false);
          setPickerYouTubeUrl(null);
        }}
        onSelect={selectSource}
        relatedVideosFor={pollRelatedVideoId}
        youtubeStartUrl={pickerYouTubeUrl}
        playlistTabOverride={quickPlaylistTab}
        onPlaylistTabChange={changeQuickPlaylistTab}
        openOnPlaylist={pickerOnPlaylist}
      />
      <RoomMapSheet
        visible={mapVisible}
        onClose={() => setMapVisible(false)}
        markers={mapMarkers}
        hiddenCount={hiddenParticipantCount}
      />
      <ParticipantsModal
        visible={participantsVisible}
        onClose={() => setParticipantsVisible(false)}
        participants={room.participants}
        mySocketId={socket.id}
        isHost={isHost}
        isModerator={isModerator}
        onMuteParticipant={muteParticipant}
        onLongPressParticipant={openProfileOptions}
        onPressParticipant={(p) => openParticipantProfile({ userId: p.userId, socketId: p.socketId, name: p.name, handle: p.handle })}
        onToggleOwnMic={handleMicPress}
        micOnBySocket={socket.id ? { ...voice.remoteMicOn, [socket.id]: voice.connected && !voice.muted } : voice.remoteMicOn}
        speakingSocketIds={voice.speakingIds}
        topOffset={topBarHeight + (videoHidden ? 0 : videoNaturalHeight ?? 0)}
        fullTopOffset={topBarHeight}
        onExpandedChange={setParticipantsExpanded}
        friendIds={friendIds}
        onInvite={() => setInviteFriendsVisible(true)}
        onShowMap={() => {
          // Kullanici: "Harita ikonuna basinca bir sayfaya gitmiyor muyuz" -
          // Katilimcilar paneli (TRANSPARENT bir Modal - bkz. yukarisi)
          // ACIK kalirsa, kendi alt yarisindaki opak panel Harita'nin
          // (AYNI zamanda acik, opak ama DAHA ONCE monte edilmis) ekraninin
          // UZERINE biniyordu. Davet Et'te bu sorun yok cunku o modal
          // (FriendsScreen) "transparent" DEGIL. Harita gercekten AYRI bir
          // sayfaya gecis gibi davransin diye Katilimcilar'i once kapatiyoruz.
          setParticipantsVisible(false);
          showMap();
        }}
      />
      {/* Davet et - VoiceCallScreen.tsx "Arama Ekle" ve DMScreen.tsx kisi
          secici (hideInviteExtras) ile BIREBIR AYNI gorunum: ust tabaki
          yuzen Arkadaslar/Son Zamanlarda/Paylas hapi yerine duz baslik +
          geri oku, altta ayni sekme cubugu (bkz. FriendsScreen.tsx). */}
      <Modal visible={inviteFriendsVisible} animationType="slide" onRequestClose={() => setInviteFriendsVisible(false)} statusBarTranslucent>
        <FriendsScreen
          onBack={() => setInviteFriendsVisible(false)}
          onOpenDM={() => {}}
          onOpenParticipant={() => {}}
          inviteMode
          hideInviteExtras
          headerSendButton
          headerTitle={t("room.inviteScreenTitle")}
          excludeUserIds={room.participants.map((p) => p.userId).filter((id): id is string => Boolean(id))}
          onSendInvites={sendRoomInvites}
          roomCode={room.code}
          roomTitle={room.title}
        />
      </Modal>
      <RoomSettingsSheet
        visible={settingsVisible}
        onClose={() => setSettingsVisible(false)}
        isHost={isHost}
        canManageMic={isHost || isModerator}
        privacy={room.privacy}
        playbackMode={room.playbackMode}
        autoTranslateChat={myAutoTranslate}
        onChangePrivacy={changePrivacy}
        onChangePlaybackMode={changePlaybackMode}
        onToggleAutoTranslate={toggleAutoTranslate}
        isAdult={room.isAdult}
        onToggleAdult={toggleAdult}
        hideAdultContent={myHideAdultContent}
        onToggleHideAdultContent={toggleMyHideAdultContent}
        micOpenToAll={room.micOpenToAll}
        onSetMicOpenToAll={setRoomMicLock}
        onLeaveVoice={voice.leave}
        voiceVolume={voiceVolume}
        onVoiceVolumeChange={handleVoiceVolumeChange}
        onVoiceVolumeLive={(v) => voice.setRemoteVolume(v)}
        videoVolume={videoVolume}
        onVideoVolumeChange={handleVideoVolumeChange}
        onVideoVolumeLive={(v) => playerRef.current?.setVolume(v)}
        topOffset={topBarHeight + (videoHidden ? 0 : videoNaturalHeight ?? 0)}
        layoutTopOffset={topBarHeight + (videoNaturalHeight ?? 0)}
        fullTopOffset={topBarHeight}
      />

      <VideoSettingsSheet
        visible={videoSettingsVisible}
        onClose={() => setVideoSettingsVisible(false)}
        source={room.playback.source}
        videoHidden={videoHidden}
        onToggleHideVideo={toggleHideVideo}
        canChangeSpeed={isHost}
        playbackRate={room.playback.playbackRate}
        onChangePlaybackRate={changePlaybackRate}
        videoQuality={videoQuality}
        onChangeVideoQuality={changeVideoQuality}
        subtitlesEnabled={subtitlesEnabled}
        onToggleSubtitles={toggleSubtitles}
        subtitlesAvailable={subtitlesAvailable}
        dubTracks={dubTracks}
        selectedDubIndex={selectedDubIndex}
        onChangeDubTrack={changeDubTrack}
        videoResolution={videoResolution}
        hideAdultContent={myHideAdultContent}
        onToggleHideAdultContent={toggleMyHideAdultContent}
        muteOtherAudio={muteOtherAudio}
        onToggleMuteOtherAudio={toggleMuteOtherAudio}
      />

      <MessageOptionsSheet
        visible={!!optionsMessage}
        message={optionsMessage}
        onClose={closeMessageOptions}
        onCopy={copyOptionsMessage}
        onReply={replyToOptionsMessage}
        onReport={reportOptionsMessage}
        onEdit={optionsMessageEditable ? editOptionsMessage : undefined}
        onForward={optionsMessageForwardable ? forwardOptionsMessage : undefined}
        onDelete={optionsMessageIsMine ? deleteOptionsMessage : undefined}
        onSelectEmoji={reactToOptionsMessageWithEmoji}
      />

      <ProfileOptionsSheet
        visible={!!profileOptionsTarget}
        target={liveProfileOptionsTarget}
        isHost={isHost && !isProfileOptionsTargetSelf}
        canManageMicTarget={Boolean(
          liveProfileOptionsTarget && !isProfileOptionsTargetSelf && (isHost || isModerator) && !liveProfileOptionsTarget.isHost
        )}
        canModerateTarget={Boolean(
          liveProfileOptionsTarget &&
            !isProfileOptionsTargetSelf &&
            (isHost || (isModerator && !liveProfileOptionsTarget.isModerator && !liveProfileOptionsTarget.isHost))
        )}
        targetInRoom={profileOptionsTargetInRoom}
        verticalCenterBand={{
          top: participantsExpanded ? topBarHeight : topBarHeight + (videoHidden ? 0 : videoNaturalHeight ?? 0),
          bottom: 0,
        }}
        onClose={closeProfileOptions}
        onOpenProfile={openParticipantProfile}
        onMakeLeader={(t) => t.socketId && makeLeader(t.socketId)}
        onMakeModerator={makeModerator}
        onRemoveModerator={removeModerator}
        onKick={(t) => t.socketId && kick(t.socketId)}
        onDisableMic={(t) => t.socketId && muteParticipant(t.socketId, true)}
        onEnableMic={enableMicFromProfile}
        onDisableChat={disableChatFromProfile}
        onEnableChat={enableChatFromProfile}
        onToggleLocalMute={isProfileOptionsTargetSelf ? undefined : toggleLocalMute}
        onToggleLocalChatMute={isProfileOptionsTargetSelf ? undefined : toggleLocalChatMute}
        onSendFriendRequest={isProfileOptionsTargetSelf ? undefined : sendFriendRequestFromProfile}
        onCancelFriendRequest={isProfileOptionsTargetSelf ? undefined : cancelFriendRequestFromProfile}
        onRemoveFriend={isProfileOptionsTargetSelf ? undefined : removeFriendFromProfile}
        onBlock={isProfileOptionsTargetSelf ? undefined : blockFromProfile}
        onUnblock={isProfileOptionsTargetSelf ? undefined : unblockFromProfile}
        onReport={isProfileOptionsTargetSelf ? undefined : reportParticipant}
      />

      {kickLastTarget && (
        <Pressable style={styles.kickLastBackdrop} onPress={() => setKickLastTarget(null)}>
          <Pressable style={styles.kickLastCard} onPress={() => {}}>
            <View style={styles.kickLastAvatarWrap}>
              <Avatar name={kickLastTarget.name} avatarUrl={kickLastTarget.avatarUrl} size={68} ring={false} />
              <View style={styles.kickLastBadge}>
                <GloveOutlineIcon size={16} color="#FFFFFF" />
              </View>
            </View>
            <Text style={styles.kickLastName} numberOfLines={1}>
              {kickLastTarget.name}
            </Text>
            {!!kickLastTarget.handle && (
              <Text style={styles.kickLastHandle} numberOfLines={1}>
                @{kickLastTarget.handle}
              </Text>
            )}
            <Text style={styles.kickLastText}>{t("room.kickLastConfirm", { name: kickLastTarget.name })}</Text>
            <TouchableOpacity style={styles.kickLastCheckRow} onPress={() => setKickLastDontShow((v) => !v)} activeOpacity={0.7}>
              <View style={[styles.kickLastCheckBox, kickLastDontShow && styles.kickLastCheckBoxOn]}>
                {kickLastDontShow && <Check size={16} color="#0B1B33" strokeWidth={3.6} />}
              </View>
              <Text style={styles.kickLastCheckText}>{t("room.dontShowAgain")}</Text>
            </TouchableOpacity>
            <View style={styles.kickLastButtons}>
              <TouchableOpacity style={[styles.kickLastButton, styles.kickLastButtonCancel]} onPress={() => setKickLastTarget(null)} activeOpacity={0.8}>
                <Text style={styles.kickLastButtonText}>{t("common.cancel")}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.kickLastButton, styles.kickLastButtonKick]} onPress={confirmKickLast} activeOpacity={0.8}>
                <Text style={styles.kickLastButtonText}>{t("profileOptions.kick")}</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      )}

      {inviteAllIds && (
        <Pressable style={styles.kickLastBackdrop} onPress={() => setInviteAllIds(null)}>
          <Pressable style={styles.kickLastCard} onPress={() => {}}>
            <View style={styles.inviteAllIconCircle}>
              <PlaneOutlineIcon size={32} color="#0B1B33" />
            </View>
            <Text style={styles.kickLastName}>{t("room.inviteAllTitle")}</Text>
            <Text style={styles.kickLastText}>{t("room.inviteAllConfirm", { count: inviteAllIds.length })}</Text>
            <TouchableOpacity style={styles.kickLastCheckRow} onPress={() => setInviteAllDontShow((v) => !v)} activeOpacity={0.7}>
              <View style={[styles.kickLastCheckBox, inviteAllDontShow && styles.kickLastCheckBoxOn]}>
                {inviteAllDontShow && <Check size={16} color="#0B1B33" strokeWidth={3.6} />}
              </View>
              <Text style={styles.kickLastCheckText}>{t("room.dontShowAgain")}</Text>
            </TouchableOpacity>
            <View style={styles.kickLastButtons}>
              <TouchableOpacity style={[styles.kickLastButton, styles.kickLastButtonCancel]} onPress={() => setInviteAllIds(null)} activeOpacity={0.8}>
                <Text style={styles.kickLastButtonText}>{t("common.cancel")}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.kickLastButton, styles.inviteAllButtonSend]} onPress={confirmInviteEveryone} activeOpacity={0.8}>
                <Text style={[styles.kickLastButtonText, styles.inviteAllButtonSendText]}>{t("room.inviteScreenTitle")}</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      )}

    </View>
    </KeyboardAvoidingView>
  );
}

// Hazir "boxing-glove" ikonunun ici bos hali yok - ayni sekil (yumruk,
// basparmak, bilek bandi) cizgiyle elle cizildi. "+" kutusunda ve "son gireni
// at" uyari kartinda kullanilir.
function GloveOutlineIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4.6 16.3C3.6 15.8 3.2 14.9 3.2 13.8V8.3C3.2 6.2 4.9 5.1 7.5 5.1H12c2 0 3.4.6 4.3 1.6v9c0 2.1-1.3 3.4-3.5 3.4H8.1a1.9 1.9 0 0 1 0-3.8h2.7M20.6 6.4v9.2"
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// Hazir kagit ucak ikonunun cizgisi kalinlastirilamadigi icin ayni sekil
// 2.5 px cizgiyle elle cizildi. "+" kutusunda ve toplu davet kartinda kullanilir.
function PlaneOutlineIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M21 3.6L3.4 12.3l5.2 2.6M21 3.6l-2.9 15.2-6.3-3M21 3.6L8.6 14.9v5.3l3.2-4.4"
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// "+" kutusundaki ses ikonu: mikrofon ACIKKEN bu yesile doner.
const QUICK_MIC_LIVE_COLOR = "#16A34A";
const QUICK_PLAYLIST_TAB_KEY = "room_quick_playlist_tab";
const INVITE_ALL_SKIP_CONFIRM_KEY = "room_invite_all_skip_confirm";
const KICK_LAST_SKIP_CONFIRM_KEY = "room_kick_last_skip_confirm";

// Mesaj kutusu: satir yuksekligi, tek satirda kutu 48 px olsun diye ust/alt
// ic bosluk, ve kutunun buyuyebilecegi en fazla satir sayisi.
const CHAT_LINE_HEIGHT = 20;
const CHAT_INPUT_PAD = 14;
const CHAT_CLIP_INSET = 8;
const CHAT_MAX_LINES = 10;
const CHAT_MAX_LINES_WITH_REPLY = 6;

const styles = StyleSheet.create({
  // Artik App.tsx'teki paylasilan AppBackground (degrade) arkada duruyor.
  container: { flex: 1, backgroundColor: "transparent" },
  mediaAnimatedFullscreen: { flex: 1 },
  mediaSection: { position: "relative" },
  showVideoHandleWrap: { height: 26, alignItems: "center", justifyContent: "center" },
  // Hapin dokunma alani: hapin kendisinden biraz genis (parmakla tutulabilsin),
  // ama ekran genisliginde bir serit DEGIL. Yerlesimde yer kaplamaz.
  videoPillTouch: { position: "absolute", top: -5, alignSelf: "center", width: 76, height: 22, alignItems: "center", justifyContent: "center", zIndex: 5 },
  showVideoHandle: { width: 44, height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.45)" },
  // Tam ekran yatay modda bu View (video + kontroller) flex:1 ile roomBody'nin
  // (ust bar gizliyken TUM ekranin) kalan butun yuksekligini kaplar.
  mediaSectionFullscreen: { flex: 1 },
  nowPlayingBarOverlay: { position: "absolute", left: 0, right: 0, bottom: 0 },
  fullscreenCaptionBar: {
    position: "absolute",
    left: 14,
    right: 14,
    bottom: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  // NowPlayingBar gorunurken altyazi onunla cakismasin diye yukari alinir.
  fullscreenCaptionBarRaised: { bottom: 78 },
  fullscreenChatStrip: { position: "absolute", left: 0, right: 0, bottom: 0, height: FULLSCREEN_CHAT_STRIP_H, overflow: "hidden" },
  fullscreenChatBand: { backgroundColor: "rgba(0,0,0,0.55)" },
  // Genis tutulur ki uzun mesaj satir kirmadan/kesilmeden tek satir olcsun.
  fullscreenTickerItem: { position: "absolute", left: 0, top: 0, bottom: 0, width: 6000, flexDirection: "row", alignItems: "center" },
  fullscreenChatStripPill: { backgroundColor: "rgba(0,0,0,0.55)", paddingHorizontal: 12, paddingVertical: 5, borderRadius: 10, overflow: "hidden" },
  fullscreenChatStripText: { color: "#FFFFFF", fontSize: 14, lineHeight: 20 },
  fullscreenCaptionText: { color: "#FFFFFF", fontSize: 13, lineHeight: 18 },
  fullscreenCaptionName: { fontWeight: "700", color: theme.accent },
  adultBlurFallbackBg: { backgroundColor: theme.surface },
  adultBlurHint: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 16,
  },
  adultBlurText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700", textAlign: "center" },
  adultBlurSubtext: { color: "rgba(255,255,255,0.7)", fontSize: 12, textAlign: "center" },
  // Video kontrol panelindeki (VideoControlsOverlay.tsx "frame" stili) AYNI
  // koyu gri/siyah hap cercevesi - rengi orada da burada da ayni kalsin diye.
  adultSkipBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(20,18,16,0.95)",
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 24,
    marginTop: 4,
  },
  adultSkipBtnDisabled: { backgroundColor: "rgba(80,78,76,0.95)" },
  adultSkipBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  topBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingTop: st(44),
    paddingBottom: 4,
    // Artik App.tsx'teki paylasilan AppBackground (degrade) arkada duruyor -
    // videoColFullscreen'in AKSINE (bkz. asagisi) burasi video degil, ust
    // bar oldugu icin seffaf kalip degradeyle kaynasmasi tercih edildi.
    backgroundColor: "transparent",
  },
  // PC'de telefonun ust cenitk/durum cubugu boslugu olan paddingTop:50
  // gereksiz - masaustunde makul bir ust bosluk yeterli.
  topBarDesktop: { paddingTop: 18, paddingHorizontal: 24 },
  // Telefon genisliginde (varsayilan): tek sutun, video ustte, sohbet altta -
  // eskisiyle BIREBIR ayni gorunum (roomBody/videoCol'un ekstra stili yok).
  // PC genisliginde (roomBodyDesktop): video solda buyuk, sohbet saginda
  // sabit genislikte bir panel - ayni JSX, sadece duzen yonu degisiyor.
  roomBody: { flex: 1 },
  roomBodyDesktop: { flexDirection: "row" },
  videoColDesktop: { flex: 1, paddingHorizontal: 24, paddingTop: 16 },
  videoColFullscreen: { flex: 1, justifyContent: "center", backgroundColor: theme.bg },
  // chatCol mobilde FlatList'in flex:1 ile kalan yuksekligi doldurabilmesi
  // icin kendisi de flex:1 olmali (eskiden FlatList dogrudan ana flex:1
  // konteynerin cocuguydu, simdi bir katman daha icerde oldugu icin bu
  // flex:1 zincirinin kopmamasi gerekiyor).
  chatCol: { flex: 1 },
  chatColDesktop: {
    // DIKKAT: "flex: 0" yerine ayri ayri flexGrow/flexShrink/flexBasis
    // yaziliyor - "flex:0" RN-web'de flexBasis'i "0%" yapiyor, bu da
    // kardes elemanla genislik paylasirken "width:380"i TAMAMEN gecersiz
    // kiliyor (flex-basis tanimliyken width yoksayilir) ve panel 0
    // genislige cokup icerigi disari tasiriyordu. flexBasis'i dogrudan
    // 380 vermek bu sorunu kesin cozuyor.
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 380,
    width: 380,
    borderLeftWidth: 1,
    borderColor: theme.border,
    paddingTop: 8,
  },
  iconTouch: { width: 32, height: 30, justifyContent: "center", alignItems: "center" },
  // Carpinin cizimi kendi karesinin yarisi kadar, bu yuzden digerlerinden
  // buyuk (36) cizilir: gorunen yuksekligi 21. Diger ikonlarla TAM ayni
  // yukseklikte (24) iken kosegenleri yuzunden goze fazla buyuk geliyordu
  // (kullanici istegi). Kutu 32'de kalirsa ikon 32'ye sikistiriliyor, bu
  // yuzden kutu buyutulup eksi kenar boslugu ile yerlesimdeki yeri korunur.
  iconTouchClose: { width: 36, height: 36, margin: -2 },
  // Cark ve buyutec, kesirli boyutlari yuzunden digerlerinden bir ekran
  // pikseli asagida kaliyordu - bes ogenin ortasi AYNI cizgide olsun diye.
  iconTouchNudge: { transform: [{ translateY: -1 / 3 }] },
  // Logo, ikonlarla AYNI cizgide (ust ve alt kenari ayni) dursun diye.
  topBarLogoNudge: { transform: [{ translateY: -1 }] },
  topIconDim: { opacity: 0.35 },
  // Kullanici: "luna logosunu 5 px yukarı kaydır".
  topBarLogoSlot: { width: 32, height: 30, justifyContent: "center", alignItems: "center" },
  pollBanner: {
    marginHorizontal: 12,
    marginTop: 6,
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  pollHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  pollTitle: { color: theme.text, fontSize: 13, fontWeight: "700" },
  pollTimer: { color: theme.accentBright, fontSize: 13, fontWeight: "700" },
  pollOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: theme.surfaceAlt,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "transparent",
  },
  pollOptionActive: { borderColor: theme.accent },
  pollOptionText: { color: theme.text, fontSize: 12, flex: 1, marginRight: 8 },
  pollOptionVotes: { color: theme.textMuted, fontSize: 12, fontWeight: "700" },
  pollAddLink: { color: theme.info, fontSize: 12, fontWeight: "600", textAlign: "center", marginTop: 2 },
  chatList: { flex: 1 },
  voiceSquare: {
    position: "absolute",
    top: 10,
    right: 12,
    zIndex: 5,
    width: 40,
    borderRadius: 11,
    // Kullanici istegi: beyaz kare, gece mavisi ikon.
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
  },
  voiceSquareItem: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  // Kenara kuculmus halde kutunun gorunen serit kismi (dokununca geri acilir).
  voiceSquareEdgeTab: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, zIndex: 2, backgroundColor: "#FFFFFF", justifyContent: "center", paddingLeft: 0 },
  voiceSquareItemBelow: { marginTop: 2 },
  voiceSquareMicWrap: { width: 32, height: 32, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  // Mikrofon ACIKKEN ikonun arkasi acik mavi olur.
  voiceSquareMicLive: { backgroundColor: "#7DD3FC" },
  // paddingTop: ilk sohbet satiri (orn. "... odaya katildi") videoyu gizleme
  // hapinin (videoPillTouch; ekranda olculdu: cubugun alt kenari listenin 4.5 px icinde)
  // tam 5 px ALTINDAN baslar; onceden (4) hapin arkasina giriyordu.
  // Son mesajla mesaj bari arasi toplam 10 (kullanici istegi; kisi, grup, oda ayni).
  chatContent: { paddingHorizontal: 12, paddingTop: 9.5, paddingBottom: 5, gap: 6 },
  // Rave'deki gibi balonsuz, duz metin sohbet: gelen mesajlarda avatar solda,
  // isim+metin tek satirda ic ice ("Isim: metin"); kendi mesajlarimizda
  // isim gosterilmez, metin saga yaslanir, avatar sagda. Satir HER ZAMAN
  // "flex-start" (en ustten hizali) - tek/coklu satir ayrimi messageTextCol'un
  // minHeight+justifyContent kombinasyonuyla saf CSS ile cozuluyor (bkz. o
  // stilin yorumu). position:"relative" kaydirinca beliren reply ikonuna
  // (replyHint) referans nokta saglamak icin.
  messageRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, alignSelf: "flex-start", maxWidth: "88%", position: "relative" },
  messageRowOwn: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    alignSelf: "flex-end",
    maxWidth: "88%",
    justifyContent: "flex-end",
    position: "relative",
  },
  // Ayni gondericiden arka arkaya gelen mesajlarda avatar sadece grubun
  // ilkinde gosterilir - devam eden satirlar avatarin genisligi kadar
  // bosluk birakip metnin hizasini korur (Rave'deki gruplama davranisi).
  // Gruplanmis (ayni gonderenden art arda gelen) mesajlarda avatar GERCEKTEN
  // render ediliyor ama gorunmez - "width: 32" gibi sabit bir yedek kutu
  // DEGIL, boylece halka/arkadas cercevesi yuzunden degisen gercek genislikle
  // (bkz. Avatar.tsx) HER ZAMAN birebir ayni kaliyor (kayma yapmiyor).
  avatarHidden: { opacity: 0 },
  // ParticipantsModal.tsx avatarWrap/hostBadge/moderatorBadge ile AYNI
  // konumlandirma, sadece 32'lik sohbet avatarina oranli kucultulmus.
  chatAvatarWrap: { position: "relative" },
  chatHostBadge: { position: "absolute", top: -12, left: 0, right: 0, alignItems: "center" },
  chatModeratorBadge: { position: "absolute", bottom: -2, right: -2 },
  // GroupChatScreen.tsx'teki mesaj balonu stilleriyle BIREBIR AYNI (kullanici:
  // "buraya atılan mesajlarda gruptaki mesajlarla birebir aynısı şeklinde
  // görünsün") - sabit renkler (ROOM_BUBBLE_MINE_COLOR vb.) kasitli olarak
  // theme.* token'lari DEGIL, oradaki TAM AYNI hex degerler.
  bubbleCol: { maxWidth: "75%" },
  // Fotograf/video/GIF balonu sabit genisliktedir (286). Sutunun %75 siniri
  // cogu telefonda bundan DAR kaldigi icin balon sutundan tasip kayiyordu
  // (kendi mesajlarinda ekranin sag kenarindan disari). Bu balonlarda sinir
  // kaldirilir; balon satirin tamamini kullanabilir.
  messageRowWideMedia: { maxWidth: "100%" },
  bubbleWrap: { position: "relative" },
  // GroupChatScreen.tsx ile AYNI: alt kenara asili tepki kutusu sonraki
  // mesajin ustune binmesin diye.
  bubbleWrapWithReaction: { marginBottom: 13 },
  // Kullanici: duz METIN mesajlarinda soldan 5px, SAGDAN 9px (medya turu
  // kartlarda - foto/konum/dosya/anket/kisi/muzik/video/gif - 3px kaldi,
  // bkz. asagidaki bubbleXxxPad'ler). Bu temel bubble stili SADECE duz metin
  // mesajlarinda kullaniliyor (bubblePad undefined oldugunda, bkz.
  // ChatBubbleRow'daki bubblePad hesaplamasi) - kind'li mesajlarda
  // bubbleXxxPad bunun UZERINE yazarak gecersiz kiliyor. Alt (paddingBottom)
  // BILEREK eski 8 degerinde birakildi - saatin (metaRow) GERCEK konumu
  // bubble'in PaddingBottom'undan geliyor, degistirilirse saat de kayar.
  bubble: { paddingLeft: 5, paddingRight: 9, paddingTop: 5, paddingBottom: 8, borderRadius: 8, position: "relative" },
  bubbleMineFirst: { borderTopRightRadius: 0 },
  bubbleTheirsFirst: { borderTopLeftRadius: 0 },
  bubbleTailSvg: { position: "absolute", top: 0 },
  bubbleTailSvgMine: { right: -6 },
  bubbleTailSvgTheirs: { left: -6 },
  bubbleMine: { backgroundColor: ROOM_BUBBLE_MINE_COLOR },
  bubbleTheirs: { backgroundColor: ROOM_BUBBLE_THEIRS_COLOR },
  // Yalnizca emojilerden olusan mesaj (2+ emoji): emojiler KENDI yazi
  // kutusunda, saat boslugu ayri bir kutuda durur. Satir yuksekligi genis
  // tutulur ki telefonda emojinin ustu kesilmesin.
  emojiRunRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end" },
  emojiRunText: { color: "#FFFFFF", fontSize: 20, lineHeight: 28, flexShrink: 1, paddingRight: 2 },
  bubbleLink: { color: "#7DD3FC", textDecorationLine: "underline" },
  bubbleText: { color: ROOM_BUBBLE_TEXT_COLOR, fontSize: 16, lineHeight: 21 },
  // TypingBubble icindeki zipliyan 3 nokta - duz metin bubbleText yerine.
  // Kullanici: "yazıyor balonunun yüksekliği pp ile aynı olmalıydı" -
  // paddingTop/paddingBottom (nokta yuksekligi 6 ile birlikte TOPLAM balon
  // yuksekligini yanindaki avatarin boyuyla (32) ayni yapacak sekilde
  // hesaplandi) BILEREK uzun-yazim (longhand) kullanildi: "bubble" stilinde
  // ZATEN paddingTop/paddingBottom/paddingLeft/paddingRight var, array
  // merge'de paddingVertical/paddingHorizontal GIBI farkli isimli bir
  // kisayol bunlarin UZERINE yazamiyor (react-native-web'de shorthand'lar
  // longhand'i gecersiz kilmiyor) - ayni ALAN ADLARI kullanilarak garanti
  // altina alindi.
  typingBubblePad: { paddingLeft: 12, paddingRight: 12, paddingTop: 13, paddingBottom: 13 },
  typingDotsRow: { flexDirection: "row", gap: 4 },
  typingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: ROOM_BUBBLE_TEXT_COLOR },
  mediaCaption: { color: ROOM_BUBBLE_TEXT_COLOR, fontSize: 15, lineHeight: 20, marginTop: 5, marginBottom: 4, marginHorizontal: 8, maxWidth: 264 },
  // GroupChatScreen.tsx'teki AYNI isimli stillerle BIREBIR ayni (satir ici
  // saat duzeni - bkz. ChatBubbleRow'daki inlineTime).
  // Sesli mesaj (ozel mesajdaki AYNI olculer): satir tum genisligi kaplar,
  // sure solda (dalganin basladigi hizada), saat sagda.
  metaRowVoice: { alignSelf: "stretch", marginTop: -4, marginRight: 0 },
  voiceMetaTime: { color: "rgba(255,255,255,0.65)", fontSize: 11, marginLeft: 38 },
  bubbleVoicePad: { paddingTop: 13, paddingBottom: 10 },
  metaRowInline: { position: "absolute", right: 0, bottom: -2, marginTop: 0, marginRight: 0 },
  metaRowInlineCaption: { position: "absolute", right: 6, bottom: 4, marginTop: 0, marginRight: 0 },
  // Tam "transparent" yeni React Native surumunde ic ice Text'te yok sayilip
  // yazi gorunur kaliyordu (saat cift gorunuyordu) - neredeyse seffaf renk.
  metaInlineSpacer: { fontSize: 11, color: "#FFFFFF01" },
  bubblePlainTextPad: { paddingLeft: 10, paddingRight: 9, paddingTop: 6, paddingBottom: 7 },
  bubbleContentBelowSenderNamePlain: { paddingTop: 22 },
  // left: 7 - kullanici ismin soldan 7px baslamasini istedi, bu ARTIK
  // bubble'in kendi paddingLeft'inden (5 metin / 3 medya) FARKLI/DAHA FAZLA -
  // kasitli: isim, altindaki icerikten (metin/medya) biraz daha ice cekilmis
  // duruyor, hizalama hilesi GEREKMIYOR (bkz. bubbleContentBelowSenderName).
  // lineHeight SABIT (17) ve telefonun "yazi boyutu" ayari bu isme uygulanmaz
  // (allowFontScaling=false): ismin alt kenari hep top(5)+17 = 22'de biter,
  // altindaki fotograf/dosya ismin ustune BINEMEZ (eskiden fotograf ismin
  // alt yarisini kapatiyordu).
  senderName: { position: "absolute", top: 5, left: 7, fontSize: 13, lineHeight: 17, fontWeight: "700", zIndex: 2 },
  // Isim mutlak konumlandigi (yukarisi) icin akistan tamamen cikiyor - bu
  // sarmalayici akisin ILK cocugu oluyor, paddingTop ile ismin ALTINDA
  // kalsin + aralarinda 7px boşluk olsun diye bubble'in kendi paddingTop'una
  // (5) EK OLARAK bu kadar daha iniyor (deneme/olcumle kalibre edildi).
  // 19: balonun ust boslugu (3) + 19 = 22 -> icerik tam ismin alt kenarinda
  // (22) baslar; ustune binmez ama arada fazladan bosluk da kalmaz.
  bubbleContentBelowSenderName: { paddingTop: 19 },
  bubbleLocationPad: { paddingLeft: 3, paddingRight: 3, paddingTop: 5, paddingBottom: 5 },
  bubbleFilePad: { paddingLeft: 3, paddingRight: 3, paddingTop: 5, paddingBottom: 5 },
  bubblePollPad: { paddingLeft: 3, paddingRight: 3, paddingTop: 5, paddingBottom: 5 },
  bubbleContactPad: { paddingLeft: 3, paddingRight: 3, paddingTop: 5, paddingBottom: 5 },
  bubbleMusicPad: { paddingLeft: 3, paddingRight: 3, paddingTop: 5, paddingBottom: 5 },
  // width DEGISMEDI (286 sabit kaliyor) - degistirilirse balonun sag kenari
  // (dolayisiyla saatin/metaRow'un dayandigi kenar) kayar, kullanici "saate
  // dokunma" dedi. Bunun yerine icerideki medyanin kendi boyu (asagidaki
  // ChatImageBubble/VideoMessageBubble/GifMessageBubble cagrilarindaki
  // size={280}) 272'den 280'e BUYUTULDU: 280 + paddingLeft(3) +
  // paddingRight(3) = 286, balon genisligiyle TAM ORTUSUYOR.
  // Cerceve her yanda ESIT (3 px); fotografin kosesi (5) cercevenin kosesiyle
  // (8) ayni merkezli - kullanici: "fotoğraf kenarları çerçeve kenarlarıyla
  // aynı olmalı ki yapay durmasın".
  bubblePhotoPad: { paddingLeft: 3, paddingRight: 3, paddingTop: 3, paddingBottom: 3, width: 286 },
  // Kullanici: "foto/video/gif altinda mesaj (caption) YOKSA alt bosluk 3px
  // olsun, VARSA degistirme" - video'nun captionLU hali de bubblePhotoPad
  // kullandigi icin (yukarisi) paddingBottom'u DOGRUDAN degistiremeyiz, bu
  // yuzden SADECE caption'siz durumda (ChatBubbleRow'da hasMediaCaption
  // false iken) bubblePad'in UZERINE binen ayri bir stil.
  bubblePhotoNoCaptionPad: { paddingBottom: 3 },
  bubbleStickerNoBg: { backgroundColor: "transparent", padding: 0 },
  bubbleReplyQuote: {
    backgroundColor: "rgba(255,255,255,0.14)",
    borderLeftWidth: 3,
    borderLeftColor: "rgba(255,255,255,0.85)",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginHorizontal: -3,
    marginBottom: 4,
  },
  // marginHorizontal:-3 yukarisi, medya turu balonlarin paddingRight'ina (3)
  // gore kalibre edildi (3+(-3)=0, bubble'in TAM kenarina kadar bleed eder).
  // Duz METIN mesajlarinda paddingRight artik 9 oldugu icin bu sadece 6px
  // (9-3) sag bosluk birakiyordu - kullanici: "cevap bloğunun sağ boşluğu
  // 3 px olsun". marginRight -6 ile net 3px'e cekildi (9+(-6)=3), marginLeft
  // DOKUNULMADI (sol icin ayri bir sikayet yoktu).
  bubbleReplyQuoteTextGap: { marginRight: -6 },
  // marginRight: +1 - saatin (metaRow, alignSelf:"flex-end" ile bubble'in SAG
  // kenarina yaslaniyor) bubble kenarina olan GERCEK mesafesi net 1px'ten
  // net 4px'e cikti - kullanici: "mesaj saatlerini 3 px daha sola kaydır"
  // (eskiden paddingRight(3)+marginRight(-2)=1, simdi 3+1=4). Bu temel deger
  // paddingRight=3 olan TUM kind'li/medya balonlari (konum/dosya/anket/
  // kisi/muzik/foto, overlay'siz akislar) icin gecerli. Duz METIN
  // mesajlarinda paddingRight 9 oldugu icin AYNI net 4px'i tutturmak icin
  // AYRI bir deger gerekiyor - bkz. asagidaki metaRowTextGap (9+(-5)=4).
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3, marginRight: 1, alignSelf: "flex-end" },
  // Sadece duz metin mesajlarinda (bubblePad undefined oldugunda) styles.metaRow'un
  // marginRight'ini EZER.
  metaRowTextGap: { marginRight: -5 },
  // SADECE altyazili (hasMediaCaption=true, yani SADECE caption'li video)
  // akista styles.metaRow'un marginRight'ini EZER - kullanici: "altlarında
  // yazı olduğundaki saati 3 px sola kaydır". Bu akis bubblePhotoPad
  // (paddingRight=3) kullandigi icin eski net mesafe 3+1=4 idi, +3 ile 7
  // oldu (marginRight: 7-3=4).
  metaRowCaptionGap: { marginRight: 4 },
  // right degerleri 3px ARTIRILDI (8->11, 10->13) - kullanici: "mesaj
  // saatlerini 3 px daha sola kaydır" (bunlar mutlak konumlu oldugu icin
  // metaRow'un marginRight hilesine degil, dogrudan "right" degerine
  // bagli). metaRowPhotoOverlay (foto/video-caption'siz/gif - "bu uc"):
  // kullanici AYRICA bunu 3px daha sola (11->14), 3px asagi (8->5), sonra
  // 5px saga (14->9), sonra TEKRAR 4px saga (9->5) kaydirmasini istedi.
  metaRowPhotoOverlay: {
    position: "absolute",
    bottom: 5,
    right: 5,
    marginTop: 0,
    backgroundColor: "rgba(0,0,0,0.45)",
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  // Tepkisi olan duz metin mesajlarinda saati normal akistan cikarip
  // balonun en alt-sag kosesine iter - boylece reactionBox (bkz. asagisi)
  // onun UZERINDE kalir (bkz. ChatBubbleRow'daki metaRow JSX'i). DIKKAT:
  // RN'de HER View varsayilan olarak position:"relative" oldugu icin bu
  // "absolute"nin konumlandigi kutu, DISARIDAKI (40px fazladan paddingi
  // olan) "bubble" DEGIL, metaRow'un GERCEK ebeveyni olan ic icerik
  // sarmalayicisi (bubbleContentBelowSenderName/duz View) - o sarmalayicinin
  // kendi yuksekligi SADECE duz metin icerigi kadar (40'lik ekstra padding'i
  // KAPSAMIYOR). Bu yuzden "bottom" bilerek NEGATIF: sarmalayicinin kendi alt
  // kenarindan ASAGI dogru (bubbleReactionSpace'in ekledigi 40'lik bosluga)
  // itiyor - "-(40 - 4)" = balonun GERCEK alt kenarina 4px kalana kadar.
  metaRowReactionOverlay: { position: "absolute", bottom: -36, right: 9, marginTop: 0 },
  metaRowMusicOverlay: { position: "absolute", bottom: 4, right: 13, marginTop: 0 },
  metaRowPollOverlay: { position: "absolute", bottom: 8, right: 13, marginTop: 0 },
  metaRowContactOverlay: { position: "absolute", bottom: 8, right: 13, marginTop: 0 },
  metaRowFileOverlay: { position: "absolute", bottom: 8, right: 13, marginTop: 0 },
  metaRowStickerOverlay: {
    position: "absolute",
    bottom: 6,
    right: 9,
    marginTop: 0,
    backgroundColor: "rgba(0,0,0,0.45)",
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  metaTime: { color: "rgba(255,255,255,0.65)", fontSize: 11 },
  // Mesajin aldigi (en fazla 3) farkli tepki emojisi - kullanici: "pp'ler
  // olmasa yalnızca tepkiler olsa ve bir kutunun içinde en fazla 3 tane
  // farklı emoji olsa en çok yada ilk atılan emojiler şeklinde" (bkz.
  // ReactionBox/topReactionGroups) - TEK bir cerceve/kutu (GroupChatScreen.
  // tsx'teki reactionBadgeChip ile AYNI siyah dolgu/beyaz kenarlik), icinde
  // birden fazla emoji (2+ kisi ayni emojiyi verdiyse sayi eklenir). Balonun
  // disinda ayri bir satir DEGIL, bubbleWrap'in (position:"relative")
  // icinde, sol-alt kosesine BINEN mutlak konumlu TEK rozet.
  reactionBox: {
    position: "absolute",
    left: 8,
    bottom: -12,
    flexDirection: "row",
    gap: 2,
  },
  reactionBoxChip: {
    height: 19,
    paddingHorizontal: 6,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  // color: emoji glifi kendi rengiyle cizildigi icin etkilemiyor, ama 2+
  // kisi ayni emojiyi verince eklenen sayi (orn. "3") DUZ METIN - varsayilan
  // siyah renkte kalirsa siyah rozet arka planinda GORUNMUYORDU.
  reactionBoxEmoji: { fontSize: 12, color: "#FFFFFF" },
  // reactionBox mutlak konumlu oldugu icin normal akisa KATILMIYOR - balon
  // tepki kutusunu sarmak icin kendiliginden BUYUMUYOR, bu yuzden metnin
  // UZERINE binmemesi icin balonun altina reactionBox'in yuksekligi kadar
  // (yaklasik) ekstra bosluk BIZ ekliyoruz.
  bubbleReactionSpace: { paddingBottom: 40 },
  chatFrom: { color: theme.text, fontSize: 14, fontWeight: "700" },
  translatedHint: { color: theme.accentBright, fontSize: 10, fontWeight: "600", marginTop: 2 },
  systemMsg: { color: theme.textMuted, fontSize: 12, fontStyle: "italic", textAlign: "center" },
  // Mesaji kaydirirken (reply) beliren kucuk ok ikonu - satirin disina,
  // acilan bosluga yerlesiyor (bkz. ChatBubbleRow).
  replyHint: { position: "absolute", top: 0, bottom: 0, width: 20, alignItems: "center", justifyContent: "center" },
  // Yanitlanan mesajin alintisi - gonderilen mesajin hemen ustunde kucuk bir
  // etiket gibi duruyor (Rave'deki yanit onizlemesi).
  replyQuote: {
    backgroundColor: theme.surfaceAlt,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 2,
    alignSelf: "flex-start",
  },
  replyQuoteOwn: { alignSelf: "flex-end" },
  replyQuoteText: { color: theme.textMuted, fontSize: 11, fontStyle: "italic" },
  // Mesaj kutusunun hemen ustunde: "su mesaja yanit yaziyorsun" cubugu.
  // GroupChatScreen.tsx'teki cevap karti ile BIREBIR AYNI olculer.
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
  inputPillWithReply: { flexDirection: "column", alignItems: "stretch", paddingLeft: 0, paddingRight: 0, paddingBottom: 0 },
  inputIconsRow: { flex: 1, minWidth: 0, minHeight: 52, flexDirection: "row", alignItems: "flex-end", gap: 7, paddingLeft: 5, paddingRight: 5 },
  inputIconsRowNormal: { paddingLeft: 0, paddingRight: 0 },
  // Yanit/duzenleme kutusu acikken satirlar ALT ALTA dizilir. Bu satir
  // "flex: 1" ile kalirsa yuksekligi 52'de sabitlenir ve cok satirli yazi
  // yukari tasip yanit kutusunun ustune biner (kullanici: "cevap blogunda
  // mesaj tasma problemi"). Burada yukseklik icerige gore buyur.
  inputIconsRowStacked: { flexGrow: 0, flexShrink: 0, flexBasis: "auto" },
  // replyBar ile AYNI desen - secilen fotograflarin alt barin HEMEN
  // UZERINDE uzanan, yatayda kayan onizleme seridi (bkz. pendingImages).
  // "height" SABIT verilmezse ScrollView (horizontal olsa bile) native'de
  // ust flex sutununun TUM kalan dikey alanini kaplayip sohbet ekranini
  // tamamen oruyordu - bu yuzden yukseklik icerige (44'luk kucuk resim +
  // dikey bosluklar) gore SABITLENIYOR, flexGrow/flexShrink KAPALI.
  pendingImageBar: {
    height: 76,
    flexGrow: 0,
    flexShrink: 0,
    backgroundColor: theme.surfaceAlt,
    borderTopWidth: 1,
    borderColor: theme.border,
  },
  pendingImageBarContent: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  pendingImageThumbWrap: { width: 56, height: 56, borderRadius: 12, overflow: "hidden", position: "relative" },
  pendingImageThumb: { width: 56, height: 56, backgroundColor: theme.surface },
  // Fotografin ustune basilinca beliren cop kovasi katmani - butun
  // onizlemeyi kaplayan yari saydam bir karartma (bkz. PendingImageThumb).
  pendingImageTrashOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  eventRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 4 },
  // Kullanici: "bunun [atilma bildirisi] lacivert bir kutusu olsa" -
  // joinLeaveBadge ile AYNI hap (pill) sekli, ama grimsi surfaceAlt yerine
  // sohbet balonlarindaki (ROOM_BUBBLE_THEIRS_COLOR) AYNI lacivert.
  kickedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: ROOM_BUBBLE_THEIRS_COLOR,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  eventText: { color: theme.textMuted, fontSize: 12, flexShrink: 1 },
  eventBold: { color: theme.text, fontWeight: "700" },
  // "nowPlaying" bildiri karti - RoomQuickCards.tsx'teki kartlarla AYNI
  // ailede: ekranin tam sol/sag kenarina yaslanir (chatContent'in
  // paddingHorizontal:12'si negatif margin ile iptal edilir), kose
  // yuvarlamasi yok, kim degistirdiyse onun avatari + buyuk bir ikon.
  // Kullanici: "kutu lacivert yerine şeffaf olsun, orda bir kutu yokmuş gibi
  // dursun içindeki bilgiler gözüksün" - eskiden ROOM_BUBBLE_THEIRS_COLOR
  // arka planli, ust/alt kenarlikli tam genislikte bir "bar" idi; artik
  // HICBIR arka plan/kenarlik yok, sadece icerik (avatar/ikon/metin/
  // butonlar) video alaninin hemen ustunde yuzuyor.
  settingsCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
  },
  settingsIconWrap: { width: 36, alignItems: "center" },
  settingsTextCol: { flex: 1 },
  settingsValue: { color: theme.text, fontSize: 16, fontWeight: "700" },
  settingsDesc: { color: theme.textMuted, fontSize: 12, marginTop: 1 },
  // GroupChatScreen.tsx'teki inputBar ile BIREBIR AYNI degerler - mikrofon
  // kaldirildiktan sonra bu bar da artik SADECE mesaj kutusu+gonder butonu
  // iceriyor (Group'taki gibi), bu yuzden ONCEKI "mikrofonla hizala" amacli
  // yukari kaydirma/ozel dolgu da kaldirildi.
  bottomBar: {
    flexDirection: "row",
    // Mesaj kutusu buyudugunde gonder dugmesi altta kalir.
    alignItems: "flex-end",
    // Mesaj kutusu genis dursun diye kenar bosluklari dar (kullanici istegi).
    gap: 8,
    paddingHorizontal: 10,
    paddingTop: 5,
    paddingBottom: 15,
  },
  micButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },
  micButtonMuted: { backgroundColor: theme.danger },
  chatInput: {
    // Gorunur bir "kutu" degil - mikrofon ve saglardaki ikonlar disindaki
    // tum bos alan bu TextInput, dokununca yine de yazi yazilabiliyor.
    color: theme.text,
    fontSize: 14,
    lineHeight: CHAT_LINE_HEIGHT,
    paddingLeft: 3,
    paddingRight: 10,
    // Yazi, yanindaki ikonlarla AYNI yatay cizgide (dikeyde ortali) dursun:
    // Android'in varsayilan ust/alt ic boslugu kapatilir, ikonlarin
    // ortasiyla ayni hizaya 2/3 px indirilir.
    paddingTop: CHAT_INPUT_PAD - CHAT_CLIP_INSET,
    paddingBottom: CHAT_INPUT_PAD - CHAT_CLIP_INSET,
    textAlignVertical: "top",
    transform: [{ translateY: 5 / 3 }],
    // Web onizlemesindeki varsayilan odak cercevesini (beyaz kare) kapatiyor -
    // gercek Android/iOS'ta zaten yok, sadece tarayici davranisi.
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  errorText: { color: theme.danger, fontSize: 12, textAlign: "center", paddingBottom: 6 },
  leaveOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  leaveCard: {
    backgroundColor: "#122238",
    borderRadius: 18,
    paddingVertical: 22,
    paddingHorizontal: 26,
    alignItems: "center",
    gap: 16,
  },
  leaveCardText: { color: theme.text, fontSize: 18, fontWeight: "700" },
  leaveCardButtons: { flexDirection: "row", gap: 14 },
  kickLastBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 50,
    backgroundColor: "rgba(3,8,18,0.72)",
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
  },
  kickLastCard: {
    width: "100%",
    maxWidth: 320,
    backgroundColor: "#0F1B2E",
    borderRadius: 26,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    paddingTop: 26,
    paddingBottom: 18,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  kickLastAvatarWrap: { width: 68, height: 68, marginBottom: 12 },
  kickLastBadge: {
    position: "absolute",
    right: -6,
    bottom: -4,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: theme.danger,
    borderWidth: 3,
    borderColor: "#0F1B2E",
    alignItems: "center",
    justifyContent: "center",
  },
  inviteAllIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  inviteAllButtonSend: { backgroundColor: "#FFFFFF" },
  inviteAllButtonSendText: { color: "#0B1B33" },
  kickLastName: { color: theme.text, fontSize: 19, fontWeight: "800" },
  kickLastHandle: { color: theme.textMuted, fontSize: 13, marginTop: 2 },
  kickLastText: { color: theme.textMuted, fontSize: 15, lineHeight: 21, textAlign: "center", marginTop: 12 },
  kickLastCheckRow: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "stretch",
    gap: 10,
    marginTop: 16,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  kickLastCheckBox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  kickLastCheckBoxOn: { backgroundColor: "#FFFFFF", borderColor: "#FFFFFF" },
  kickLastCheckText: { color: theme.text, fontSize: 14, fontWeight: "600" },
  kickLastButtons: { flexDirection: "row", alignSelf: "stretch", gap: 10, marginTop: 14 },
  kickLastButton: { flex: 1, height: 48, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  kickLastButtonCancel: { backgroundColor: "rgba(255,255,255,0.10)" },
  kickLastButtonKick: { backgroundColor: theme.danger },
  kickLastButtonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  leaveCardButton: {
    width: 56,
    height: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  // GroupChatScreen.tsx composer'inin birebir aynisi (sesli mesaj disinda) -
  // Room'un kendi theme.* renk tonlarina uyarlandi.
  inputPill: {
    flex: 1,
    flexDirection: "row",
    // Kutu yazdikca YUKARI dogru buyur; ikonlar altta (ilk satir hizasinda) kalir.
    alignItems: "flex-end",
    gap: 7,
    // Kullanici: "mesaj barı ve gönder butonunun yüksekliğini düşürebilir
    // miyiz" (alt barin ekranin altiyla arasindaki bosluk - bkz. bottomBar -
    // SABIT kalsin diye bottomBar'in kendi padding'i degil, SADECE bu
    // kutunun/butonun kendi yuksekligi kucultuldu). GroupChatScreen.tsx'teki
    // mesaj kutusuyla eskiden BIREBIR AYNI (55px) idi, artik Room'a ozel.
    backgroundColor: "#15202B",
    borderRadius: 26,
    minHeight: 52,
    paddingLeft: 5,
    paddingRight: 5,
  },
  inputPillIconSlot: { height: 48, justifyContent: "center" },
  inputPillIconsRow: { flexDirection: "row", alignItems: "center", height: 52, gap: 7 },
  // Tek parca bar: emoji tusu gonder tusuyla AYNI boyda cam daire; atac ve
  // kamera biraz kucuk, ince cerceveli cam; yalnizca gonder tusu beyaz.
  barSlot: { height: 52, justifyContent: "center" },
  barGlassBig: { width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" },
  barGlassSmall: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.10)", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", alignItems: "center", justifyContent: "center" },
  mentionAnchor: { height: 0, zIndex: 20 },
  mentionText: { color: "#7DD3FC", fontWeight: "700" },
  mentionTextMe: { color: "#FDE68A" },
  voiceRecRow: { alignItems: "center" },
  voiceLockedCol: { flex: 1, flexDirection: "column", gap: 4, paddingTop: 7, paddingBottom: 5 },
  voiceLockedTopRow: { flexDirection: "row", alignItems: "center", gap: 10, height: 46 },
  voicePreviewBtn: { width: 42, height: 42, alignItems: "center", justifyContent: "center" },
  voicePausedTime: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
  voiceOnceBtn: { width: 46, height: 46, alignItems: "center", justifyContent: "center" },
  voiceLockedTime: { color: "#FFFFFF", fontSize: 20, fontWeight: "600" },
  voiceLiveWave: { flex: 1, flexDirection: "row", alignItems: "center", gap: 1.5, height: 18 },
  voiceLiveWaveBar: { flex: 1, borderRadius: 1, backgroundColor: "rgba(255,255,255,0.55)" },
  voiceLockedBottomRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  voiceDeleteGlass: { width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(255,77,79,0.16)", borderWidth: 1, borderColor: "rgba(255,107,109,0.35)", alignItems: "center", justifyContent: "center" },
  voicePausePill: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 42, borderRadius: 21, backgroundColor: "rgba(255,255,255,0.10)", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)" },
  voicePausePillText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
  voiceHoldInfo: { flex: 1, height: 42, alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 16, overflow: "hidden" },
  voiceCancelHint: { flex: 1, color: "#9CA3AF", fontSize: 14, textAlign: "center" },
  voiceLockHint: { position: "absolute", right: 14, bottom: 8, width: 48, height: 48, borderRadius: 24, backgroundColor: "#1E293B", alignItems: "center", justifyContent: "center" },
  voiceRecInfo: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 8 },
  voiceRecDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#FF4D4F" },
  voiceRecTime: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
  barSendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  // Ust/alt bosluk: kaydirilan yazi kutunun kenarina yapismadan kesilsin diye.
  chatInputWrap: { flex: 1, minWidth: 0, paddingVertical: CHAT_CLIP_INSET, marginVertical: 2, marginLeft: 7 },
  chatInputMirror: {
    position: "absolute",
    left: 0,
    right: 0,
    top: CHAT_CLIP_INSET,
    opacity: 0,
    paddingLeft: 3,
    paddingRight: 10,
    fontSize: 14,
    lineHeight: CHAT_LINE_HEIGHT,
  },
  // GroupChatScreen.tsx'teki gonder butonuyla eskiden BIREBIR AYNI (55x55)
  // idi - yukaridaki inputPill ile AYNI yukseklikte kalmasi icin birlikte
  // kucultuldu (bkz. yukaridaki not).
  inputRoundBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  attachSheet: { backgroundColor: theme.surface, height: 300, paddingTop: 18, paddingHorizontal: 20, alignItems: "center" },
  attachGrid: { width: "100%", flexDirection: "row", flexWrap: "wrap" },
  attachGridItem: { width: "25%", alignItems: "center", justifyContent: "flex-start", gap: 8, paddingVertical: 16, paddingHorizontal: 2 },
  attachIconWrap: { width: 64, height: 64, borderRadius: 32, backgroundColor: "rgba(14,165,233,0.12)", alignItems: "center", justifyContent: "center" },
  attachGridText: { color: theme.text, fontSize: 13, fontWeight: "600" },
  // "top" burada SABIT degil - yukarida render sirasinda dinamik olarak
  // (video'nun alt kenarina/ustbarin altina gore) veriliyor, bkz. render JSX'i.
  quickCameraOverlay: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "#000000" },
  // Kullanici: "üstlerinde kaydırmasını yapabildiğimiz hap" - EmojiKeyboardPanel'in
  // dragHandle'iyla AYNI gorsel dil (36x4 yuvarlak çubuk), ama kamera
  // goruntusunun ARKA PLANI (her renkten olabilir) uzerinde fark edilsin
  // diye yari saydam KOYU bir fon (quickCameraDragHandleWrap'in kendi
  // arka plani) ekleniyor - duz beyaz cubuk tek basina acik renkli bir
  // goruntude KAYBOLABILIRDI.
  quickCameraDragHandleWrap: {
    position: "absolute",
    top: 8,
    left: 0,
    right: 0,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  quickCameraDragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.85)",
    shadowColor: "#000000",
    shadowOpacity: 0.6,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  quickCameraView: { flex: 1, marginTop: 50, marginBottom: 70 },
  quickCameraTopBar: { position: "absolute", top: 70, left: 16, right: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  quickCameraRecTimerWrap: { position: "absolute", top: 70, left: 0, right: 0, height: 36, alignItems: "center", justifyContent: "center" },
  quickCameraRecTimerPill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  quickCameraRecDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.danger },
  quickCameraRecTimerText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  quickCameraTopBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
  quickCameraFilmstripWrap: { position: "absolute", bottom: 168, left: 0, right: 0 },
  quickCameraBottomBar: { position: "absolute", bottom: 86, left: 16, right: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  quickCameraShutterOuter: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  quickCameraShutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: "#FFFFFF" },
  quickCameraShutterInnerActive: { backgroundColor: "rgba(255,255,255,0.5)" },
  quickCameraShutterOuterVideo: { borderColor: theme.danger },
  quickCameraShutterInnerVideo: { backgroundColor: theme.danger },
  quickCameraShutterInnerRecording: { width: 28, height: 28, borderRadius: 6 },
  quickCameraModeRow: { position: "absolute", bottom: 50, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 24 },
  quickCameraModeText: { color: "rgba(255,255,255,0.55)", fontSize: 13, fontWeight: "700" },
  quickCameraModeTextActive: { color: "#FFFFFF" },
});

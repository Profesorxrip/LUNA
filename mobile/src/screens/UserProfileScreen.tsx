import type { ScrollViewInstance } from "react-native";
import BackIcon from "../components/BackIcon";
import { s as scalePx } from "../utils/screenScale";
import { s, raw } from "../utils/screenScale";
import { useAndroidBack } from "../utils/androidBack";
import { a11y } from "../utils/a11y";
import { st } from "../utils/safeTop";
import { openReport } from "../components/ReportSheet";
import { readMyPrivateColumn } from "../utils/privateSettings";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { randomFileToken } from "../utils/randomFileToken";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Modal,
  Animated,
  Easing,
  Dimensions,
  PanResponder,
  useWindowDimensions,
  Platform,
  Keyboard,
} from "react-native";
import Spinner from "../components/Spinner";
import { PinOff, ChevronDown, Gift, Tag, History as HistoryIcon, Heart, Plus, Camera, Users, CircleArrowDown, BarChart2, MapPin, Pencil, Image as ImageIcon, PlayCircle, ListPlus, Eye, Pin, Trash2, ListVideo, EllipsisVertical, X } from "../scaled/lucide";
import PostFrameIcon from "../components/PostFrameIcon";
import PlatformBadge from "../components/PlatformBadge";
import { badgeInfoForSource, coverUrlForMedia } from "../utils/media";
import { getPinnedEventIds, togglePinnedEvent } from "../utils/pinnedHistory";
import { addToBlankPlaylist } from "../utils/blankPlaylist";
import { getPinnedPostIds, togglePinnedPost } from "../utils/pinnedPosts";
import { formatDate, formatDateTime, timeAgo } from "../utils/timeAgo";
import { LockClosedIcon } from "../scaled/heroOutline";
import { useFonts, BebasNeue_400Regular } from "@expo-google-fonts/bebas-neue";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { useTranslation } from "react-i18next";
import { supabase } from "../services/supabase";
import { getSocket, PublicRoomSummary, HistoryItem, MediaSource, SourceType, RoomState } from "../services/socket";
import Icon from "../components/Icon";
import { showAlert } from "../components/CustomAlert";
import PhotoViewerModal from "../components/PhotoViewerModal";
import LocationPickerModal, { type PickedLocation } from "../components/LocationPickerModal";
import PollComposerModal from "../components/PollComposerModal";
import GalleryPickerModal, { type GalleryPickedAsset } from "../components/GalleryPickerModal";
import PhotoCameraModal from "../components/PhotoCameraModal";
import FitText from "../components/FitText";
import MarqueeText from "../components/MarqueeText";
import PostCard from "../components/PostCard";
import ShareProfileContent from "../components/ShareProfileContent";
import AppBackground from "../components/AppBackground";
import PremiumBadge from "../components/PremiumBadge";
import FriendRequestStrip from "../components/FriendRequestStrip";
import Avatar, { colorForName } from "../components/Avatar";
import { uriToArrayBuffer } from "../utils/uriToArrayBuffer";
import { upper } from "../utils/upper";
import PostVideoThumb from "../components/PostVideoThumb";
import VideoViewerModal from "../components/VideoViewerModal";
import { isVideoUrl, postMediaFileInfo } from "../utils/postMedia";

type ComposerMedia = { uri: string; type: "image" | "video"; mimeType?: string | null };
import RoomCover from "../components/RoomCover";
import {
  NAME_MAX,
  HANDLE_MAX,
  BIO_MAX,
  cleanBio,
  bioWhileTyping,
  cleanHandle,
  handleError,
  maskBirthdayInput,
  isoToBirthdayInput,
  birthdayInputToIso,
  birthdayError,
  formatBirthday,
  isProfileComplete,
} from "../utils/profileRequirements";

interface Props {
  own?: boolean;
  peer?: { userId: string; name: string; handle?: string };
  onBack?: () => void;
  onOpenDM?: (peer: { userId: string; name: string; handle?: string }) => void;
  onOpenRoomPreview?: (room: PublicRoomSummary) => void;
  onOpenRoom?: (room: RoomState) => void;
  onOpenSettings?: () => void;
}

// Alttan acilan kutularin (avatar/banner secim sheet'leri) tutamaciyla
// AŞAĞI SÜRÜKLEYEREK kapatilabilmesi icin - PanResponder (ek bir kutuphane
// gerekmiyor, react-native'in kendi API'si) ile dy>80 aninda onClose
// cagiriyor, aksi halde yayla eski yerine (0) geri donuyor.
// "capture": icindeki dugmeler dokunusu once kapip suruklemeyi engelliyorsa
// (orn. Paylas kutusu) asagi surukleme ONCE bu kutuya verilir.
function DragToCloseSheet({ onClose, children, capture }: { onClose: () => void; children: React.ReactNode; capture?: boolean }) {
  const translateY = useRef(new Animated.Value(0)).current;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, gesture) => Math.abs(gesture.dy) > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onMoveShouldSetPanResponderCapture: (_evt, gesture) => !!capture && gesture.dy > 8 && gesture.dy > Math.abs(gesture.dx) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_evt, gesture) => {
        if (gesture.dy > 0) translateY.setValue(gesture.dy);
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
      },
      onPanResponderRelease: (_evt, gesture) => {
        if (gesture.dy > 80) {
          onCloseRef.current();
          // Kutu tekrar acildiginda kaymis halde kalmasin.
          setTimeout(() => translateY.setValue(0), 350);
        } else {
          Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
        }
      },
    })
  ).current;

  return (
    <Animated.View style={{ transform: [{ translateY }] }} {...panResponder.panHandlers}>
      {children}
    </Animated.View>
  );
}

// Gizlilik secicisindeki "Genel" secenegi icin gercek kitalarin gorundugu
// dolu (Heroicons solid) kure ikonu - lucide'in cizgisel Globe'undan FARKLI
// olarak Lock/Users ile AYNI "size + color" imzasina sahip, boylece
// VisIcon map'inde (asagida) dogrudan yerine koyulabiliyor.
function WorldIcon({ size, color }: { size?: number; color?: string }) {
  return <Icon name="worldOpen" size={size} color={color} />;
}

// "Gizlilik" satirinda (ProfileScreen.tsx) kullanilan AYNI kilit ikonu -
// lucide'in Lock'u DEGIL, boylece "Ozel" secenegi uygulamadaki gercek
// gizlilik ikonuyla birebir ayni gorunuyor.
function PrivacyLockIcon({ size, color }: { size?: number; color?: string }) {
  return <LockClosedIcon size={size} color={color} strokeWidth={2} />;
}

const ACCENT = "#0EA5E9";
const BG = "#000000";
const TEXT = "#F5F0E6";
const MUTED = "#9A8F80";

const SCREEN_WIDTH = Dimensions.get("window").width;
// Kapak fotografi kirpma orani. Android'in kirpma ekrani SADECE tam sayi
// kabul ediyor; ekran genisligi cogu telefonda kusuratli (orn. 384,7)
// oldugu icin kapak secimi hata veriyordu.
const BANNER_ASPECT: [number, number] = [Math.round(SCREEN_WIDTH), Math.round(s(150))];
const SCREEN_HEIGHT = Dimensions.get("window").height;
// Avatar'in EKRANDAKI (scroll=0 haliyle) sabit konumu - topBlock'un sol
// dolgusu (24) ve banner yuksekligi (150) eksi tasma miktari (23) - bu
// sabitler asagidaki stiller ile AYNI (bannerWrap/avatarSquareOverlap).
// Avatarin icindeki "arkaplan penceresi" bu offsetle + canli scroll
// konumuyla kaydirilarak, PAYLASILAN AppBackground'in TAM boyutlu bir
// kopyasini tam o noktaya hizaliyor - boylece gercekten "o noktadaki
// arkaplanin kendisi" gibi gorunuyor, kendi basina kucultulmus/bagimsiz
// bir degrade DEGIL.
// Cikinti/pp/isim/handle/bio/konum/katilim tarihi/dogum tarihi topBlock'un
// normal sol dolgusundan (24) bu kadar (LEFT_SHIFT) SOLA kaydirildi -
// banner yazisi/sekmeler/govde bundan ETKILENMEZ, sadece bu blok.
const LEFT_SHIFT = 8;
const AVATAR_SCREEN_X = 24 - LEFT_SHIFT;
const BANNER_HEIGHT = 150;
// Kucuk profil barinin satir yukseklikleri (bkz. stickyBar stilleri).
const STICKY_HEADER_ROW = 50;
const STICKY_TABS_ROW = 40;
// Avatar banner'in icine SABIT bu kadar (px) tasar - avatar boyutu
// degisse bile bu deger ORANLA degil, SABIT kalir.
const AVATAR_OVERLAP_BASE = 44;
// PP ve cikinti ikisi birden asagi kaysin diye - eski tasma miktarinin
// (AVATAR_OVERLAP_BASE) %25'i kadar, arti ekstra bir miktar daha.
const AVATAR_SHIFT_DOWN = AVATAR_OVERLAP_BASE * 0.25 + 10;
const AVATAR_OVERLAP = AVATAR_OVERLAP_BASE - AVATAR_SHIFT_DOWN;
const AVATAR_SCREEN_Y = BANNER_HEIGHT - AVATAR_OVERLAP;
// Banner'in alt kenari DUZ bir cizgi degil - pp'nin oldugu yerde,
// pp'den daha BUYUK, yuvarlak bir "kabarti/cikinti" var (bkz. bannerNotch
// stili). Bu da avatarBgWindow ile AYNI teknikle (tam ekran boyutlu
// PAYLASILAN arkaplanin o noktaya hizalanmis bir penceresi) cizildi -
// boylece banner'in icindeki ust kismi banner'dan "oyulmus" gibi,
// alt kismi (gercek govdeye tasan kismi) ise zaten govdeyle AYNI
// arkaplani gosterdigi icin govdeyle kesintisiz birlesiyor.
const NOTCH_DIAMETER = 92;
// PP 88px - yatay merkezi AVATAR_SCREEN_X + 44.
const NOTCH_CENTER_X = AVATAR_SCREEN_X + 44;
const NOTCH_X = NOTCH_CENTER_X - NOTCH_DIAMETER / 2;
const NOTCH_Y = BANNER_HEIGHT - NOTCH_DIAMETER / 2 + AVATAR_SHIFT_DOWN;

// Su an gercek bir "kullanicilar arasi gezinme" ekrani yok - baskasinin
// profilini (own=false) test etmek icin sabit bir demo kimlik kullaniyoruz.
const DEMO_PEER_USER_ID = "demo-peer-kullanici";

// "goz" ikonuyla acilip kapatilan istatistik gorunurlugu - supabase/
// migrations/0003_profile_stats_and_history.sql'deki profiles.
// stat_visibility sutununun varsayilaniyla AYNI (gercek deger yuklenene
// kadar kisa sureligine gosterilen baslangic durumu).
const DEFAULT_STAT_VISIBILITY: Record<string, boolean> = {
  onlineStatus: true,
  joinDate: true,
  totalHours: true,
  activityChart: true,
  friends: true,
  longestSession: true,
  biggestRoom: true,
};

interface Post {
  id: string;
  userId: string;
  text: string | null;
  imageUrls: string[];
  locationName: string | null;
  taggedUserIds: string[];
  pollQuestion: string | null;
  pollOptions: string[] | null;
  pollOptionImages: (string | null)[] | null;
  visibility: "public" | "private" | "friends";
  createdAt: number;
  tagVisibility?: "public" | "private" | "friends";
}


/** "Vinil Kayıt" konsepti - kartelanın (bkz. tasarım oturumu) ilk seçeneği,
 * kullanıcının kendi profili (own) ve başkasının profili (!own) icin
 * ortak bir govde uzerinde farkli baslik/aksiyon satiri gosterir. */
// Gorunen isim ve kullanici adi (handle) sinirlari - Supabase tarafinda da
// ayni kural var (bkz. supabase/migrations/0056_profile_name_handle_limits.sql).

// Gonderi olusturma ekranindaki onizlemelerin ortak cercevesi - etiket
// kapsulundeki (eski composerTaggedPillGradientBorder) siyah ic + mavi->beyaz
// gecisli 1px kenar.
function PreviewFrame({ radius, style, children }: { radius: number; style?: any; children: React.ReactNode }) {
  return (
    <LinearGradient
      colors={[ACCENT, "#FFFFFF"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={[{ borderRadius: radius, padding: scalePx(1), alignSelf: "flex-start" }, style]}
    >
      <View style={{ backgroundColor: "#000000", borderRadius: radius - 1, overflow: "hidden" }}>{children}</View>
    </LinearGradient>
  );
}

const OWN_PROFILE_CACHE_KEY = "luna.ownProfileCache.v1";

export default function UserProfileScreen({ own = true, peer, onBack, onOpenDM, onOpenRoomPreview, onOpenRoom, onOpenSettings }: Props) {
  const { t, i18n } = useTranslation();
  // Engellenenler/Gizlilik ekranlarindaki BASLIKLA AYNI (Bebas Neue) -
  // sadece "Profili Duzenle" tam ekraninin basligi icin.
  const [editHeaderFontLoaded] = useFonts({ BebasNeue_400Regular });
  const peerUserId = peer?.userId || DEMO_PEER_USER_ID;
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [name, setName] = useState(peer?.name || t("userProfile.defaultName"));
  const [handle, setHandle] = useState(peer?.handle || "kullanici");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [country, setCountry] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(own); // kendi profilin her zaman cevrimici
  const [joinDateMs, setJoinDateMs] = useState<number | null>(null);
  const [avatarSheetVisible, setAvatarSheetVisible] = useState(false);
  const [bannerSheetVisible, setBannerSheetVisible] = useState(false);
  const [videoMenuTarget, setVideoMenuTarget] = useState<{ item: HistoryItem; list: "history" | "liked" } | null>(null);
  const [videoMenuShowVisibility, setVideoMenuShowVisibility] = useState(false);
  const [videoMenuShowPlaylist, setVideoMenuShowPlaylist] = useState(false);
  const [pinnedEventIds, setPinnedEventIds] = useState<Set<string>>(new Set());
  const [pinnedPostIds, setPinnedPostIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    getPinnedEventIds().then(setPinnedEventIds);
    getPinnedPostIds().then(setPinnedPostIds);
  }, []);

  async function togglePinHistoryItem(eventId: string) {
    const ids = await togglePinnedEvent(eventId);
    setPinnedEventIds(new Set(ids));
  }

  async function togglePinPost(postId: string) {
    const ids = await togglePinnedPost(postId);
    setPinnedPostIds(new Set(ids));
  }

  function setPostVisibility(postId: string, value: "public" | "private" | "friends") {
    setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, visibility: value } : p)));
    supabase.from("posts").update({ visibility: value }).eq("id", postId);
  }

  function confirmRemoveTag(post: Post) {
    showAlert(t("userProfile.removeTagTitle"), t("userProfile.removeTagBody"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("userProfile.remove"), style: "destructive", onPress: () => removeMyTag(post) },
    ]);
  }

  async function removeMyTag(post: Post) {
    setTaggedPosts((prev) => prev.filter((p) => p.id !== post.id));
    await supabase.rpc("remove_my_tag", { target_post_id: post.id });
  }

  // Etiketlenme - gonderinin kendisi degil (bkz. removeMyTag) - kimlere
  // gorunecegi. "private" secilirse bu gonderi artik SADECE kendi
  // Etiketler sekmende gorunur (yukaridaki fetch effect'i canViewSection
  // ile filtreler), baskalari onu senin profilinde goremez.
  async function setTagVisibility(postId: string, value: "public" | "private" | "friends") {
    if (!myUserId) return;
    setTaggedPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, tagVisibility: value } : p)));
    await supabase.from("post_tag_visibility").upsert({ post_id: postId, user_id: myUserId, visibility: value });
  }
  // Galeride bir fotografa ya da avatara basinca PhotoViewerModal ile tam
  // ekran buyuk haliyle acilir.
  const [viewingPhotoUrl, setViewingPhotoUrl] = useState<string | null>(null);
  // Gonderi/etiket fotograflari - DM'deki gibi gonderenin adi/tarihi ustte,
  // gonderi yazisi altta; iki fotografli gonderide aralarinda kaydirilabilir.
  const [postPhotoViewer, setPostPhotoViewer] = useState<{
    photos: string[];
    index: number;
    senderName: string;
    sentAt: number;
    caption?: string;
  } | null>(null);
  // Gonderideki videoya basilinca mesajlardaki AYNI video izleme ekrani.
  const [postVideoViewer, setPostVideoViewer] = useState<{ uri: string; senderName: string; sentAt: number; caption?: string } | null>(null);
  function openPostPhotos(post: Post, url: string, authorName: string) {
    const caption = post.text || undefined;
    if (isVideoUrl(url)) {
      setPostVideoViewer({ uri: url, senderName: authorName, sentAt: post.createdAt, caption });
      return;
    }
    // Kaydirmali liste sadece fotograflardan olusur (video ayri ekranda acilir).
    const photos = post.imageUrls.filter((u) => !isVideoUrl(u));
    const index = Math.max(0, photos.indexOf(url));
    setPostPhotoViewer({ photos, index, senderName: authorName, sentAt: post.createdAt, caption });
  }
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [editingField, setEditingField] = useState<
    "name" | "handle" | "bio" | "profile_location" | "birthday" | null
  >(null);
  const [statVisibility, setStatVisibility] = useState(DEFAULT_STAT_VISIBILITY);
  const [bioVisible, setBioVisible] = useState(true);
  const [friendStatus, setFriendStatus] = useState<"none" | "pending" | "incoming" | "friends" | "blocked">("none");
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  // supabase/migrations/0018_is_premium.sql - su an herkeste false (henuz
  // gercek bir satin alma akisi yok, bkz. PremiumScreen.tsx) - dolu gelince
  // isim yaninda parıltı rozeti gosteriliyor.
  const [isPremium, setIsPremium] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [likedHistory, setLikedHistory] = useState<HistoryItem[]>([]);
  const [historyTab, setHistoryTab] = useState<"best" | "history" | "liked">("history");
  const [posts, setPosts] = useState<Post[]>([]);
  const [profileCache, setProfileCache] = useState<Record<string, { name: string; handle: string; avatarUrl: string; isPremium?: boolean }>>({});
  const [composerVisible, setComposerVisible] = useState(false);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [composerText, setComposerText] = useState("");
  // Gonderiye eklenen fotograf/videolar (en fazla 2). Video da ayni
  // image_urls listesine yuklenir, uzantisindan taninir (bkz. utils/postMedia.ts).
  const [composerImages, setComposerImages] = useState<ComposerMedia[]>([]);
  const [composerLocation, setComposerLocation] = useState("");
  const [composerTaggedIds, setComposerTaggedIds] = useState<string[]>([]);
  const [composerTagPickerVisible, setComposerTagPickerVisible] = useState(false);
  const [composerFriends, setComposerFriends] = useState<{ userId: string; name: string; avatarUrl: string; handle: string }[]>([]);
  const [composerVisibility, setComposerVisibility] = useState<"public" | "private" | "friends">("public");
  const [composerVisibilityMenuOpen, setComposerVisibilityMenuOpen] = useState(false);
  const [composerLocationFieldVisible, setComposerLocationFieldVisible] = useState(false);
  const [composerLocationLoading, setComposerLocationLoading] = useState(false);
  const [composerLocationPickerVisible, setComposerLocationPickerVisible] = useState(false);
  const [composerPollBuilderVisible, setComposerPollBuilderVisible] = useState(false);
  const [composerPollQuestion, setComposerPollQuestion] = useState("");
  const [composerPollOptions, setComposerPollOptions] = useState<string[]>(["", ""]);
  const [composerPollOptionImages, setComposerPollOptionImages] = useState<(string | null)[]>([null, null]);
  const [composerGalleryVisible, setComposerGalleryVisible] = useState(false);
  // Profil "Paylas" kutusu (bkz. ShareProfileContent).
  const [shareSheetVisible, setShareSheetVisible] = useState(false);
  const [composerCameraVisible, setComposerCameraVisible] = useState(false);
  // Avatarin icindeki "arkaplan penceresinin" kaydirmayla (scroll) birlikte
  // dogru hizada kalmasi icin - AppBackground sayfanin SABIT arkasinda
  // durur, ScrollView icerigi onun ONUNDE kayar.
  const [scrollY, setScrollY] = useState(0);
  const scrollYRef = useRef(0);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const insets = useSafeAreaInsets();
  const windowHeight = useWindowDimensions().height;
  // Kullanici: "asagi kaydirinca yukarida pp/isim ve 4 sekmenin oldugu bir
  // banner olussun" - sekme satirinin icerikteki yeri (topBlock'un icinde,
  // topBlock da icerigin en basinda oldugu icin dogrudan kaydirma konumu).
  const [tabsBottom, setTabsBottom] = useState<number | null>(null);
  // Gercek sekme satirinin olculen yuksekligi (kucuk bardaki kopyasi tam
  // ayni boyda olsun diye) ve kaydirmanin ARAYUZ IS PARCACIGINDA izlenen
  // degeri: bar animasyonu React'in yeniden cizimini beklemeden, kaydirmayla
  // birebir ayni karede ilerler (takilma olmaz).
  const [tabsRowH, setTabsRowH] = useState(s(STICKY_TABS_ROW));
  const scrollAnim = useRef(new Animated.Value(0)).current;
  // Kapak esnemesi - en usttayken asagi cekince kapak buyuyup esner,
  // birakinca yaylanarak geri oturur. iOS'ta bunu ScrollView'in kendi
  // "bounce"u (negatif kaydirma) saglar; Android/web'de bounce olmadigi
  // icin ayni hissi bu cekme degeri verir (icerik asagi kayar).
  const [pull, setPull] = useState(0);
  const pullAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const id = pullAnim.addListener(({ value }) => setPull(value));
    return () => pullAnim.removeListener(id);
  }, [pullAnim]);
  const pullResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) =>
        Platform.OS !== "ios" && scrollYRef.current <= 0 && g.dy > 6 && g.dy > Math.abs(g.dx) * 1.5,
      onPanResponderGrant: () => pullAnim.stopAnimation(),
      // Lastik etkisi - cektikce direnc artar, en fazla ~220px.
      onPanResponderMove: (_e, g) => pullAnim.setValue(220 * (1 - Math.exp(-Math.max(0, g.dy) / 380))),
      onPanResponderRelease: () => Animated.spring(pullAnim, { toValue: 0, useNativeDriver: false, bounciness: 6, speed: 14 }).start(),
      onPanResponderTerminate: () => Animated.spring(pullAnim, { toValue: 0, useNativeDriver: false, bounciness: 6, speed: 14 }).start(),
    })
  ).current;
  const [postingBusy, setPostingBusy] = useState(false);
  const [bannerUrl, setBannerUrl] = useState("");
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [profileLocation, setProfileLocation] = useState("");
  const [birthday, setBirthday] = useState("");
  // Profili Duzenle'deki dogum tarihi kutusu "GG.AA.YYYY" olarak yaziliyor,
  // veritabaninda ise "YYYY-MM-DD" (birthday state'i) olarak duruyor.
  const [birthdayInput, setBirthdayInput] = useState("");
  // Isim/kullanici adi/dogum tarihi ZORUNLU: ilk giriste (ya da biri
  // eksikse) Profili Duzenle sayfasi kapatilamaz sekilde acilir, sadece
  // "Kaydet ve devam et" ile cikilir (bkz. utils/profileRequirements.ts).
  const [mustComplete, setMustComplete] = useState(false);
  const [completeSaving, setCompleteSaving] = useState(false);
  const [showRequiredErrors, setShowRequiredErrors] = useState(false);
  const [handleTaken, setHandleTaken] = useState(false);
  // Son KAYDEDILMIS degerler - gecersiz bir degerle kutudan cikilinca
  // (bos isim, alinmis kullanici adi...) buna geri donuluyor.
  const savedRequiredRef = useRef({ name: "", handle: "", birthday: "" });
  const [topTab, setTopTab] = useState<"posts" | "tagged" | "history" | "liked">("posts");
  const [taggedPosts, setTaggedPosts] = useState<Post[]>([]);
  // Tam ekran "Profili Duzenle" sayfasi - PROFILI DUZENLE butonuyla acilir,
  // mevcut alan-bazli duzenleme (editingField/persistField) mantigini AYNEN
  // kullanir, sadece hepsini TEK bir ekranda bir arada gosterir.
  const [editProfileVisible, setEditProfileVisible] = useState(false);
  // "Profili Duzenle" sayfasinda klavye: gercek uygulamada (kenardan
  // kenara ekran) pencere klavye icin kendiliginden kuculmuyor, klavye
  // yazilan kutunun (konum, dogum tarihi) ustune biniyordu. Klavye kadar
  // alt bosluk eklenir ve yazilan kutu klavyenin ustune kaydirilir.
  const editScrollRef = useRef<ScrollViewInstance | null>(null);
  const editScrollYRef = useRef(0);
  const [editKeyboardHeight, setEditKeyboardHeight] = useState(0);
  const editKeyboardTopRef = useRef(0);
  // Yazilan kutu klavyenin altinda kaliyorsa yukari kaydirir. Klavye
  // acilinca ve klavye acikken baska kutuya gecilince cagrilir.
  function revealEditInput() {
    // Alt bosluk cizildikten / odak degistikten sonra olc.
    setTimeout(() => {
      const keyboardTop = editKeyboardTopRef.current;
      if (!keyboardTop) return;
      const focused = TextInput.State.currentlyFocusedInput() as { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null;
      focused?.measureInWindow?.((_x, y, _w, h) => {
        const overflow = y + h + 16 - keyboardTop;
        if (overflow > 0) editScrollRef.current?.scrollTo({ y: editScrollYRef.current + overflow, animated: true });
      });
    }, 60);
  }
  useEffect(() => {
    if (!editProfileVisible) {
      setEditKeyboardHeight(0);
      return;
    }
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      editKeyboardTopRef.current = e.endCoordinates.screenY;
      setEditKeyboardHeight(e.endCoordinates.height);
      revealEditInput();
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      editKeyboardTopRef.current = 0;
      setEditKeyboardHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [editProfileVisible]);
  // Konum gizlilik secimi (Genel/Ozel/Arkadaslar) - henuz backend'de bir
  // sutunu YOK, su an sadece gorsel/yerel bir tercih (bkz. konusma ozeti).
  const [locationVisibility, setLocationVisibility] = useState<"public" | "private" | "friends">("public");
  const [locationVisibilityMenuOpen, setLocationVisibilityMenuOpen] = useState(false);
  const [birthdayVisibility, setBirthdayVisibility] = useState<"public" | "private" | "friends">("public");
  const [birthdayVisibilityMenuOpen, setBirthdayVisibilityMenuOpen] = useState(false);
  // Sekme cubugundaki 4 bolumun (Gonderiler/Etiketlenenler/Gecmis/
  // Begenilenler) Genel/Ozel/Arkadaslar gorunurlugu - eskiden posts_visible
  // ve PAYLASILAN gallery_visible/videos_visible cifti tarafindan idare
  // edilen basit acik/kapali tercihlerin yerine gecti (bkz. 0028_section_
  // visibility.sql). Zaten SECILI olan bir sekmenin ikonuna tekrar basinca
  // bu menu acilir (own ise).
  const [postsVisibility, setPostsVisibility] = useState<"public" | "private" | "friends">("public");
  const [taggedVisibility, setTaggedVisibility] = useState<"public" | "private" | "friends">("public");
  const [historyVisibility, setHistoryVisibility] = useState<"public" | "private" | "friends">("public");
  const [likedVisibility, setLikedVisibility] = useState<"public" | "private" | "friends">("public");
  const [sectionVisibilityMenuOpen, setSectionVisibilityMenuOpen] = useState<
    "posts" | "tagged" | "history" | "liked" | null
  >(null);

  const effectiveUserId = own ? myUserId : peerUserId;
  // DB tarafindaki can_view_section() ile AYNI kural - "friends" rutbesi
  // icin friendStatus zaten sokekt uzerinden yuklenmis oluyor, ekstra bir
  // sorguya gerek yok.
  function canViewSection(visibility: "public" | "private" | "friends") {
    if (own) return true;
    if (visibility === "public") return true;
    if (visibility === "friends") return friendStatus === "friends";
    return false;
  }
  // Kendi profilinde HER ZAMAN cevrimicisindir (uygulamayi kullaniyorsun) -
  // baskasinin profilinde ise sahibinin gizleme tercihine (statVisibility.
  // onlineStatus) bagli.
  const showPresenceRing = own || statVisibility.onlineStatus !== false;

  // Baskasinin profilinde avatarin etrafinda disa dogru dalgalanan (sonar
  // gibi buyuyup sonup kaybolan) bir halka - cevrimiciyse mavi, degilse gri.
  // Sahibi "cevrimici durumunu" gizlerse (statVisibility.onlineStatus=false)
  // bu efekt HIC calismaz (bkz. showPresenceRing / avatar render'i).
  const pulseAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!showPresenceRing) return;
    const loop = Animated.loop(
      Animated.timing(pulseAnim, {
        toValue: 1,
        duration: 1800,
        easing: Easing.out(Easing.ease),
        useNativeDriver: false,
      })
    );
    loop.start();
    return () => {
      loop.stop();
      pulseAnim.setValue(0);
    };
  }, [showPresenceRing]);

  // Kendi profilin: gercek profiles satirini (isim/handle/bio/avatar/
  // katilim tarihi/gorunurluk tercihleri) dogrudan supabase'den yukle -
  // eskiden SADECE e-posta on ekinden uydurma bir isim gosteriliyordu,
  // kaydedilmis GERCEK deger (varsa) hic okunmuyordu.
  // Kendi profilinin telefonda saklanan son hali (kullanici: "her girdigimde
  // bu bilgiler yeniden yukleniyor, onbellekleme yok mu"). Acilista ONCE bu
  // gosterilir, ardindan sunucudan gelen guncel bilgi ustune yazilir.
  const ownCacheReadyRef = useRef(false);
  function applyOwnProfile(profile: any) {
    if (profile.name) setName(profile.name);
    if (profile.handle) setHandle(profile.handle);
    setBio(profile.bio || "");
    if (profile.avatar_url) setAvatarUrl(profile.avatar_url);
    setCountry(profile.country || null);
    if (profile.created_at) setJoinDateMs(new Date(profile.created_at).getTime());
    if (profile.stat_visibility) setStatVisibility(profile.stat_visibility);
    if (profile.bio_visible !== undefined) setBioVisible(profile.bio_visible !== false);
    if (profile.posts_visibility) setPostsVisibility(profile.posts_visibility);
    if (profile.tagged_visibility) setTaggedVisibility(profile.tagged_visibility);
    if (profile.history_visibility) setHistoryVisibility(profile.history_visibility);
    if (profile.liked_visibility) setLikedVisibility(profile.liked_visibility);
    setBannerUrl(profile.banner_url || "");
    setProfileLocation(profile.profile_location || "");
    setBirthday(profile.birthday || "");
    setIsPremium(profile.is_premium === true);
  }
  useEffect(() => {
    if (!own) return;
    let cancelled = false;
    (async () => {
      try {
        // getSession yereldir (aga cikmaz): hesabin kimligi hemen bilinir.
        const { data } = await supabase.auth.getSession();
        const userId = data.session?.user?.id;
        if (!userId || cancelled) return;
        const raw = await AsyncStorage.getItem(OWN_PROFILE_CACHE_KEY);
        if (!raw || cancelled || ownCacheReadyRef.current) return;
        const cached = JSON.parse(raw);
        // Baska bir hesabin saklanan bilgisi ASLA gosterilmez.
        if (!cached || cached.userId !== userId) return;
        setMyUserId(userId);
        if (cached.profile) {
          applyOwnProfile(cached.profile);
          setBirthdayInput(isoToBirthdayInput(cached.profile.birthday || ""));
        }
        if (Array.isArray(cached.posts)) setPosts((prev) => (prev.length ? prev : cached.posts));
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [own]);

  useEffect(() => {
    if (!own) return;
    supabase.auth.getUser().then(({ data }) => {
      const userId = data.user?.id;
      if (!userId) return;
      setMyUserId(userId);
      supabase
        .from("profiles")
        .select(
          "name,handle,bio,avatar_url,country,created_at,stat_visibility,bio_visible,posts_visibility,tagged_visibility,history_visibility,liked_visibility,banner_url,profile_location,is_premium"
        )
        .eq("id", userId)
        .maybeSingle()
        .then(async ({ data: publicRow, error }) => {
          if (error) return;
          // Dogum gunu ozel bir alan (baskalari tablodan okuyamaz) - sahibi
          // ayri, guvenli yoldan okur.
          const birthdayRes = await readMyPrivateColumn(userId, "birthday");
          if (birthdayRes.error) return;
          const profile = publicRow
            ? { ...publicRow, birthday: (birthdayRes.data?.birthday as string | null) ?? null }
            : null;
          // Dogum gununu kimin gorecegi secimi (sutun henuz yoksa sessizce gecilir).
          supabase
            .from("profiles")
            .select("birthday_visibility")
            .eq("id", userId)
            .maybeSingle()
            .then(({ data: vis }) => {
              const v = (vis as { birthday_visibility?: string } | null)?.birthday_visibility;
              if (v === "public" || v === "private" || v === "friends") setBirthdayVisibility(v);
            });
          savedRequiredRef.current = {
            name: profile?.name || "",
            handle: profile?.handle || "",
            birthday: profile?.birthday || "",
          };
          setBirthdayInput(isoToBirthdayInput(profile?.birthday || ""));
          if (!isProfileComplete(profile)) {
            if (!profile?.name) setName("");
            if (!profile?.handle) setHandle("");
            setMustComplete(true);
            setEditProfileVisible(true);
          }
          if (!profile) return;
          applyOwnProfile(profile);
          ownCacheReadyRef.current = true;
          setOwnCacheTick((n) => n + 1);
        });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [own]);

  // Sunucudan guncel bilgi geldikten SONRA, ekrandaki her degisiklik
  // (duzenleme, yeni gonderi, silme) telefona da yazilir.
  const [ownCacheTick, setOwnCacheTick] = useState(0);
  const [ownPostsLoaded, setOwnPostsLoaded] = useState(false);
  useEffect(() => {
    if (!own || !myUserId || !ownCacheReadyRef.current) return;
    const payload: any = {
      userId: myUserId,
      profile: {
        name, handle, bio, avatar_url: avatarUrl, country,
        created_at: joinDateMs ? new Date(joinDateMs).toISOString() : null,
        stat_visibility: statVisibility, bio_visible: bioVisible, posts_visibility: postsVisibility,
        tagged_visibility: taggedVisibility, history_visibility: historyVisibility, liked_visibility: likedVisibility,
        banner_url: bannerUrl, profile_location: profileLocation, birthday, is_premium: isPremium,
      },
    };
    const timer = setTimeout(async () => {
      try {
        if (ownPostsLoaded) payload.posts = posts.slice(0, 30);
        else {
          const raw = await AsyncStorage.getItem(OWN_PROFILE_CACHE_KEY);
          const old = raw ? JSON.parse(raw) : null;
          if (old && old.userId === myUserId && Array.isArray(old.posts)) payload.posts = old.posts;
        }
        await AsyncStorage.setItem(OWN_PROFILE_CACHE_KEY, JSON.stringify(payload));
      } catch {}
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [own, myUserId, ownCacheTick, ownPostsLoaded, posts, name, handle, bio, avatarUrl, country, joinDateMs, statVisibility, bioVisible, postsVisibility, taggedVisibility, historyVisibility, likedVisibility, bannerUrl, profileLocation, birthday, isPremium]);

  useEffect(() => {
    if (own) return;
    const socket = getSocket();
    // Gercek katilimcinin isim/handle/avatar/bio/ulke/cevrimici/katilim
    // tarihi/gorunurluk bilgisini getirir - avatar taplandiginda elimizde
    // sadece isim/userId oluyor, geri kalani burada tamamlaniyor.
    socket.emit("user:profile", { userId: peerUserId }, (res: any) => {
      if (res?.ok && res.profile) {
        setName(res.profile.name || name);
        if (res.profile.handle) setHandle(res.profile.handle);
        setBio(res.profile.bio || "");
        if (res.profile.avatarUrl) setAvatarUrl(res.profile.avatarUrl);
        setCountry(res.profile.country || null);
        setIsOnline(Boolean(res.profile.isOnline));
        if (res.profile.createdAt) setJoinDateMs(res.profile.createdAt);
        if (res.profile.statVisibility) setStatVisibility(res.profile.statVisibility);
        setBioVisible(res.profile.bioVisible !== false);
        if (res.profile.postsVisibility) setPostsVisibility(res.profile.postsVisibility);
        if (res.profile.taggedVisibility) setTaggedVisibility(res.profile.taggedVisibility);
        if (res.profile.historyVisibility) setHistoryVisibility(res.profile.historyVisibility);
        if (res.profile.likedVisibility) setLikedVisibility(res.profile.likedVisibility);
        setBannerUrl(res.profile.bannerUrl || "");
        setProfileLocation(res.profile.profileLocation || "");
        setBirthday(res.profile.birthday || "");
        setIsPremium(Boolean(res.profile.isPremium));
      }
    });
    socket.emit("friend:status", { withUserId: peerUserId }, (res: any) => {
      if (res?.ok)
        setFriendStatus(
          res.status === "outgoing"
            ? "pending"
            : res.status === "incoming"
            ? "incoming"
            : res.status === "friends"
            ? "friends"
            : res.status === "blocked"
            ? "blocked"
            : "none"
        );
    });
    function handleAccepted({ byUserId }: { byUserId: string }) {
      if (byUserId === peerUserId) setFriendStatus("friends");
    }
    function handleDeclinedOrCancelled({ byUserId }: { byUserId: string }) {
      if (byUserId === peerUserId) setFriendStatus("none");
    }
    // Profili acikken bu kisi bana istek gonderirse / istegini geri cekerse.
    function handleIncoming({ fromUserId }: { fromUserId: string }) {
      if (fromUserId === peerUserId) setFriendStatus("incoming");
    }
    socket.on("friend:accepted", handleAccepted);
    socket.on("friend:declined", handleDeclinedOrCancelled);
    socket.on("friend:cancelled", handleDeclinedOrCancelled);
    socket.on("friend:incoming", handleIncoming);
    // Bu kisinin istegini baska bir yerden (serit, Arkadaslar sayfasi) yanitladim.
    const handleHandled = ({ userId, accepted }: { userId: string; accepted: boolean }) => {
      if (userId === peerUserId) setFriendStatus(accepted ? "friends" : "none");
    };
    socket.on("friend:handled", handleHandled);
    return () => {
      socket.off("friend:accepted", handleAccepted);
      socket.off("friend:declined", handleDeclinedOrCancelled);
      socket.off("friend:cancelled", handleDeclinedOrCancelled);
      socket.off("friend:incoming", handleIncoming);
      socket.off("friend:handled", handleHandled);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [own, peerUserId]);

  // Gercek istatistikler/arkadas sayisi/gecmis - "Katilim Tarihi" disindaki
  // hicbir sey artik uydurma degil (bkz. supabase/migrations/0003_profile_
  // stats_and_history.sql). Kendi profil icin myUserId cozulur cozulmez,
  // baskasi icin peerUserId zaten hazir oldugu icin hemen calisir.
  useEffect(() => {
    if (!effectiveUserId) return;
    const socket = getSocket();
    socket.emit("user:roomHistory", { userId: effectiveUserId }, (res: any) => {
      if (res?.ok) setHistory(res.history);
    });
    socket.emit("user:likedHistory", { userId: effectiveUserId }, (res: any) => {
      if (res?.ok) setLikedHistory(res.history);
    });
  }, [effectiveUserId]);

  // Gonderi yazarlarinin / etiketlenen kisilerin isim-kullanici adi-avatar
  // bilgisini dogrudan Supabase'den cozen ortak yardimci - profiles_select_all
  // RLS politikasi (0001_init.sql) herkesin bu alanlari okumasina izin verir.
  async function resolveProfiles(ids: string[]) {
    const unique = Array.from(new Set(ids)).filter(Boolean);
    if (unique.length === 0) return;
    const { data } = await supabase.from("profiles").select("id,name,handle,avatar_url,is_premium").in("id", unique);
    if (!data) return;
    setProfileCache((prev) => {
      const next = { ...prev };
      for (const p of data as any[]) next[p.id] = { name: p.name || "", handle: p.handle || "", avatarUrl: p.avatar_url || "", isPremium: p.is_premium === true };
      return next;
    });
  }

  function rowToPost(row: any): Post {
    return {
      id: row.id,
      userId: row.user_id,
      text: row.text,
      imageUrls: row.image_urls || [],
      locationName: row.location_name,
      taggedUserIds: row.tagged_user_ids || [],
      pollQuestion: row.poll_question || null,
      pollOptions: row.poll_options || null,
      pollOptionImages: row.poll_option_images || null,
      visibility: row.visibility || "public",
      createdAt: new Date(row.created_at).getTime(),
    };
  }

  // Paylasimlar (KENDI gonderileri) - gallery_photos ile AYNI kalip (supabase/
  // migrations/0021_posts.sql): RLS "kendi gonderilerim VEYA posts_visible
  // acik olan birinin gonderileri" diye filtreliyor, burada dogrudan
  // sorguluyoruz.
  useEffect(() => {
    if (!effectiveUserId) return;
    supabase
      .from("posts")
      .select("id,user_id,text,image_urls,location_name,tagged_user_ids,poll_question,poll_options,poll_option_images,visibility,created_at")
      .eq("user_id", effectiveUserId)
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        // Baglanti hatasinda saklanan gonderiler ekranda kalir.
        if (error) return;
        const rows = data || [];
        setPosts(rows.map(rowToPost));
        if (own) setOwnPostsLoaded(true);
        resolveProfiles([effectiveUserId, ...rows.flatMap((row: any) => row.tagged_user_ids || [])]);
      });
  }, [effectiveUserId]);

  // "Etiketlendiklerim" - baskalarinin BU kullaniciyi etiketledigi
  // gonderiler (tagged_user_ids dizisi effectiveUserId'yi iceren TUM
  // gonderiler, yazari kim olursa olsun - RLS zaten o yazarin kendi
  // posts_visible tercihine gore filtreliyor, burada ekstra kontrole
  // gerek yok).
  useEffect(() => {
    if (!effectiveUserId) return;
    supabase
      .from("posts")
      .select("id,user_id,text,image_urls,location_name,tagged_user_ids,poll_question,poll_options,poll_option_images,visibility,created_at")
      .contains("tagged_user_ids", [effectiveUserId])
      .order("created_at", { ascending: false })
      .then(async ({ data }) => {
        const rows = data || [];
        const posts = rows.map(rowToPost);
        resolveProfiles(rows.flatMap((row: any) => [row.user_id, ...(row.tagged_user_ids || [])]));
        if (posts.length === 0) {
          setTaggedPosts([]);
          return;
        }
        // Her etiketlenen kullanici KENDI etiketinin, gonderinin yazarindan
        // BAGIMSIZ, kendi profilinde kimlere gorunecegini secebiliyor
        // (0031_tag_visibility.sql) - satir yoksa varsayilan "public".
        const { data: tagVisRows } = await supabase
          .from("post_tag_visibility")
          .select("post_id,visibility")
          .in("post_id", posts.map((p) => p.id))
          .eq("user_id", effectiveUserId);
        const tagVisByPost = new Map((tagVisRows || []).map((r: any) => [r.post_id, r.visibility]));
        const visible = posts
          .map((p) => ({ ...p, tagVisibility: (tagVisByPost.get(p.id) as Post["tagVisibility"]) || "public" }))
          .filter((p) => canViewSection(p.tagVisibility || "public"));
        setTaggedPosts(visible);
      });
  }, [effectiveUserId]);

  // Etiketleme listesi icin gercek arkadas listesi - DiscoverScreen/
  // RoomPreviewScreen'deki friends:list cagrisiyla AYNI.
  useEffect(() => {
    if (!own) return;
    getSocket().emit("friends:list", {}, (res: any) => {
      if (res?.ok)
        setComposerFriends(
          res.friends.map((f: { userId: string; name: string; avatarUrl?: string | null; handle?: string | null }) => ({
            userId: f.userId,
            name: f.name,
            avatarUrl: f.avatarUrl || "",
            handle: f.handle || "",
          }))
        );
    });
  }, [own]);

  // Kendi profilimde gosterilen bekleyen arkadaslik istekleri.
  const [ownIncoming, setOwnIncoming] = useState<{ userId: string; name: string; avatarUrl: string | null }[]>([]);
  useEffect(() => {
    if (!own) return;
    const socket = getSocket();
    const refresh = () =>
      socket.emit("friends:list", {}, (res: any) => {
        if (res?.ok && Array.isArray(res.incoming)) setOwnIncoming(res.incoming);
      });
    refresh();
    socket.on("friend:incoming", refresh);
    socket.on("friend:cancelled", refresh);
    socket.on("friend:accepted", refresh);
    socket.on("friend:handled", refresh);
    return () => {
      socket.off("friend:incoming", refresh);
      socket.off("friend:cancelled", refresh);
      socket.off("friend:accepted", refresh);
      socket.off("friend:handled", refresh);
    };
  }, [own]);
  function respondOwnIncoming(fromUserId: string, accept: boolean) {
    setOwnIncoming((prev) => prev.filter((r) => r.userId !== fromUserId));
    getSocket().emit("friend:respond", { fromUserId, accept }, () => {});
  }

  function placeholder(label: string) {
    showAlert(label, t("profile.comingSoon"));
  }

  function sendFriendRequest() {
    getSocket().emit("friend:request", { toUserId: peerUserId }, (res: any) => {
      if (res?.ok) setFriendStatus(res.accepted ? "friends" : "pending");
      // Onceden hicbir sey olmuyordu: tusa basilir, istek gitmez, uyari da cikmazdi.
      else showAlert(t("friends.requestFailedTitle"), res?.error || t("friends.requestFailedBody"));
    });
  }

  // Arkadas olunan kiside "Takip Et"in karsiligi "Takipten Cik" - onay
  // istenir, onaylaninca arkadaslik kaldirilir (Arkadaslar ekranindaki
  // "Arkadasi sil" ile ayni sunucu olayi).
  function confirmUnfollow() {
    showAlert(t("userProfile.unfollowTitle"), t("userProfile.unfollowBody", { name }), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("userProfile.unfollowUser"),
        style: "destructive",
        onPress: () =>
          getSocket().emit("friend:remove", { userId: peerUserId }, (res: any) => {
            if (res?.ok) setFriendStatus("none");
          }),
      },
    ]);
  }

  // Bu kisinin BANA gonderdigi istegi profilinden kabul et / reddet.
  function respondToFriendRequest(accept: boolean) {
    getSocket().emit("friend:respond", { fromUserId: peerUserId, accept }, (res: any) => {
      if (res?.ok) setFriendStatus(accept ? "friends" : "none");
    });
  }

  function cancelFriendRequest() {
    getSocket().emit("friend:cancel", { toUserId: peerUserId }, () => setFriendStatus("none"));
  }

  function blockPeer() {
    getSocket().emit("friend:block", { userId: peerUserId }, (res: any) => {
      if (res?.ok) {
        showAlert(t("discover.blockedTitle"), t("discover.blockedBody", { name }));
        setFriendStatus("blocked");
      }
    });
  }

  function unblockPeer() {
    getSocket().emit("friend:unblock", { userId: peerUserId }, () => setFriendStatus("none"));
  }

  // Android GERI tusu: acik kucuk menu varsa once onu kapat.
  useAndroidBack(moreMenuOpen || Boolean(videoMenuTarget) || locationVisibilityMenuOpen || birthdayVisibilityMenuOpen, () => {
    if (moreMenuOpen) setMoreMenuOpen(false);
    else if (videoMenuTarget) setVideoMenuTarget(null);
    else if (locationVisibilityMenuOpen) setLocationVisibilityMenuOpen(false);
    else setBirthdayVisibilityMenuOpen(false);
  });

  function reportPost(post: Post) {
    openReport({
      targetUserId: post.userId,
      targetName: profileCache[post.userId]?.name || name,
      contextType: "post",
      contextId: post.id,
      successBody: t("discover.reportedBody"),
    });
  }

  function reportPeer() {
    openReport({ targetUserId: peerUserId, targetName: name, contextType: "profile", successBody: t("discover.reportedBody") });
  }

  // Isim/kullanici adi/biyografi duzenlemeleri eskiden SADECE yerel state'ti -
  // yazip kapatinca hicbir yere kaydedilmiyordu, sayfa yenilenince kayboluyordu.
  type EditableField = "name" | "handle" | "bio" | "profile_location" | "birthday";

  async function persistField(field: EditableField, value: string) {
    if (!own || !myUserId) return;
    if (field === "name" || field === "handle" || field === "birthday") {
      // Zorunlu alanlar: ilk doldurmada sadece "Kaydet ve devam et" ile
      // (hepsi birlikte) kaydediliyor; sonradan da bos/gecersiz bir deger
      // kaydedilmiyor, son kaydedilen degere geri donuluyor.
      if (mustComplete) return;
      const saved = savedRequiredRef.current;
      if (field === "name") {
        const trimmed = value.trim();
        if (!trimmed) {
          setName(saved.name);
          return;
        }
        if (trimmed === saved.name) return;
        const { error } = await supabase.from("profiles").update({ name: trimmed }).eq("id", myUserId);
        if (error) {
          setName(saved.name);
          showAlert(t("userProfile.saveFailed"));
          return;
        }
        saved.name = trimmed;
        setName(trimmed);
        return;
      }
      if (field === "handle") {
        if (value === saved.handle) return;
        const err = handleError(value);
        if (err) {
          setHandle(saved.handle);
          showAlert(t(err === "tooShort" ? "userProfile.handleTooShort" : "userProfile.requiredField"));
          return;
        }
        if (await isHandleTaken(value)) {
          setHandle(saved.handle);
          showAlert(t("userProfile.handleTaken"));
          return;
        }
        const { error } = await supabase.from("profiles").update({ handle: value }).eq("id", myUserId);
        if (error) {
          setHandle(saved.handle);
          showAlert(t(error.code === "23505" ? "userProfile.handleTaken" : "userProfile.saveFailed"));
          return;
        }
        saved.handle = value;
        return;
      }
      // birthday: value "GG.AA.YYYY" bicimindeki kutu metni
      const iso = value ? birthdayInputToIso(value) : "";
      const err = birthdayError(iso);
      if (err) {
        setBirthdayInput(isoToBirthdayInput(saved.birthday));
        showAlert(t(birthdayErrorKey(err)));
        return;
      }
      if (iso === saved.birthday) return;
      const { error } = await supabase.from("profiles").update({ birthday: iso }).eq("id", myUserId);
      if (error) {
        setBirthdayInput(isoToBirthdayInput(saved.birthday));
        showAlert(t("userProfile.saveFailed"));
        return;
      }
      saved.birthday = iso!;
      setBirthday(iso!);
      return;
    }
    await supabase.from("profiles").update({ [field]: value || null }).eq("id", myUserId);
  }

  async function isHandleTaken(value: string): Promise<boolean> {
    if (!myUserId) return false;
    const { data } = await supabase.from("profiles").select("id").eq("handle", value).neq("id", myUserId).limit(1);
    return Boolean(data && data.length > 0);
  }

  function birthdayErrorKey(err: "required" | "invalid" | "tooYoung"): string {
    return err === "required"
      ? "userProfile.requiredField"
      : err === "tooYoung"
        ? "userProfile.birthdayTooYoung"
        : "userProfile.birthdayInvalid";
  }

  const birthdayIsoFromInput = birthdayInput ? birthdayInputToIso(birthdayInput) : "";
  const nameErr = name.trim() ? null : "required";
  const handleErr = handleError(handle);
  const birthdayErr = birthdayError(birthdayIsoFromInput);
  const requiredValid = !nameErr && !handleErr && !birthdayErr;

  // Zorunlu profil sayfasindaki "Kaydet ve devam et" - uc alani BIRLIKTE
  // kaydeder, basariliysa sayfa kapanir.
  async function saveRequiredProfile() {
    if (completeSaving || !myUserId) return;
    setShowRequiredErrors(true);
    if (!requiredValid) return;
    setCompleteSaving(true);
    try {
      if (await isHandleTaken(handle)) {
        setHandleTaken(true);
        return;
      }
      const trimmedName = name.trim();
      const { error } = await supabase
        .from("profiles")
        .update({ name: trimmedName, handle, birthday: birthdayIsoFromInput })
        .eq("id", myUserId);
      if (error) {
        if (error.code === "23505") setHandleTaken(true);
        else showAlert(t("userProfile.saveFailed"));
        return;
      }
      savedRequiredRef.current = { name: trimmedName, handle, birthday: birthdayIsoFromInput! };
      setName(trimmedName);
      setBirthday(birthdayIsoFromInput!);
      setMustComplete(false);
      setShowRequiredErrors(false);
      setEditProfileVisible(false);
    } finally {
      setCompleteSaving(false);
    }
  }

  // Kullanici: profilde isme / kullanici adina / biyografiye / konuma /
  // dogum tarihine basinca duzenleme ACILMASIN - bunlar sadece "Profili
  // Duzenle" ekranindan degisir. Asagidaki satirlar bu yuzden `disabled`.
  function toggleFieldEdit(field: EditableField) {
    if (!own) return;
    setEditingField(field);
  }

  function closeFieldEdit(field: EditableField, value: string) {
    setEditingField(null);
    persistField(field, value);
  }

  async function removeAvatar() {
    setAvatarSheetVisible(false);
    setAvatarUrl("");
    const { data } = await supabase.auth.getUser();
    const userId = data.user?.id;
    if (!userId) return;
    await supabase.from("profiles").update({ avatar_url: null }).eq("id", userId);
  }

  async function pickFromGallery() {
    setAvatarSheetVisible(false);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAlert(t("dm.permissionRequiredTitle"), t("dm.permissionRequiredBody"));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.[0]) return;
    await uploadAvatar(result.assets[0].uri);
  }

  // DMScreen.tsx'teki openCamera ile AYNI akis (OS'in kendi kamera
  // uygulamasini acan ImagePicker.launchCameraAsync) - sadece kare [1,1]
  // kirpma avatar'a ozel.
  async function takeAvatarPhoto() {
    setAvatarSheetVisible(false);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      showAlert(t("dm.permissionRequiredTitle"), t("dm.cameraPermissionRequiredBody"));
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (result.canceled || !result.assets?.[0]) return;
    await uploadAvatar(result.assets[0].uri);
  }

  // avatars storage bucket (supabase/migrations/0001_init.sql) zaten hazirdi -
  // sadece client tarafindaki yukleme hic yazilmamisti. "avatars/<userId>/..."
  // yoluna sadece kendi klasorune yazma izni var (avatar_owner_write policy).
  async function uploadAvatar(uri: string) {
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) return;
    setUploadingAvatar(true);
    try {
      const arrayBuffer = await uriToArrayBuffer(uri);
      const ext = uri.split(".").pop()?.toLowerCase() || "jpg";
      const contentType = ext === "png" ? "image/png" : "image/jpeg";
      const path = `${userId}/avatar.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(path, arrayBuffer, { contentType, upsert: true });
      if (uploadError) throw uploadError;
      const { data: publicUrlData } = supabase.storage.from("avatars").getPublicUrl(path);
      // "upsert" ayni path'e yazdigi icin URL degismiyor - tarayici/CDN
      // onbellegi eski resmi gosterebilir, sona bir "cache-bust" ekliyoruz.
      const bustedUrl = `${publicUrlData.publicUrl}?t=${Date.now()}`;
      const { error: updateError } = await supabase.from("profiles").update({ avatar_url: bustedUrl }).eq("id", userId);
      if (updateError) throw updateError;
      setAvatarUrl(bustedUrl);
    } catch (err: any) {
      showAlert(t("userProfile.uploadFailedTitle"), err?.message || t("userProfile.uploadFailedBody"));
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function removeBannerPhoto() {
    setBannerUrl("");
    const { data } = await supabase.auth.getUser();
    const userId = data.user?.id;
    if (!userId) return;
    await supabase.from("profiles").update({ banner_url: null }).eq("id", userId);
  }

  async function pickBannerPhoto() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAlert(t("dm.permissionRequiredTitle"), t("dm.permissionRequiredBody"));
      return;
    }
    // Banner SCREEN_WIDTH x BANNER_HEIGHT oraniyla kirpiliyor - avatarin
    // kare [1,1] oraninin aksine, banner'in GERCEK gorunur en-boy orani.
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: BANNER_ASPECT,
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.[0]) return;
    await uploadBannerPhoto(result.assets[0].uri);
  }

  async function takeBannerPhoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      showAlert(t("dm.permissionRequiredTitle"), t("dm.cameraPermissionRequiredBody"));
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: BANNER_ASPECT,
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.[0]) return;
    await uploadBannerPhoto(result.assets[0].uri);
  }

  // avatars bucket'iyla AYNI desen (0026_profile_banner_photo.sql) -
  // "banners/<userId>/..." yoluna sadece kendi klasorune yazma izni var.
  async function uploadBannerPhoto(uri: string) {
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) return;
    setUploadingBanner(true);
    try {
      const arrayBuffer = await uriToArrayBuffer(uri);
      const ext = uri.split(".").pop()?.toLowerCase() || "jpg";
      const contentType = ext === "png" ? "image/png" : "image/jpeg";
      const path = `${userId}/banner.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("banners")
        .upload(path, arrayBuffer, { contentType, upsert: true });
      if (uploadError) throw uploadError;
      const { data: publicUrlData } = supabase.storage.from("banners").getPublicUrl(path);
      const bustedUrl = `${publicUrlData.publicUrl}?t=${Date.now()}`;
      const { error: updateError } = await supabase.from("profiles").update({ banner_url: bustedUrl }).eq("id", userId);
      if (updateError) throw updateError;
      setBannerUrl(bustedUrl);
    } catch (err: any) {
      showAlert(t("userProfile.uploadFailedTitle"), err?.message || t("userProfile.uploadFailedBody"));
    } finally {
      setUploadingBanner(false);
    }
  }

  // Galeriye GERCEK fotograf yukleme - avatarin tek dosyalik "upsert" deseninin
  // aksine, her secim YENI bir satir/dosya olusturur (bkz. 0004_gallery_
  // photos.sql) cunku bir kullanicinin birden fazla galeri fotografi olabilir.
  // GEÇMİŞ'teki bir video kartına dokununca, o videoyla GERÇEK yeni bir oda
  // açıp dogrudan icine giriyoruz - "+" ile yeni oda acma (DiscoverScreen.tsx
  // createRoomWithSource) ile AYNI room:create cagrisi, sadece kaynak
  // kaydedilmis gecmisten geliyor. Eskiden bu kartlarin HICBIR onPress'i yoktu.
  function openHistoryVideo(item: HistoryItem) {
    if (!item.mediaUrl || !item.mediaType) {
      showAlert(t("userProfile.videoUnavailableTitle"), t("userProfile.videoUnavailableBody"));
      return;
    }
    const source: MediaSource = {
      type: item.mediaType as SourceType,
      url: item.mediaUrl,
      label: item.mediaLabel,
      coverUrl: item.mediaCoverUrl || undefined,
    };
    getSocket()
      .timeout(8000)
      .emit("room:create", { name, isPublic: true, source }, (err: any, res: any) => {
        if (err) return showAlert(t("discover.createFailedTitle"), t("common.connectionIssueBody"));
        if (res?.ok) onOpenRoom?.(res.room);
        else showAlert(t("discover.createFailedTitle"), res?.error || t("common.unknownError"));
      });
  }


  const SECTION_VISIBILITY_SETTERS = {
    posts: setPostsVisibility,
    tagged: setTaggedVisibility,
    history: setHistoryVisibility,
    liked: setLikedVisibility,
  } as const;
  const SECTION_VISIBILITY_COLUMN = {
    posts: "posts_visibility",
    tagged: "tagged_visibility",
    history: "history_visibility",
    liked: "liked_visibility",
  } as const;

  function setSectionVisibility(
    section: "posts" | "tagged" | "history" | "liked",
    value: "public" | "private" | "friends"
  ) {
    if (!own || !myUserId) return;
    SECTION_VISIBILITY_SETTERS[section](value);
    setSectionVisibilityMenuOpen(null);
    supabase
      .from("profiles")
      .update({ [SECTION_VISIBILITY_COLUMN[section]]: value })
      .eq("id", myUserId);
  }

  // Duzenlenen gonderi (null = yeni gonderi yaziliyor).
  function openEditPost(post: Post) {
    setEditingPost(post);
    setComposerText(post.text || "");
    setComposerImages(post.imageUrls.map((url) => ({ uri: url, type: isVideoUrl(url) ? ("video" as const) : ("image" as const) })));
    setComposerLocation(post.locationName || "");
    setComposerTaggedIds(post.taggedUserIds);
    setComposerVisibility(post.visibility);
    setComposerVisibilityMenuOpen(false);
    setComposerLocationFieldVisible(!!post.locationName);
    // Anket duzenlenmez (verilmis oylar bozulmasin); gonderide oldugu gibi kalir.
    setComposerPollBuilderVisible(false);
    setComposerPollQuestion("");
    setComposerPollOptions(["", ""]);
    setComposerPollOptionImages([null, null]);
    setComposerVisible(true);
  }

  function openComposer() {
    setEditingPost(null);
    setComposerText("");
    setComposerImages([]);
    setComposerLocation("");
    setComposerTaggedIds([]);
    setComposerVisibility("public");
    setComposerVisibilityMenuOpen(false);
    setComposerLocationFieldVisible(false);
    setComposerPollBuilderVisible(false);
    setComposerPollQuestion("");
    setComposerPollOptions(["", ""]);
    setComposerPollOptionImages([null, null]);
    setComposerVisible(true);
  }

  // PollComposerModal'in sag ustteki okuna basilinca - anket gonderiye eklenir
  function handleComposerPollDone(question: string, options: string[], optionImages: (string | null)[]) {
    setComposerPollQuestion(question);
    setComposerPollOptions(options);
    setComposerPollOptionImages(optionImages);
    setComposerPollBuilderVisible(false);
  }

  // Galeri ikonu: telefonda DMScreen'deki uygulama-ici galeri; web'de o
  // galeri calismadigi icin (bkz. GalleryPickerModal) eski sistem secicisi.
  function openComposerGallery() {
    if (composerImages.length >= 2) return;
    if (Platform.OS === "web") {
      pickComposerImages();
      return;
    }
    setComposerGalleryVisible(true);
  }

  function handleComposerGalleryPicked(picked: GalleryPickedAsset[]) {
    setComposerGalleryVisible(false);
    const items: ComposerMedia[] = picked.map((a) => ({ uri: a.uri, type: a.type, mimeType: a.mimeType }));
    if (items.length) setComposerImages((prev) => [...prev, ...items].slice(0, 2));
  }

  function removeComposerPoll() {
    setComposerPollQuestion("");
    setComposerPollOptions(["", ""]);
    setComposerPollOptionImages([null, null]);
  }

  // Kullanici: "konum isaretine basinca mesajlar kisminda konum gondere
  // bastigimizda acilan konum secme sayfasi acilsin" - artik telefonun o
  // anki konumunu otomatik almiyoruz; DMScreen'deki AYNI LocationPickerModal
  // aciliyor (harita, pin, arama). Gonderiye sokak/kapi numarasi YAZILMAZ,
  // sadece "ilce, il" (shortLabel) - gonderi herkese acik olabilir.
  function openComposerLocationPicker() {
    setComposerLocationPickerVisible(true);
  }

  async function handleComposerLocationPicked(loc: PickedLocation) {
    setComposerLocationPickerVisible(false);
    setComposerLocationFieldVisible(true);
    if (loc.shortLabel) {
      setComposerLocation(loc.shortLabel);
      return;
    }
    // Kisa ad henuz gelmediyse (harita yeni kaydirildi / ag yok) koordinattan
    // cihaz-ici reverseGeocodeAsync ile uret.
    setComposerLocationLoading(true);
    setComposerLocation("");
    try {
      const results = await Location.reverseGeocodeAsync({ latitude: loc.latitude, longitude: loc.longitude });
      const place = results[0];
      if (place) {
        const label = [place.district || place.subregion, place.city || place.region].filter(Boolean).join(", ");
        setComposerLocation(label || place.country || "");
      }
    } catch {
      // yer adi bulunamadi - kutu "konum alinamadi" gosterir, gonderiye konum eklenmez
    } finally {
      setComposerLocationLoading(false);
    }
  }

  function removeComposerLocation() {
    setComposerLocationFieldVisible(false);
    setComposerLocation("");
  }

  async function pickComposerImages() {
    if (composerImages.length >= 2) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAlert(t("dm.permissionRequiredTitle"), t("dm.permissionRequiredBody"));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images", "videos"],
      allowsMultipleSelection: true,
      selectionLimit: 2 - composerImages.length,
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.length) return;
    const items: ComposerMedia[] = result.assets.map((a) => ({
      uri: a.uri,
      type: a.type === "video" ? "video" : "image",
      mimeType: a.mimeType,
    }));
    setComposerImages((prev) => [...prev, ...items].slice(0, 2));
  }

  function removeComposerImage(uri: string) {
    setComposerImages((prev) => prev.filter((m) => m.uri !== uri));
  }

  // Kamera ikonu: DMScreen'deki hizli kamera ekraninin AYNISI
  // (PhotoCameraModal - Fotograf ve Video modu).
  function openComposerCamera() {
    if (composerImages.length >= 2) return;
    setComposerCameraVisible(true);
  }

  function handleComposerCameraPhoto(uri: string) {
    setComposerCameraVisible(false);
    setComposerImages((prev) => [...prev, { uri, type: "image" as const }].slice(0, 2));
  }

  function handleComposerCameraVideo(uri: string) {
    setComposerCameraVisible(false);
    setComposerImages((prev) => [...prev, { uri, type: "video" as const, mimeType: "video/mp4" }].slice(0, 2));
  }

  function handleComposerCameraOpenGallery() {
    setComposerCameraVisible(false);
    openComposerGallery();
  }


  // Gonderi olusturma / duzenleme ekranindaki onizlemeye basinca: fotograf
  // izleme ekrani (birden fazlaysa kaydirmali), video ise video ekrani.
  function openComposerMedia(uri: string, type: "image" | "video") {
    const sentAt = editingPost?.createdAt ?? Date.now();
    const caption = composerText.trim() || undefined;
    if (type === "video") {
      setPostVideoViewer({ uri, senderName: name, sentAt, caption });
      return;
    }
    const photos = composerImages.filter((m) => m.type === "image").map((m) => m.uri);
    setPostPhotoViewer({ photos, index: Math.max(0, photos.indexOf(uri)), senderName: name, sentAt, caption });
  }

  function toggleComposerTag(userId: string) {
    setComposerTaggedIds((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]));
  }

  // "Paylaş" - gallery fotograflarindaki uploadGalleryPhoto ile AYNI direkt
  // Supabase Storage yukleme deseni, sadece hedef bucket "post-images" ve
  // sonunda tek bir "posts" satiri ekleniyor (metin + en fazla 2 foto +
  // konum adi + etiketlenen kisi id'leri).
  function composerValidPollEntries() {
    return composerPollOptions
      .map((o, i) => ({ text: o.trim(), image: composerPollOptionImages[i] || null }))
      .filter((e) => e.text);
  }

  function composerValidPollOptions() {
    return composerValidPollEntries().map((e) => e.text);
  }

  function composerHasValidPoll() {
    return Boolean(composerPollQuestion.trim()) && composerValidPollOptions().length >= 2;
  }

  function composerHasContent() {
    // Duzenlemede gonderinin kendi anketi de icerik sayilir.
    return Boolean(composerText.trim()) || composerImages.length > 0 || composerHasValidPoll() || Boolean(editingPost?.pollQuestion);
  }

  async function uploadComposerImage(uri: string, type: "image" | "video" = "image", mimeType?: string | null): Promise<string> {
    const arrayBuffer = await uriToArrayBuffer(uri);
    const { ext, contentType } = postMediaFileInfo(uri, type, mimeType);
    const fileName = `${Date.now()}-${randomFileToken()}.${ext}`;
    const path = `${myUserId}/${fileName}`;
    const { error: uploadError } = await supabase.storage.from("post-images").upload(path, arrayBuffer, { contentType });
    if (uploadError) throw uploadError;
    const { data: publicUrlData } = supabase.storage.from("post-images").getPublicUrl(path);
    return publicUrlData.publicUrl;
  }

  async function submitPost() {
    if (!myUserId) return;
    const pollEntries = composerValidPollEntries();
    const hasValidPoll = composerHasValidPoll();
    if (!composerHasContent()) return;
    if (editingPost) return saveEditedPost(editingPost);
    setPostingBusy(true);
    try {
      const imageUrls: string[] = [];
      for (const media of composerImages) {
        imageUrls.push(await uploadComposerImage(media.uri, media.type, media.mimeType));
      }
      const pollOptionImageUrls: (string | null)[] = [];
      if (hasValidPoll) {
        for (const entry of pollEntries) {
          pollOptionImageUrls.push(entry.image ? await uploadComposerImage(entry.image) : null);
        }
      }
      const { data: row, error: insertError } = await supabase
        .from("posts")
        .insert({
          user_id: myUserId,
          text: composerText.trim() || null,
          image_urls: imageUrls,
          location_name: composerLocation.trim() || null,
          tagged_user_ids: composerTaggedIds,
          poll_question: hasValidPoll ? composerPollQuestion.trim() : null,
          poll_options: hasValidPoll ? pollEntries.map((e) => e.text) : null,
          poll_option_images: hasValidPoll ? pollOptionImageUrls : null,
          visibility: composerVisibility,
        })
        .select("id,user_id,text,image_urls,location_name,tagged_user_ids,poll_question,poll_options,poll_option_images,visibility,created_at")
        .single();
      if (insertError) throw insertError;
      setPosts((prev) => [rowToPost(row), ...prev]);
      if (composerTaggedIds.length) {
        setProfileCache((prev) => {
          const next = { ...prev };
          for (const id of composerTaggedIds) {
            const friend = composerFriends.find((f) => f.userId === id);
            if (friend) next[id] = { ...next[id], name: friend.name, handle: next[id]?.handle || "", avatarUrl: next[id]?.avatarUrl || "" };
          }
          return next;
        });
      }
      setComposerVisible(false);
    } catch (err: any) {
      showAlert(t("userProfile.postFailedTitle"), err?.message || t("userProfile.postFailedBody"));
    } finally {
      setPostingBusy(false);
    }
  }

  // Gonderi duzenleme: yazi, fotograf/video, konum, etiket ve gorunurluk
  // guncellenir. Zaten yuklu olan fotograflar yeniden yuklenmez; cikarilanlar
  // depodan silinir. Anket ve paylasim tarihi degismez.
  async function saveEditedPost(post: Post) {
    if (!myUserId) return;
    setPostingBusy(true);
    try {
      const imageUrls: string[] = [];
      for (const media of composerImages) {
        imageUrls.push(/^https?:\/\//.test(media.uri) && post.imageUrls.includes(media.uri) ? media.uri : await uploadComposerImage(media.uri, media.type, media.mimeType));
      }
      const { data: row, error } = await supabase
        .from("posts")
        .update({
          text: composerText.trim() || null,
          image_urls: imageUrls,
          location_name: composerLocation.trim() || null,
          tagged_user_ids: composerTaggedIds,
          visibility: composerVisibility,
        })
        .eq("id", post.id)
        .select("id,user_id,text,image_urls,location_name,tagged_user_ids,poll_question,poll_options,poll_option_images,visibility,created_at")
        .single();
      if (error) throw error;
      const updated = rowToPost(row);
      setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, ...updated } : p)));
      for (const url of post.imageUrls) {
        if (imageUrls.includes(url)) continue;
        const path = url.split("/post-images/")[1]?.split("?")[0];
        if (path) supabase.storage.from("post-images").remove([path]).then(() => {}, () => {});
      }
      setComposerVisible(false);
      setEditingPost(null);
    } catch (err: any) {
      showAlert(t("userProfile.postFailedTitle"), err?.message || t("userProfile.postFailedBody"));
    } finally {
      setPostingBusy(false);
    }
  }

  function confirmDeletePost(post: Post) {
    if (!own) return;
    showAlert(t("userProfile.deletePostTitle"), t("userProfile.deletePostBody"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("userProfile.delete"), style: "destructive", onPress: () => deletePost(post) },
    ]);
  }

  async function deletePost(post: Post) {
    setPosts((prev) => prev.filter((p) => p.id !== post.id));
    await supabase.from("posts").delete().eq("id", post.id);
    for (const url of post.imageUrls) {
      const path = url.split("/post-images/")[1]?.split("?")[0];
      if (path) await supabase.storage.from("post-images").remove([path]);
    }
  }

  function confirmRemoveFromHistory(target: { item: HistoryItem; list: "history" | "liked" }) {
    const isLiked = target.list === "liked";
    showAlert(
      t(isLiked ? "userProfile.removeFromLikedTitle" : "userProfile.removeFromHistoryTitle"),
      t(isLiked ? "userProfile.removeFromLikedBody" : "userProfile.removeFromHistoryBody"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t(isLiked ? "userProfile.removeFromLiked" : "userProfile.removeFromHistory"),
          style: "destructive",
          onPress: () => removeFromHistory(target),
        },
      ]
    );
  }

  // Kaldirma / gorunurluk degisikligi ANINDA ekranda yapilir, sunucuya
  // kaydedilir (bkz. 0059_history_item_visibility.sql); kaydedilemezse
  // eski haline dondurulur ve kullaniciya soylenir.
  function removeFromHistory(target: { item: HistoryItem; list: "history" | "liked" }) {
    const setList = target.list === "history" ? setHistory : setLikedHistory;
    let snapshot: HistoryItem[] = [];
    setList((prev) => {
      snapshot = prev;
      return prev.filter((h) => h.eventId !== target.item.eventId);
    });
    getSocket().emit("user:historyItemRemove", { list: target.list, eventId: target.item.eventId }, (res: any) => {
      if (res?.ok) return;
      setList(snapshot);
      showAlert(t("userProfile.historySaveFailed"));
    });
  }

  function setVideoItemVisibility(target: { item: HistoryItem; list: "history" | "liked" }, value: "public" | "private" | "friends") {
    const setList = target.list === "history" ? setHistory : setLikedHistory;
    const previous = target.item.visibility || "public";
    const apply = (v: "public" | "private" | "friends") =>
      setList((prev) => prev.map((h) => (h.eventId === target.item.eventId ? { ...h, visibility: v } : h)));
    apply(value);
    getSocket().emit("user:historyItemVisibility", { list: target.list, eventId: target.item.eventId, visibility: value }, (res: any) => {
      if (res?.ok) return;
      apply(previous);
      showAlert(t("userProfile.historySaveFailed"));
    });
  }

  // Ucgen (uc nokta) ikonuna basinca ciplak kendi konumunda acilan rozet -
  // History/Liked kartlarindaki uc nokta menusu, kullanicinin gonderdigi
  // referans goruntudeki gibi tam ekran alt sheet DEGIL, tetikleyici
  // ikonun hemen altina/sagina sabitlenmis kucuk bir acilir kutu (ayni
  // tab.visibility menulerinin (styles.visibilityMenu) kullandigi desen).
  function renderVideoMenu(item: HistoryItem, list: "history" | "liked") {
    const target = { item, list };
    const open = videoMenuTarget?.item.eventId === item.eventId;
    const menuView = videoMenuShowVisibility ? "visibility" : videoMenuShowPlaylist ? "playlist" : "main";
    const isPinned = pinnedEventIds.has(item.eventId);
    function closeMenu() {
      setVideoMenuTarget(null);
      setVideoMenuShowVisibility(false);
      setVideoMenuShowPlaylist(false);
    }
    return (
      <View style={styles.videoMenuAnchor}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("more")}
          hitSlop={{ top: scalePx(10), bottom: scalePx(10), left: scalePx(10), right: scalePx(10) }}
          onPress={(e) => {
            e.stopPropagation();
            if (open) {
              closeMenu();
            } else {
              setVideoMenuTarget(target);
              setVideoMenuShowVisibility(false);
              setVideoMenuShowPlaylist(false);
            }
          }}
        >
          <Icon name="moreHoriz" size={18} color={MUTED} />
        </TouchableOpacity>
        {open && (
          <View style={[styles.visibilityMenu, styles.videoActionMenuPos]}>
            {menuView === "main" && (
              <>
                <TouchableOpacity
                  style={styles.visibilityMenuRow}
                  onPress={(e) => {
                    e.stopPropagation();
                    closeMenu();
                    openHistoryVideo(item);
                  }}
                >
                  <PlayCircle size={16} color="#FFFFFF" />
                  <Text style={styles.videoMenuRowText}>{t("userProfile.openRoom")}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.visibilityMenuRow}
                  onPress={(e) => {
                    e.stopPropagation();
                    setVideoMenuShowPlaylist(true);
                  }}
                >
                  <ListPlus size={16} color="#FFFFFF" />
                  <Text style={styles.videoMenuRowText}>{t("userProfile.addToPlaylist")}</Text>
                </TouchableOpacity>
                {own ? (
                  <>
                    <TouchableOpacity
                      style={styles.visibilityMenuRow}
                      onPress={(e) => {
                        e.stopPropagation();
                        setVideoMenuShowVisibility(true);
                      }}
                    >
                      <Eye size={16} color="#FFFFFF" />
                      <Text style={styles.videoMenuRowText}>{t("userProfile.changeVisibility")}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.visibilityMenuRow}
                      onPress={(e) => {
                        e.stopPropagation();
                        closeMenu();
                        togglePinHistoryItem(item.eventId);
                      }}
                    >
                      {isPinned ? <PinOff size={16} color="#FFFFFF" /> : <Pin size={16} color="#FFFFFF" />}
                      <Text style={styles.videoMenuRowText}>{isPinned ? t("userProfile.unpinRoom") : t("userProfile.pinRoom")}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.visibilityMenuRow}
                      onPress={(e) => {
                        e.stopPropagation();
                        closeMenu();
                        confirmRemoveFromHistory(target);
                      }}
                    >
                      <Trash2 size={16} color="#FFFFFF" />
                      <Text style={styles.videoMenuRowText}>
                        {t(list === "liked" ? "userProfile.removeFromLiked" : "userProfile.removeFromHistory")}
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <TouchableOpacity
                      style={styles.visibilityMenuRow}
                      onPress={(e) => {
                        e.stopPropagation();
                        closeMenu();
                        friendStatus === "blocked" ? unblockPeer() : blockPeer();
                      }}
                    >
                      <Icon name="block" size={16} color="#FFFFFF" />
                      <Text style={styles.videoMenuRowText}>
                        {t(friendStatus === "blocked" ? "profileOptions.unblock" : "profileOptions.block")}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.visibilityMenuRow}
                      onPress={(e) => {
                        e.stopPropagation();
                        closeMenu();
                        reportPeer();
                      }}
                    >
                      <Icon name="warning" size={16} color="#FF6B6B" />
                      <Text style={[styles.videoMenuRowText, { color: "#FF6B6B" }]}>{t("profileOptions.report")}</Text>
                    </TouchableOpacity>
                  </>
                )}
              </>
            )}
            {menuView === "visibility" &&
              (
                [
                  { key: "public" as const, label: t("userProfile.visibilityPublic"), VisIcon: WorldIcon },
                  { key: "private" as const, label: t("userProfile.visibilityPrivate"), VisIcon: PrivacyLockIcon },
                  { key: "friends" as const, label: t("userProfile.visibilityFriends"), VisIcon: Users },
                ] as const
              ).map((opt) => (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.visibilityMenuRow, (item.visibility || "public") === opt.key && styles.visibilityMenuRowActive]}
                  onPress={(e) => {
                    e.stopPropagation();
                    closeMenu();
                    setVideoItemVisibility(target, opt.key);
                  }}
                >
                  <opt.VisIcon size={16} color="#FFFFFF" />
                  <Text style={styles.videoMenuRowText}>{opt.label}</Text>
                </TouchableOpacity>
              ))}
            {menuView === "playlist" &&
              (
                [
                  // Muzik ve Dizi/Film listeleri gecmisten KENDILIGINDEN olusur
                  // (elle eklenemez) - eskiden bu iki satir "Yakinda" diyordu.
                  { key: "blank" as const, label: t("userProfile.playlistBlank"), PlaylistIcon: ListVideo },
                ] as const
              ).map((opt) => (
                <TouchableOpacity
                  key={opt.key}
                  style={styles.visibilityMenuRow}
                  onPress={(e) => {
                    e.stopPropagation();
                    closeMenu();
                    if (item.mediaUrl) addToBlankPlaylist(item.mediaUrl);
                  }}
                >
                  <opt.PlaylistIcon size={16} color="#FFFFFF" />
                  <Text style={styles.videoMenuRowText}>{opt.label}</Text>
                </TouchableOpacity>
              ))}
          </View>
        )}
      </View>
    );
  }

  const initial = upper(name.charAt(0));
  // Kapak esnemesi: iOS'ta bounce (negatif kaydirma), digerlerinde cekme.
  const bannerStretch = Math.max(0, -scrollY) + pull;
  // Kucuk profil bari - OPAK, kaydirmaya birebir bagli:
  //  - Kimlik satiri (pp + isim) ekranin ustunden asagi iner; gercek sekme
  //    satiri da asagidan yukari gelir. Opak zemin kimlik satiriyla birlikte
  //    iner (altinda bos serit birakmaz).
  //  - Sekme satiri yaklasirken zemin onun ustune dogru uzar; kimlik
  //    satirinin alt kenari sekmelerin ustune DEGDIGI anda sekme satiri bara
  //    yapisir ve onunla kalir ("sekme cubugunu alip devam eder").
  //  - Geri kaydirinca ayni hareket tersinden: bar sekmeleri ayni noktada
  //    birakir ve yukari cekilir.
  // Sekme ikonlari hic kaybolmaz: bardaki kopyasi, gercek satirin tam
  // ustunde onunla birlikte hareket eder, sonra sabitlenir.
  // Ustte kamera/bildirim cubugu icin bosluk - BARIN parcasi; cihazin
  // guvenli alani, en az 44 (bkz. bannerActionsRow top: 44).
  const stickyTopInset = Math.max(insets.top, 44);
  const stickyHeadHeight = stickyTopInset + s(STICKY_HEADER_ROW);
  const stickyBarHeight = stickyHeadHeight + tabsRowH + 1;
  // Sekmelerin bara yapistigi kaydirma noktasi.
  const stickyEnd = tabsBottom != null ? tabsBottom - stickyBarHeight : Infinity;
  const stickyReady = tabsBottom != null && stickyEnd > 0;
  const stickyFrom = stickyEnd - stickyBarHeight;
  const stickyVisible = stickyReady && scrollY > stickyFrom;
  const stickyHeadOn = stickyReady && scrollY > stickyEnd - tabsRowH - s(STICKY_HEADER_ROW) / 2;
  const stickyPinned = stickyReady && scrollY >= stickyEnd - 0.5;
  const stickyAnims = useMemo(() => {
    if (!stickyReady) return null;
    const range = [stickyFrom, stickyEnd];
    return {
      // Zemin: once kimlik satiriyla ayni hizda iner, son "sekme satiri
      // boyu" kadar yolda hizlanip sekmelerin arkasina uzar.
      // Opak zemin kaydirmayla birebir ayni hizda yukaridan iner.
      sheet: scrollAnim.interpolate({ inputRange: range, outputRange: [-stickyBarHeight, 0], extrapolate: "clamp" }),
      // Kimlik satiri (pp + isim) KAYMAZ: bastan beri bildirim cubugunun
      // hemen altindaki yerinde durur. Zeminin ICINDE, zeminin hareketini
      // tam tersine alarak sabit kalir; zemin inerken onun alt kenariyla
      // acilir (alttaki icerikle ust uste binmez).
      head: scrollAnim.interpolate({ inputRange: range, outputRange: [stickyBarHeight, 0], extrapolate: "clamp" }),
      tabs: scrollAnim.interpolate({ inputRange: range, outputRange: [stickyBarHeight, 0], extrapolate: "clamp" }),
      tabsOpacity: scrollAnim.interpolate({ inputRange: [stickyFrom - 1, stickyFrom], outputRange: [0, 1], extrapolate: "clamp" }),
    };
  }, [scrollAnim, stickyReady, stickyFrom, stickyEnd, stickyBarHeight, stickyHeadHeight, stickyTopInset, tabsRowH]);
  function selectTabFromStickyBar(key: "posts" | "tagged" | "history" | "liked") {
    setTopTab(key);
    setSectionVisibilityMenuOpen(null);
    // Yeni sekmenin icerigi barin hemen altindan baslasin.
    if (tabsBottom != null) scrollRef.current?.scrollTo({ y: Math.max(0, stickyEnd), animated: false });
  }
  const historyListBase =
    historyTab === "liked" ? likedHistory : historyTab === "best" ? [...history].sort((a, b) => b.participantCount - a.participantCount) : history;
  // "Sabitle" ile sabitlenen kayitlar - digerlerinin aralarindaki sirayi
  // BOZMADAN (stable sort) - her zaman listenin basina gelir.
  const historyList = [...historyListBase].sort(
    (a, b) => Number(pinnedEventIds.has(b.eventId)) - Number(pinnedEventIds.has(a.eventId))
  );
  const likedHistorySorted = [...likedHistory].sort(
    (a, b) => Number(pinnedEventIds.has(b.eventId)) - Number(pinnedEventIds.has(a.eventId))
  );
  const postsSorted = [...posts].sort((a, b) => Number(pinnedPostIds.has(b.id)) - Number(pinnedPostIds.has(a.id)));
  const taggedPostsSorted = [...taggedPosts].sort((a, b) => Number(pinnedPostIds.has(b.id)) - Number(pinnedPostIds.has(a.id)));

  return (
    <View style={styles.screen} {...pullResponder.panHandlers}>
      <Animated.ScrollView
        ref={scrollRef as any}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollAnim } } }], {
          useNativeDriver: true,
          listener: (e: any) => {
            scrollYRef.current = e.nativeEvent.contentOffset.y;
            setScrollY(e.nativeEvent.contentOffset.y);
          },
        })}
        scrollEventThrottle={16}
      >
        <View style={pull > 0 ? { transform: [{ translateY: pull }] } : undefined}>
        {/* Ust blok sekme satiri + alt cizgisiyle biter - alt kenari kucuk
            profil barinin tam oturacagi kaydirma noktasini belirler. */}
        <View
          style={[styles.topBlock, sectionVisibilityMenuOpen && { zIndex: 20 }]}
          onLayout={(e) => setTabsBottom(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}
        >
        {/* Kapak fotografi ekranin en ustunden (ScrollView'in dolgusu olmadan)
            baslasin diye bu satir artik akisin icinde yer kaplamiyor - geri/
            diger butonu banner'in UZERINE mutlak konumlu olarak biniyor.
            "Profil" TAB'i olarak (own=true) kullanildiginda onBack hic
            verilmez - donulecek bir "geri" hedefi olmadigi icin (kalici
            bir sekme) ok hic gosterilmiyor (bkz. RootNavigator.tsx
            MyProfileRoute). Baska birinin profili (own=false, disaridaki
            Stack) ya da eski kullanim yerlerinde onBack hep verilir. */}
        <View style={[styles.bannerWrap, !bannerUrl && styles.bannerWrapEmpty, bannerStretch > 0 && { overflow: "visible" }]}>
          {/* Esneme katmani - cekildikce yukari dogru uzar; "cover" oldugu
              icin fotograf da orantili buyur (zoom). */}
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { backgroundColor: bannerUrl ? "#ECECE8" : "#55554F", overflow: "hidden" }, bannerStretch > 0 && { top: -bannerStretch }]}
          >
            {!!bannerUrl && <Image source={{ uri: bannerUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
          </View>
          {/* Kullanici: "profil ve kapak fotografina basinca mesajlardaki
              fotograf izleme sayfasinda gorebilsek" - kapak fotografi varsa
              profil fotografi gibi PhotoViewerModal'da acilir; yoksa (kendi
              profilinde) kapak fotografi secme menusu. Ustteki +/ayarlar/geri
              butonlari bunun USTUNDE kalir. */}
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={0.9}
            disabled={!bannerUrl && !own}
            onPress={() => (bannerUrl ? setViewingPhotoUrl(bannerUrl) : setBannerSheetVisible(true))}
          />
          {own ? (
            <View style={styles.bannerActionsRow}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("newPost")} style={styles.bannerActionButton} onPress={openComposer} hitSlop={6}>
                <Plus size={18} color={TEXT} strokeWidth={3} />
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("settings")}
                style={styles.bannerActionButton}
                onPress={() => (onOpenSettings ? onOpenSettings() : placeholder(t("tabs.settings")))}
                hitSlop={6}
              >
                <Icon name="settings" size={18} color={TEXT} />
              </TouchableOpacity>
            </View>
          ) : (
            onBack && (
              <View style={styles.bannerActionsRow}>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.back")} style={styles.bannerActionButton} onPress={onBack} hitSlop={10}>
                  <View style={{ transform: [{ rotate: "-90deg" }] }}>
                    <CircleArrowDown size={20} color={TEXT} strokeWidth={2} />
                  </View>
                </TouchableOpacity>
              </View>
            )
          )}
        </View>

        {/* Banner'in alt kenarindaki yuvarlak "kabarti" - pp'den BUYUK,
            pp'nin tam ortasinda. Üst yarisi banner'in icini oyuyor gibi
            gorunur, alt yarisi zaten govdeyle AYNI arkaplani gosterdigi
            icin govdeye kesintisiz karisir. */}
        <View pointerEvents="none" style={[styles.bannerNotch, { left: s(NOTCH_X), top: s(NOTCH_Y) }]}>
          <View style={[styles.avatarBgWindow, { left: -s(NOTCH_X), top: -s(NOTCH_Y) + scrollY - pull }]}>
            <AppBackground />
          </View>
        </View>

        {/* PP (fotograf/bas harf icerigi) gecici olarak kaldirildi, ama
            CERCEVE kullanicinin istegiyle banner uzerinde KALMALI. Cerceve
            ve ic ayri renkler (beyaz cerceve + degrade ic) DEGIL - tek bir
            daire, ucdan uca Discover ile AYNI paylasilan arkaplana
            (App.tsx'teki AppBackground degradesi) tabi. */}
        <TouchableOpacity
          style={[styles.avatarSquareWrap, styles.avatarSquareOverlap]}
          activeOpacity={avatarUrl || own ? 0.8 : 1}
          onPress={() => (avatarUrl ? setViewingPhotoUrl(avatarUrl) : own && setAvatarSheetVisible(true))}
          onLongPress={() => own && setAvatarSheetVisible(true)}
          delayLongPress={350}
          disabled={!avatarUrl && !own}
        >
          <View style={styles.avatarSquareCore}>
            {/* Fotograf/bas harf YOKKEN (uploadingAvatar da degilken) bu
                arkaplan penceresi gorunur kalir - fotograf gelince onun
                UZERINE biner, tamamen kapatir. */}
            <View
              style={[
                styles.avatarBgWindow,
                { left: -s(AVATAR_SCREEN_X), top: -s(AVATAR_SCREEN_Y) + scrollY - pull },
              ]}
            >
              <AppBackground />
            </View>
            {uploadingAvatar ? (
              <Spinner place="fotoYukleme" />
            ) : avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
            ) : (
              // Pp henuz eklenmediyse - Discover'daki (RoomCard/Avatar.tsx)
              // isimden sabit renk + beyaz bas harf yedegiyle AYNI gorunum.
              <View style={[styles.avatarFallback, { backgroundColor: colorForName(name) }]}>
                <Text style={styles.avatarInitial}>{initial}</Text>
              </View>
            )}
          </View>
        </TouchableOpacity>

        <View style={[styles.nameBlockLeft, moreMenuOpen && { zIndex: 20 }]}>
          {editingField === "name" ? (
            <TextInput
              style={styles.nameInputLeft}
              value={name}
              onChangeText={setName}
              maxLength={NAME_MAX}
              autoFocus
              onSubmitEditing={() => closeFieldEdit("name", name)}
              onBlur={() => closeFieldEdit("name", name)}
            />
          ) : (
            <View style={[styles.nameRow, moreMenuOpen && { zIndex: 20 }]}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("editName")} disabled onPress={() => toggleFieldEdit("name")} style={styles.nameRowLeft}>
                <FitText style={styles.name} containerStyle={{ flex: 1 }} trailing={isPremium ? <PremiumBadge size={19} /> : null}>
                  {upper(name)}
                </FitText>
              </TouchableOpacity>
              {!own && (
                <View style={styles.moreMenuAnchor}>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("more")}
                    onPress={(e) => {
                      e.stopPropagation();
                      setMoreMenuOpen((v) => !v);
                    }}
                    hitSlop={10}
                  >
                    <LinearGradient colors={[ACCENT, "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.moreCircleGradientBorder}>
                      <View style={styles.moreCircleInner}>
                        <EllipsisVertical size={16} color={TEXT} strokeWidth={2} />
                      </View>
                    </LinearGradient>
                  </TouchableOpacity>
                  {moreMenuOpen && (
                    <View style={[styles.visibilityMenu, styles.moreMenuPos]}>
                      <TouchableOpacity
                        style={styles.visibilityMenuRow}
                        onPress={(e) => {
                          e.stopPropagation();
                          setMoreMenuOpen(false);
                          friendStatus === "blocked" ? unblockPeer() : blockPeer();
                        }}
                      >
                        <Icon name="block" size={16} color="#FFFFFF" />
                        <Text style={styles.videoMenuRowText}>
                          {t(friendStatus === "blocked" ? "profileOptions.unblock" : "profileOptions.block")}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.visibilityMenuRow}
                        onPress={(e) => {
                          e.stopPropagation();
                          setMoreMenuOpen(false);
                          reportPeer();
                        }}
                      >
                        <Icon name="warning" size={16} color="#FF6B6B" />
                        <Text style={[styles.videoMenuRowText, { color: "#FF6B6B" }]}>{t("profileOptions.report")}</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )}
            </View>
          )}
          {editingField === "handle" ? (
            <View style={styles.handleEditRow}>
              <Text style={styles.handleAt}>@</Text>
              <TextInput
                style={styles.handleInput}
                value={handle}
                onChangeText={(v) => setHandle(cleanHandle(v))}
                maxLength={HANDLE_MAX}
                autoFocus
                onSubmitEditing={() => closeFieldEdit("handle", handle)}
                onBlur={() => closeFieldEdit("handle", handle)}
                autoCapitalize="none"
              />
            </View>
          ) : (
            <TouchableOpacity disabled onPress={() => toggleFieldEdit("handle")}>
              <View style={[styles.handleRow, { alignItems: "flex-start", gap: 0 }]}>
                <Text style={[styles.handle, styles.handleAtNudge]}>@</Text>
                <Text style={[styles.handle, styles.handleText]} numberOfLines={1}>{handle.toUpperCase()}</Text>
              </View>
            </TouchableOpacity>
          )}

          {editingField === "bio" ? (
            <View>
              <TextInput
                style={styles.bioInputLeft}
                value={bio}
                onChangeText={(v) => setBio(bioWhileTyping(v))}
                maxLength={BIO_MAX}
                multiline
                autoFocus
                placeholder={t("userProfile.bioPlaceholder")}
                placeholderTextColor={MUTED}
              />
              <TouchableOpacity style={styles.bioSaveButton} onPress={() => {
                const cleaned = cleanBio(bio);
                if (cleaned !== bio) setBio(cleaned);
                closeFieldEdit("bio", cleaned);
              }}>
                <Text style={styles.bioSaveButtonText}>{t("userProfile.save")}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            bio.trim().length > 0 &&
            (own || bioVisible) && (
              <TouchableOpacity disabled onPress={() => toggleFieldEdit("bio")}>
                <Text style={styles.bioLeft}>{cleanBio(bio)}</Text>
              </TouchableOpacity>
            )
          )}

          {editingField === "profile_location" ? (
            <View style={styles.metaRow}>
              <View style={styles.metaIconNudge}>
                <Icon name="pin" size={12} color={MUTED} />
              </View>
              <TextInput
                style={styles.metaInput}
                value={profileLocation}
                onChangeText={setProfileLocation}
                autoFocus
                autoCapitalize="characters"
                onSubmitEditing={() => closeFieldEdit("profile_location", profileLocation)}
                onBlur={() => closeFieldEdit("profile_location", profileLocation)}
                placeholder={t("userProfile.locationFieldPlaceholder")}
                placeholderTextColor={MUTED}
              />
            </View>
          ) : (
            !!profileLocation && (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("editLocation")} disabled onPress={() => toggleFieldEdit("profile_location")} style={styles.metaRow}>
                <View style={styles.metaIconNudge}>
                  <Icon name="pin" size={14} color={MUTED} />
                </View>
                {/* Kullanici: "konumu da kaydirmali olsa hepsi gozuksun" -
                    sigmazsa oda onizlemesindeki gibi kayan yazi. */}
                <MarqueeText style={styles.metaText} containerStyle={{ flex: 1 }}>
                  {upper(profileLocation)}
                </MarqueeText>
              </TouchableOpacity>
            )
          )}

          {joinDateMs != null && (own || statVisibility.joinDate !== false) && (
            <View style={styles.metaRow}>
              <View style={styles.metaIconNudge}>
                <Icon name="calendar" size={14} color={MUTED} />
              </View>
              <Text style={styles.metaText}>{t("userProfile.joinedOn", { date: formatDate(joinDateMs, i18n.language) })}</Text>
            </View>
          )}

          {/* Dogum tarihi "GG.AA.YYYY" maskesi ve yas kontrolu istedigi icin
              satir icinde degil, Profili Duzenle sayfasinda duzenleniyor. */}
          {!!birthday && (
            <TouchableOpacity disabled onPress={() => setEditProfileVisible(true)} style={styles.metaRow}>
              <Gift size={14} color={MUTED} />
              <Text style={[styles.metaText, { marginTop: scalePx(3) }]}>
                {t("userProfile.birthdayOn", { date: formatBirthday(birthday, i18n.language) })}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {own ? (
          <View style={styles.ownActionRow}>
            <TouchableOpacity style={styles.pillOutlineButton} onPress={() => setShareSheetVisible(true)}>
              <LinearGradient colors={[ACCENT, "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.pillGradientBorder}>
                <View style={styles.pillInner}>
                  <Text style={styles.pillOutlineButtonText}>{upper(t("userProfile.share"))}</Text>
                </View>
              </LinearGradient>
            </TouchableOpacity>
            <TouchableOpacity style={styles.pillOutlineButton} onPress={() => setEditProfileVisible(true)}>
              <LinearGradient colors={[ACCENT, "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.pillGradientBorder}>
                <View style={styles.pillInner}>
                  <Text style={styles.pillOutlineButtonText}>{upper(t("userProfile.editProfile"))}</Text>
                </View>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.ownActionRow}>
            <TouchableOpacity
              style={styles.pillOutlineButton}
              onPress={() =>
                // Arkadas olmasak da sohbet acilir: mesaj atilip atilamayacagina
                // karsi tarafin "Kimler Mesaj Atabilir" ayari karar verir
                // (veritabani kurali) - izin yoksa DMScreen uyarir.
                onOpenDM
                  ? onOpenDM({ userId: peerUserId, name, handle })
                  : placeholder(t("userProfile.message"))
              }
            >
              <LinearGradient colors={[ACCENT, "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.pillGradientBorder}>
                <View style={styles.pillInner}>
                  <Text style={styles.pillOutlineButtonText}>{upper(t("userProfile.message"))}</Text>
                </View>
              </LinearGradient>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.pillOutlineButton}
              onPress={friendStatus === "pending" ? cancelFriendRequest : friendStatus === "friends" ? confirmUnfollow : friendStatus === "incoming" ? () => respondToFriendRequest(true) : sendFriendRequest}
            >
              <LinearGradient colors={[ACCENT, "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.pillGradientBorder}>
                <View style={styles.pillInner}>
                  <Text style={styles.pillOutlineButtonText}>
                    {upper(friendStatus === "friends"
                      ? t("userProfile.unfollowUser")
                      : friendStatus === "pending"
                      ? t("userProfile.cancelRequest")
                      : t("userProfile.followUser")
                    )}
                  </Text>
                </View>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        )}

        <View
          style={[styles.topTabsRow, sectionVisibilityMenuOpen && { zIndex: 20 }]}
          onLayout={(e) => {
            const h = e.nativeEvent.layout.height;
            if (h > 0 && Math.abs(h - tabsRowH) > 0.5) setTabsRowH(h);
          }}
        >
          {(
            [
              { key: "posts", icon: PostFrameIcon, size: 20, visibility: postsVisibility, menuAlign: "start" },
              { key: "tagged", icon: Tag, size: 18, visibility: taggedVisibility, menuAlign: "center" },
              { key: "history", icon: HistoryIcon, size: 20, visibility: historyVisibility, menuAlign: "center" },
              { key: "liked", icon: Heart, size: 21, visibility: likedVisibility, menuAlign: "end" },
            ] as const
          ).map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={styles.topTabTouch}
              onPress={() => {
                if (own && topTab === tab.key) {
                  setSectionVisibilityMenuOpen((v) => (v === tab.key ? null : tab.key));
                } else {
                  setTopTab(tab.key);
                  setSectionVisibilityMenuOpen(null);
                }
              }}
            >
              <tab.icon size={tab.size} color={topTab === tab.key ? TEXT : MUTED} />
              {sectionVisibilityMenuOpen === tab.key && (
                <View
                  style={[
                    styles.visibilityMenu,
                    styles.sectionVisibilityMenuAppearance,
                    tab.menuAlign === "start"
                      ? styles.sectionVisibilityMenuPosStart
                      : tab.menuAlign === "center"
                      ? styles.sectionVisibilityMenuPosCenter
                      : null,
                  ]}
                >
                  {(
                    [
                      { key: "public" as const, label: t("userProfile.visibilityPublic"), VisIcon: WorldIcon, iconOffset: -2 },
                      { key: "private" as const, label: t("userProfile.visibilityPrivate"), VisIcon: PrivacyLockIcon, iconOffset: -2 },
                      { key: "friends" as const, label: t("userProfile.visibilityFriends"), VisIcon: Users, iconOffset: -4 },
                    ]
                  ).map((opt) => (
                    <TouchableOpacity
                      key={opt.key}
                      style={[styles.visibilityMenuRow, tab.visibility === opt.key && styles.visibilityMenuRowActive]}
                      onPress={() => setSectionVisibility(tab.key, opt.key)}
                    >
                      <View style={{ marginTop: opt.iconOffset }}>
                        <opt.VisIcon size={16} color={tab.visibility === opt.key ? "#fff" : MUTED} />
                      </View>
                      <Text
                        style={[
                          styles.visibilityMenuRowText,
                          tab.visibility === opt.key && styles.visibilityMenuRowTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>
        <LinearGradient colors={[ACCENT, "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.topTabsBottomBar} />
        </View>
        {/* Icerigi az olan bir sekmeye (orn. bos Begeniler) bardan gecince
            sayfa kisalip bar kaybolmasin diye govde en az bir ekran boyu. */}
        <View style={[styles.bodyContent, { minHeight: windowHeight - stickyBarHeight }]}>
        {/* Arkadaslik istegi seridi: sekme cubugunun ALTINDA, ilk
            gonderiymis gibi (icerikle birlikte kayar); onaylanana ya da reddedilene kadar kalir. Kendi profilimde
            bekleyen ilk istek, baskasinin profilinde o kisinin istegi. */}
        {own && ownIncoming[0] && (
          <FriendRequestStrip
            style={styles.incomingStrip}
            name={ownIncoming[0].name}
            avatarUrl={ownIncoming[0].avatarUrl}
            onAccept={() => respondOwnIncoming(ownIncoming[0].userId, true)}
            onDecline={() => respondOwnIncoming(ownIncoming[0].userId, false)}
          />
        )}
        {!own && friendStatus === "incoming" && (
          <FriendRequestStrip
            style={styles.incomingStrip}
            name={name}
            avatarUrl={avatarUrl}
            onAccept={() => respondToFriendRequest(true)}
            onDecline={() => respondToFriendRequest(false)}
          />
        )}

        {topTab === "posts" && (
          <>
            {canViewSection(postsVisibility) ? (
              posts.length === 0 ? (
                <Text style={[styles.emptyHistoryText, { marginTop: scalePx(14), textAlign: "center" }]}>{t(own ? "userProfile.noPosts" : "userProfile.noPostsOther")}</Text>
              ) : (
                <View>
                  {postsSorted.map((post, i) => (
                    <React.Fragment key={post.id}>
                      {i > 0 && <View style={styles.postDivider} />}
                      <PostCard
                        postId={post.id}
                        avatarUrl={profileCache[post.userId]?.avatarUrl || avatarUrl}
                        initial={upper((profileCache[post.userId]?.name || name).charAt(0))}
                        name={profileCache[post.userId]?.name || name}
                        handle={profileCache[post.userId]?.handle || handle}
                        isPremium={profileCache[post.userId]?.isPremium ?? isPremium}
                        dateTimeLabel={formatDateTime(post.createdAt, i18n.language)}
                        text={post.text}
                        imageUrls={post.imageUrls}
                        locationName={post.locationName}
                        taggedPeople={post.taggedUserIds.map((id) => ({ id, name: profileCache[id]?.name, avatarUrl: profileCache[id]?.avatarUrl })).filter((p) => p.name) as { id: string; name: string; avatarUrl: string }[]}
                        pollQuestion={post.pollQuestion}
                        pollOptions={post.pollOptions}
                        pollOptionImages={post.pollOptionImages}
                        visibility={post.visibility}
                        currentUserId={myUserId}
                        isPinned={pinnedPostIds.has(post.id)}
                        onTogglePin={own ? () => togglePinPost(post.id) : undefined}
                        onChangeVisibility={own ? (value) => setPostVisibility(post.id, value) : undefined}
                        onEdit={own ? () => openEditPost(post) : undefined}
                        onRemove={own ? () => confirmDeletePost(post) : undefined}
                        isBlocked={friendStatus === "blocked"}
                        onToggleBlock={!own ? (friendStatus === "blocked" ? unblockPeer : blockPeer) : undefined}
                        onReport={post.userId !== myUserId ? () => reportPost(post) : undefined}
                        onPressImage={(url) => openPostPhotos(post, url, profileCache[post.userId]?.name || name)}
                        onLongPress={own ? () => confirmDeletePost(post) : undefined}
                      />
                    </React.Fragment>
                  ))}
                </View>
              )
            ) : (
              <Text style={[styles.emptyHistoryText, { marginTop: scalePx(14), textAlign: "center" }]}>{t(own ? "userProfile.noPosts" : "userProfile.noPostsOther")}</Text>
            )}
          </>
        )}

        {topTab === "tagged" && canViewSection(taggedVisibility) && (
          taggedPosts.length === 0 ? (
            <Text style={[styles.emptyHistoryText, { marginTop: scalePx(14), textAlign: "center" }]}>{t("userProfile.noTaggedPosts")}</Text>
          ) : (
            <View>
              {taggedPostsSorted.map((post, i) => (
                <React.Fragment key={post.id}>
                  {i > 0 && <View style={styles.postDivider} />}
                  <PostCard
                    postId={post.id}
                    avatarUrl={profileCache[post.userId]?.avatarUrl || ""}
                    initial={upper((profileCache[post.userId]?.name || "?").charAt(0))}
                    name={profileCache[post.userId]?.name || "—"}
                    handle={profileCache[post.userId]?.handle || ""}
                    isPremium={profileCache[post.userId]?.isPremium === true}
                    dateTimeLabel={formatDateTime(post.createdAt, i18n.language)}
                    text={post.text}
                    imageUrls={post.imageUrls}
                    locationName={post.locationName}
                    taggedPeople={post.taggedUserIds.map((id) => ({ id, name: profileCache[id]?.name, avatarUrl: profileCache[id]?.avatarUrl })).filter((p) => p.name) as { id: string; name: string; avatarUrl: string }[]}
                    pollQuestion={post.pollQuestion}
                    pollOptions={post.pollOptions}
                    pollOptionImages={post.pollOptionImages}
                    // Kendi profilinde ikon, "Gorunurluk" menusunun degistirdigi SENIN
                    // etiket gorunurlugunu gosterir (yazarin gonderi ayarini degil).
                    visibility={own ? post.tagVisibility || "public" : post.visibility}
                    currentUserId={myUserId}
                    isPinned={pinnedPostIds.has(post.id)}
                    onTogglePin={own ? () => togglePinPost(post.id) : undefined}
                    onChangeVisibility={own ? (value) => setTagVisibility(post.id, value) : undefined}
                    onRemove={own ? () => confirmRemoveTag(post) : undefined}
                    isBlocked={friendStatus === "blocked"}
                    onToggleBlock={!own ? (friendStatus === "blocked" ? unblockPeer : blockPeer) : undefined}
                    onReport={post.userId !== myUserId ? () => reportPost(post) : undefined}
                    onPressImage={(url) => openPostPhotos(post, url, profileCache[post.userId]?.name || "")}
                  />
                </React.Fragment>
              ))}
            </View>
          )
        )}

        {topTab === "history" && canViewSection(historyVisibility) && (
          <>
            {historyList.length === 0 ? (
              <Text style={[styles.emptyHistoryText, { marginTop: scalePx(14), textAlign: "center" }]}>{t(own ? "userProfile.noJoinedRooms" : "userProfile.noJoinedRoomsOther")}</Text>
            ) : (
              <View style={styles.videoGrid}>
                {historyList.map((item, i) => {
                  const badge =
                    item.mediaType && item.mediaUrl
                      ? badgeInfoForSource({ type: item.mediaType as SourceType, url: item.mediaUrl, coverUrl: item.mediaCoverUrl || undefined })
                      : null;
                  return (
                    <React.Fragment key={`v-${item.eventId}`}>
                      {i > 0 && <View style={styles.postDivider} />}
                      <TouchableOpacity
                        style={[styles.videoCard, videoMenuTarget?.item.eventId === item.eventId && { zIndex: 20 }]}
                        onPress={() => openHistoryVideo(item)}
                      >
                        <View style={styles.videoThumb}>
                          {/* Kesif'teki oda kartlariyla AYNI: kapak yoksa/yuklenemezse mavi
                              zemin + LUNA logosu (bkz. RoomCover). */}
                          <RoomCover coverUrl={coverUrlForMedia(item.mediaType, item.mediaUrl, item.mediaCoverUrl)} style={StyleSheet.absoluteFill} logoWidth={64} />
                        </View>
                        <View style={styles.videoInfo}>
                          <View style={styles.videoTitleRow}>
                            <Text style={styles.videoTitle}>
                              {item.mediaLabel}
                            </Text>
                          </View>
                          {!!badge && (
                            <View style={styles.videoPlatformRow}>
                              <PlatformBadge platform={badge.key} faviconUrl={badge.faviconUrl} size={14} />
                              <Text style={styles.videoPlatformText}>{badge.label}</Text>
                            </View>
                          )}
                          <View style={styles.videoMetaRow}>
                            <Text style={styles.videoMeta}>
                              {historyTab === "best" ? t("userProfile.peopleCount", { count: item.participantCount }) : timeAgo(item.createdAt, t, i18n.language)}
                            </Text>
                            {(item.visibility || "public") === "public" ? (
                              <WorldIcon size={12} color={MUTED} />
                            ) : item.visibility === "private" ? (
                              <PrivacyLockIcon size={12} color={MUTED} />
                            ) : (
                              <Users size={12} color={MUTED} />
                            )}
                            {/* Sabitlenmis kayit - gonderi kartlarindaki gibi zaman/gorunurlugun yaninda. */}
                            {pinnedEventIds.has(item.eventId) && <Pin size={12} color={MUTED} fill={MUTED} />}
                          </View>
                        </View>
                        {renderVideoMenu(item, "history")}
                      </TouchableOpacity>
                    </React.Fragment>
                  );
                })}
              </View>
            )}
          </>
        )}

        {topTab === "liked" && canViewSection(likedVisibility) && (
          likedHistory.length === 0 ? (
            <Text style={[styles.emptyHistoryText, { marginTop: scalePx(14), textAlign: "center" }]}>{t("userProfile.noLikedVideos")}</Text>
          ) : (
            <View style={styles.videoGrid}>
              {likedHistorySorted.map((item, i) => {
                const badge =
                  item.mediaType && item.mediaUrl
                    ? badgeInfoForSource({ type: item.mediaType as SourceType, url: item.mediaUrl, coverUrl: item.mediaCoverUrl || undefined })
                    : null;
                return (
                <React.Fragment key={`v-${item.eventId}`}>
                  {i > 0 && <View style={styles.postDivider} />}
                  <TouchableOpacity
                    style={[styles.videoCard, videoMenuTarget?.item.eventId === item.eventId && { zIndex: 20 }]}
                    onPress={() => openHistoryVideo(item)}
                  >
                    <View style={styles.videoThumb}>
                      {/* Kesif'teki oda kartlariyla AYNI: kapak yoksa/yuklenemezse mavi
                              zemin + LUNA logosu (bkz. RoomCover). */}
                          <RoomCover coverUrl={coverUrlForMedia(item.mediaType, item.mediaUrl, item.mediaCoverUrl)} style={StyleSheet.absoluteFill} logoWidth={64} />
                    </View>
                    <View style={styles.videoInfo}>
                      <View style={styles.videoTitleRow}>
                        <Text style={styles.videoTitle}>
                          {item.mediaLabel}
                        </Text>
                      </View>
                      {!!badge && (
                        <View style={styles.videoPlatformRow}>
                          <PlatformBadge platform={badge.key} faviconUrl={badge.faviconUrl} size={14} />
                          <Text style={styles.videoPlatformText}>{badge.label}</Text>
                        </View>
                      )}
                      <View style={styles.videoMetaRow}>
                        <Text style={styles.videoMeta}>{timeAgo(item.createdAt, t, i18n.language)}</Text>
                        {(item.visibility || "public") === "public" ? (
                          <WorldIcon size={12} color={MUTED} />
                        ) : item.visibility === "private" ? (
                          <PrivacyLockIcon size={12} color={MUTED} />
                        ) : (
                          <Users size={12} color={MUTED} />
                        )}
                        {/* Sabitlenmis kayit - gonderi kartlarindaki gibi zaman/gorunurlugun yaninda. */}
                        {pinnedEventIds.has(item.eventId) && <Pin size={12} color={MUTED} fill={MUTED} />}
                      </View>
                    </View>
                    {renderVideoMenu(item, "liked")}
                  </TouchableOpacity>
                </React.Fragment>
                );
              })}
            </View>
          )
        )}

        </View>
        </View>
      </Animated.ScrollView>

      {/* Kucuk profil bari (bkz. yukarida stickyAnims). */}
      {stickyAnims && (
        <>
          <Animated.View
            style={[styles.stickyBar, { height: stickyBarHeight, transform: [{ translateY: stickyAnims.sheet }] }]}
            pointerEvents={stickyHeadOn ? "box-none" : "none"}
          >
            {/* OPAK zemin: kapak varsa onun cok bulanik hali (yazilar okunsun
                diye hafif karartmayla), yoksa duz koyu renk. Arkadaki icerik
                hicbir durumda gorunmez. */}
            <View style={[StyleSheet.absoluteFill, styles.stickyBarBase]} pointerEvents="none" />
            {!!bannerUrl && (
              <>
                <Image source={{ uri: bannerUrl }} style={[StyleSheet.absoluteFill, styles.stickyBarBannerImage]} resizeMode="cover" blurRadius={28} />
                <View style={[StyleSheet.absoluteFill, styles.stickyBarBannerTint]} pointerEvents="none" />
              </>
            )}
            <Animated.View style={[styles.stickyHead, { top: stickyTopInset, transform: [{ translateY: stickyAnims.head }] }]} pointerEvents="box-none">
            <View style={styles.stickyHeaderRow}>
              <TouchableOpacity activeOpacity={0.8} style={styles.stickyIdentity} onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}>
                <View style={[styles.stickyAvatar, !avatarUrl && { backgroundColor: colorForName(name) }]}>
                  {avatarUrl ? <Image source={{ uri: avatarUrl }} style={styles.stickyAvatarImage} /> : <Text style={styles.stickyAvatarInitial}>{initial}</Text>}
                </View>
                <View style={styles.stickyNameCol}>
                  <FitText style={styles.stickyName} gap={4} trailing={isPremium ? <PremiumBadge size={13} /> : null}>
                    {upper(name)}
                  </FitText>
                  {!!handle && <FitText style={styles.stickyHandle}>{`@${handle.toUpperCase()}`}</FitText>}
                </View>
              </TouchableOpacity>
            </View>
            </Animated.View>
          </Animated.View>
          {/* Sekmelerin kopyasi: gercek satirin TAM ustunde onunla birlikte
              gelir, bara degdigi noktada sabitlenir. Sabitlenene kadar
              dokunuslar alttaki gercek satira gecer. */}
          <Animated.View
            style={[styles.stickyTabs, { top: stickyHeadHeight, opacity: stickyAnims.tabsOpacity, transform: [{ translateY: stickyAnims.tabs }] }]}
            pointerEvents={stickyPinned ? "auto" : "none"}
          >
            <View style={[styles.topTabsRow, styles.stickyTabsRow]}>
              {(
                [
                  { key: "posts", icon: PostFrameIcon, size: 20 },
                  { key: "tagged", icon: Tag, size: 18 },
                  { key: "history", icon: HistoryIcon, size: 20 },
                  { key: "liked", icon: Heart, size: 21 },
                ] as const
              ).map((tab) => (
                <TouchableOpacity key={tab.key} style={styles.topTabTouch} onPress={() => selectTabFromStickyBar(tab.key)}>
                  <tab.icon size={tab.size} color={topTab === tab.key ? TEXT : MUTED} />
                </TouchableOpacity>
              ))}
            </View>
            <LinearGradient colors={[ACCENT, "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 1 }} />
          </Animated.View>
        </>
      )}

      <Modal
        visible={composerVisible}
        animationType="slide"
        onRequestClose={() => setComposerVisible(false)}
        statusBarTranslucent
      >
        <View style={styles.composerScreen}>
          <AppBackground />
          <View style={styles.composerHeaderRow}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("back")} onPress={() => setComposerVisible(false)} hitSlop={10} style={styles.editHeaderSideButton}>
              <BackIcon color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={[styles.editHeaderTitle, editHeaderFontLoaded && styles.editHeaderTitleFontLoaded]}>
              {upper(t(editingPost ? "userProfile.editPostTitle" : "userProfile.newPost"))}
            </Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("share")}
              onPress={submitPost}
              disabled={postingBusy || !composerHasContent()}
              hitSlop={10}
              style={styles.editHeaderSideButton}
            >
              {postingBusy ? (
                <Spinner place="kaydetButonlari" size="small" />
              ) : (
                <View style={{ transform: [{ rotate: "180deg" }] }}>
                  <CircleArrowDown size={22} color={composerHasContent() ? "#FFFFFF" : MUTED} />
                </View>
              )}
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.composerVisibilityWrap,
              { position: "relative", zIndex: composerVisibilityMenuOpen ? 20 : 1 },
            ]}
          >
            <LinearGradient
              colors={[ACCENT, "#FFFFFF"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.composerVisibilityGradientBorder}
            >
              <TouchableOpacity
                style={styles.composerVisibilityPill}
                onPress={() => setComposerVisibilityMenuOpen((v) => !v)}
              >
                {composerVisibility === "public" ? (
                  <WorldIcon size={16} color="#FFFFFF" />
                ) : composerVisibility === "private" ? (
                  <PrivacyLockIcon size={16} color="#FFFFFF" />
                ) : (
                  <Users size={16} color="#FFFFFF" />
                )}
                <Text style={styles.composerVisibilityPillText}>
                  {upper(composerVisibility === "public"
                    ? t("userProfile.visibilityPublic")
                    : composerVisibility === "private"
                    ? t("userProfile.visibilityPrivate")
                    : t("userProfile.visibilityFriends")
                  )}
                </Text>
                <View style={{ marginTop: scalePx(1) }}>
                  <ChevronDown size={14} color="#FFFFFF" />
                </View>
              </TouchableOpacity>
            </LinearGradient>
            {composerVisibilityMenuOpen && (
              <View style={[styles.visibilityMenu, styles.composerVisibilityMenuPos]}>
                {(
                  [
                    { key: "public" as const, label: t("userProfile.visibilityPublic"), VisIcon: WorldIcon, iconOffset: -2 },
                    { key: "private" as const, label: t("userProfile.visibilityPrivate"), VisIcon: PrivacyLockIcon, iconOffset: -2, textOffset: 2 },
                    { key: "friends" as const, label: t("userProfile.visibilityFriends"), VisIcon: Users, iconOffset: -4 },
                  ]
                ).map((opt) => (
                  <TouchableOpacity
                    key={opt.key}
                    style={[styles.visibilityMenuRow, composerVisibility === opt.key && styles.visibilityMenuRowActive]}
                    onPress={() => {
                      setComposerVisibility(opt.key);
                      setComposerVisibilityMenuOpen(false);
                    }}
                  >
                    <View style={{ marginTop: opt.iconOffset }}>
                      <opt.VisIcon size={16} color={composerVisibility === opt.key ? "#fff" : MUTED} />
                    </View>
                    <Text
                      style={[
                        styles.visibilityMenuRowText,
                        { marginTop: opt.textOffset },
                        composerVisibility === opt.key && styles.visibilityMenuRowTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>

          <ScrollView style={styles.composerBody} keyboardShouldPersistTaps="handled">
            <TextInput
              style={styles.composerFullInput}
              value={composerText}
              onChangeText={setComposerText}
              multiline
              autoFocus
              placeholder={t("userProfile.postTextPlaceholder")}
              placeholderTextColor={MUTED}
            />

            {/* Kullanici: "fotograf anket konum etiket onizlemelerini bi
                elden gecirsek, etiketinki guzel ama" - hepsi etiket
                kapsulunun dilinde: siyah ic + mavi->beyaz gecisli kenar,
                ayni X dugmesi, ayni sol hiza ve esit aralik. Sira: fotograflar
                -> anket -> kapsuller (konum + etiketler). */}
            {composerImages.length > 0 && (
              <View style={styles.pvImageRow}>
                {composerImages.map(({ uri, type }) => (
                  <PreviewFrame key={uri} radius={14}>
                    <View style={styles.pvImageWrap}>
                      {/* Basinca gonderideki fotograflar gibi izleme ekraninda acilir. */}
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("openPhoto")} activeOpacity={0.9} style={styles.pvImage} onPress={() => openComposerMedia(uri, type)}>
                        {type === "video" ? (
                          <PostVideoThumb uri={uri} style={styles.pvImage} badgeSize={30} />
                        ) : (
                          <Image source={{ uri }} style={styles.pvImage} />
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("remove")} style={[styles.pvRemove, styles.pvRemoveOnImage]} onPress={() => removeComposerImage(uri)} hitSlop={8}>
                        <X size={12} color="#FFFFFF" strokeWidth={3} />
                      </TouchableOpacity>
                    </View>
                  </PreviewFrame>
                ))}
              </View>
            )}

            {composerHasValidPoll() && !composerPollBuilderVisible && (
              <PreviewFrame radius={16} style={[styles.pvSection, { alignSelf: "stretch" }]}>
                <TouchableOpacity activeOpacity={0.8} onPress={() => setComposerPollBuilderVisible(true)} style={styles.pvPollCard}>
                  <View style={styles.pvPollIcon}>
                    <BarChart2 size={18} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pvPollQuestion} numberOfLines={1}>
                      {composerPollQuestion}
                    </Text>
                    <Text style={styles.pvPollOptions} numberOfLines={1}>
                      {composerValidPollOptions().join("  ·  ")}
                    </Text>
                  </View>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("edit")} style={styles.pvRemove} onPress={() => setComposerPollBuilderVisible(true)} hitSlop={8}>
                    <Pencil size={12} color="#FFFFFF" strokeWidth={2.5} />
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("remove")} style={styles.pvRemove} onPress={removeComposerPoll} hitSlop={8}>
                    <X size={12} color="#FFFFFF" strokeWidth={3} />
                  </TouchableOpacity>
                </TouchableOpacity>
              </PreviewFrame>
            )}

            {(composerLocationFieldVisible || composerTaggedIds.length > 0) && (
              <View style={[styles.pvChipRow, styles.pvSection]}>
                {composerLocationFieldVisible && (
                  <PreviewFrame radius={20}>
                    <TouchableOpacity activeOpacity={0.8} onPress={openComposerLocationPicker} style={styles.pvChip}>
                      <View style={styles.pvChipIcon}>
                        <MapPin size={13} color="#FFFFFF" strokeWidth={2.5} />
                      </View>
                      {composerLocationLoading ? (
                        <Spinner place="konum" size="small" />
                      ) : (
                        <Text style={styles.pvChipText} numberOfLines={1}>
                          {composerLocation || t("userProfile.locationUnavailable")}
                        </Text>
                      )}
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("remove")} style={styles.pvRemove} onPress={removeComposerLocation} hitSlop={8}>
                        <X size={12} color="#FFFFFF" strokeWidth={3} />
                      </TouchableOpacity>
                    </TouchableOpacity>
                  </PreviewFrame>
                )}
                {composerTaggedIds.map((id) => {
                  // Duzenlemede etiketli kisi artik arkadas listesinde olmayabilir;
                  // o zaman gonderiden bilinen adi/fotografi kullanilir.
                  const cached = profileCache[id];
                  const friend = composerFriends.find((f) => f.userId === id) ?? (cached?.name ? { name: cached.name, avatarUrl: cached.avatarUrl || "" } : null);
                  if (!friend) return null;
                  return (
                    <PreviewFrame key={id} radius={20}>
                      <View style={styles.pvChip}>
                        <Avatar name={friend.name} avatarUrl={friend.avatarUrl} size={22} />
                        <Text style={styles.pvChipText} numberOfLines={1}>
                          {friend.name}
                        </Text>
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("remove")} style={styles.pvRemove} onPress={() => toggleComposerTag(id)} hitSlop={8}>
                          <X size={12} color="#FFFFFF" strokeWidth={3} />
                        </TouchableOpacity>
                      </View>
                    </PreviewFrame>
                  );
                })}
              </View>
            )}
          </ScrollView>

          <LinearGradient colors={[ACCENT, "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.composerBottomBarDivider} />
          <View style={styles.composerBottomBar}>
            {/* Kullanici: soldan 1. mesajlardaki gonder butonunun yanindaki
                kamera ikonu, sagindaki galeri ikonu olsun (eski video
                kamera gorunumlu ikonun yerine). */}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("camera")} onPress={openComposerCamera} disabled={composerImages.length >= 2} hitSlop={8}>
              <Camera size={26} color="#FFFFFF" strokeWidth={2} />
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("gallery")} onPress={openComposerGallery} disabled={composerImages.length >= 2} hitSlop={8}>
              <ImageIcon size={26} color="#FFFFFF" />
            </TouchableOpacity>
            {!editingPost && (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("addPoll")} onPress={() => setComposerPollBuilderVisible(true)} hitSlop={8}>
                <BarChart2 size={26} color="#FFFFFF" />
              </TouchableOpacity>
            )}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("addLocation")} onPress={openComposerLocationPicker} hitSlop={8}>
              <MapPin size={24} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("tagPeople")} onPress={() => setComposerTagPickerVisible(true)} hitSlop={8}>
              <Tag size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <LocationPickerModal
        visible={composerLocationPickerVisible}
        title={t("userProfile.locationPickerTitle")}
        onClose={() => setComposerLocationPickerVisible(false)}
        onConfirm={handleComposerLocationPicked}
      />

      <Modal
        visible={composerTagPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setComposerTagPickerVisible(false)}
      >
        <TouchableOpacity
          style={styles.sheetOverlay}
          activeOpacity={1}
          onPress={() => setComposerTagPickerVisible(false)}
        >
          <DragToCloseSheet onClose={() => setComposerTagPickerVisible(false)}>
          <TouchableOpacity activeOpacity={1} style={[styles.sheetCard, styles.tagPickerSheetCard]}>
            <View style={styles.sheetHandle} />
            {composerFriends.length === 0 ? (
              <Text style={[styles.emptyHistoryText, { padding: scalePx(16) }]}>{t("userProfile.noFriendsToTag")}</Text>
            ) : (
              composerFriends.map((friend) => {
                const checked = composerTaggedIds.includes(friend.userId);
                return (
                  <TouchableOpacity
                    key={friend.userId}
                    style={[styles.sheetRow, styles.tagPickerRow, checked && styles.tagPickerRowChecked]}
                    onPress={() => toggleComposerTag(friend.userId)}
                  >
                    <View style={styles.tagPickerNameWrap}>
                      <Avatar name={friend.name} avatarUrl={friend.avatarUrl} size={46} />
                      <View>
                        <Text style={styles.sheetRowText}>{friend.name}</Text>
                        {!!friend.handle && (
                          <View style={styles.tagPickerHandleRow}>
                            <Text style={styles.tagPickerHandle}>@</Text>
                            <Text style={[styles.tagPickerHandle, styles.tagPickerHandleLetters]}>{friend.handle}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
            <TouchableOpacity style={styles.sheetRow} onPress={() => setComposerTagPickerVisible(false)}>
              <Text style={[styles.sheetRowText, styles.tagPickerDoneText]}>{upper(t("userProfile.tagPeopleDone"))}</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </DragToCloseSheet>
        </TouchableOpacity>
      </Modal>

      {/* Kullanici: "anket ve galeri ikonlarina basildiginda da mesaj
          kismindaki acilan sayfa acilsin" - DMScreen'deki AYNI tam ekran
          PollComposerModal, gonderi sinirlariyla (4 secenek, soru 140 /
          secenek 60 karakter). Yeniden acilinca yazilan anket yerinde durur. */}
      <PollComposerModal
        visible={composerPollBuilderVisible}
        onCancel={() => setComposerPollBuilderVisible(false)}
        onSend={handleComposerPollDone}
        maxOptions={4}
        questionMaxLength={140}
        optionMaxLength={60}
        initial={
          composerHasValidPoll()
            ? { question: composerPollQuestion, options: composerPollOptions, images: composerPollOptionImages }
            : undefined
        }
      />

      {/* DMScreen'deki AYNI uygulama-ici galeri - gonderiye fotograf VE
          video eklenebilir, en fazla 2 tane oldugu icin kalan hak kadar secim. */}
      <PhotoCameraModal
        visible={composerCameraVisible}
        onClose={() => setComposerCameraVisible(false)}
        onPhoto={handleComposerCameraPhoto}
        onVideo={handleComposerCameraVideo}
        onOpenGallery={handleComposerCameraOpenGallery}
      />

      <GalleryPickerModal
        visible={composerGalleryVisible}
        maxSelection={Math.max(1, 2 - composerImages.length)}
        onClose={() => setComposerGalleryVisible(false)}
        onConfirm={handleComposerGalleryPicked}
      />

      {/* Tam ekran "Profili Duzenle" sayfasi - banner/pp/alanlar hepsi TEK
          sayfada, PROFILI DUZENLE butonuyla acilir. Alan duzenleme AYNI
          editingField/persistField akisini kullanir - isim/kullanici adi/
          biyografi/konum/dogum tarihi burada HER ZAMAN dogrudan yazilabilir
          input olarak gosterilir (ayrica tiklama gerekmez), onBlur'da
          kaydedilir. */}
      <Modal
        visible={editProfileVisible}
        animationType="slide"
        onRequestClose={() => {
          if (!mustComplete) setEditProfileVisible(false);
        }}
        statusBarTranslucent
      >
        <View style={styles.editScreen}>
          <AppBackground />
          {/* Baslik satiri kaydirilan alanin DISINDA: klavye acilip sayfa
              yukari kayinca baslik bildirim cubugunun altina giriyordu. */}
          <View style={styles.editHeader}>
            {mustComplete ? (
              <View style={styles.editHeaderSideButton} />
            ) : (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("back")} onPress={() => setEditProfileVisible(false)} hitSlop={10} style={styles.editHeaderSideButton}>
                <BackIcon color="#FFFFFF" />
              </TouchableOpacity>
            )}
            <Text style={[styles.editHeaderTitle, editHeaderFontLoaded && styles.editHeaderTitleFontLoaded]}>
              {upper(t("userProfile.editProfile"))}
            </Text>
            {/* Zorunlu doldurmada (ilk giris) bu buton "Kaydet ve devam et":
                alanlar gecerli degilse soluk, basilinca hatalar gosterilir. */}
            <TouchableOpacity
              onPress={
                mustComplete
                  ? saveRequiredProfile
                  : () => {
                      // "Tamam": alanlar kutudan cikinca zaten kaydediliyor -
                      // klavyeyi kapat (son alan da kaydolsun) ve sayfayi kapat.
                      Keyboard.dismiss();
                      setEditProfileVisible(false);
                    }
              }
              hitSlop={10}
              style={[styles.editHeaderSideButton, mustComplete && !requiredValid && styles.completeSaveButtonDisabled]}
              accessibilityLabel={mustComplete ? t("userProfile.completeProfileSave") : t("common.ok")}
            >
              {completeSaving ? <Spinner place="kaydetButonlari" /> : <CircleArrowDown size={22} color="#FFFFFF" />}
            </TouchableOpacity>
          </View>
          <ScrollView
            ref={editScrollRef}
            onScroll={(e) => {
              editScrollYRef.current = e.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={32}
            contentContainerStyle={[styles.editScrollContent, editKeyboardHeight > 0 && { paddingBottom: editKeyboardHeight + 24 }]}
            keyboardShouldPersistTaps="handled"
          >
            <View style={[styles.editBannerWrap, !bannerUrl && styles.bannerWrapEmpty]}>
              {!!bannerUrl && <Image source={{ uri: bannerUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
              {uploadingBanner && (
                <View style={[StyleSheet.absoluteFill, styles.bannerUploadingOverlay]}>
                  <Spinner place="fotoYukleme" />
                </View>
              )}
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("changeCover")} style={styles.editBannerCameraButton} onPress={() => setBannerSheetVisible(true)}>
                <Camera size={18} color="#fff" />
              </TouchableOpacity>
            </View>

            <View style={styles.editAvatarWrap}>
              <View style={styles.editAvatarCore}>
                {avatarUrl ? (
                  <Image source={{ uri: avatarUrl }} style={styles.editAvatarImage} />
                ) : (
                  <View style={[styles.avatarFallback, { backgroundColor: colorForName(name) }]}>
                    <Text style={styles.avatarInitial}>{initial}</Text>
                  </View>
                )}
              </View>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("changePhoto")} style={styles.editAvatarCameraButton} onPress={() => setAvatarSheetVisible(true)}>
                <Camera size={20} color="#fff" />
              </TouchableOpacity>
            </View>

            {mustComplete && (
              <Text style={styles.completeProfileInfo}>{t("userProfile.completeProfileInfo")}</Text>
            )}

            <View style={styles.editFieldsWrap}>
              <View style={styles.editField}>
                <Text style={styles.editFieldLabel}>
                  {upper(t("userProfile.editProfileDisplayName"))}
                  <Text style={styles.requiredStar}> *</Text>
                </Text>
                <TextInput
                  onFocus={revealEditInput}
                  style={styles.editFieldInput}
                  value={name}
                  onChangeText={setName}
                  maxLength={NAME_MAX}
                  onBlur={() => persistField("name", name)}
                />
                <LinearGradient colors={[ACCENT, "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.editFieldDivider} />
                <View style={styles.editFieldFooter}>
                  <Text style={styles.editFieldError}>
                    {showRequiredErrors && nameErr ? t("userProfile.requiredField") : ""}
                  </Text>
                  <Text style={styles.editFieldCounter}>{`${name.length}/${NAME_MAX}`}</Text>
                </View>
              </View>

              <View style={styles.editField}>
                <Text style={styles.editFieldLabel}>
                  {upper(t("userProfile.editProfileUsername"))}
                  <Text style={styles.requiredStar}> *</Text>
                </Text>
                <View style={styles.editHandleRow}>
                  <Text style={styles.editHandleAt}>@</Text>
                  <TextInput
                    onFocus={revealEditInput}
                    style={[styles.editFieldInput, { flex: 1 }]}
                    value={handle}
                    onChangeText={(v) => {
                      setHandle(cleanHandle(v));
                      setHandleTaken(false);
                    }}
                    maxLength={HANDLE_MAX}
                    autoCapitalize="none"
                    autoCorrect={false}
                    onBlur={() => persistField("handle", handle)}
                  />
                </View>
                <LinearGradient colors={[ACCENT, "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.editFieldDivider} />
                <View style={styles.editFieldFooter}>
                  <Text style={styles.editFieldError}>
                    {handleTaken
                      ? t("userProfile.handleTaken")
                      : handleErr === "tooShort" && (showRequiredErrors || handle.length > 0)
                        ? t("userProfile.handleTooShort")
                        : showRequiredErrors && handleErr
                          ? t("userProfile.requiredField")
                          : ""}
                  </Text>
                  <Text style={styles.editFieldCounter}>{`${handle.length}/${HANDLE_MAX}`}</Text>
                </View>
              </View>

              <View style={styles.editField}>
                <Text style={styles.editFieldLabel}>{upper(t("userProfile.editProfileBio"))}</Text>
                <TextInput
                  onFocus={revealEditInput}
                  style={[styles.editFieldInput, styles.editFieldInputBio]}
                  value={bio}
                  onChangeText={(v) => setBio(bioWhileTyping(v))}
                  maxLength={BIO_MAX}
                  multiline
                  numberOfLines={1}
                  onBlur={() => {
                    const cleaned = cleanBio(bio);
                    if (cleaned !== bio) setBio(cleaned);
                    persistField("bio", cleaned);
                  }}
                  placeholder={t("userProfile.bioPlaceholder")}
                  placeholderTextColor={MUTED}
                />
                <LinearGradient colors={[ACCENT, "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.editFieldDivider} />
                <View style={styles.editFieldFooter}>
                  <Text style={styles.editFieldError} />
                  <Text style={styles.editFieldCounter}>{`${bio.length}/${BIO_MAX}`}</Text>
                </View>
              </View>

              <View style={[styles.editField, { position: "relative", zIndex: locationVisibilityMenuOpen ? 20 : 1 }]}>
                <Text style={styles.editFieldLabel}>{upper(t("userProfile.editProfileLocation"))}</Text>
                <View style={styles.editHandleRow}>
                  <TextInput
                    onFocus={revealEditInput}
                    style={[styles.editFieldInput, { flex: 1 }]}
                    value={profileLocation}
                    onChangeText={setProfileLocation}
                    onBlur={() => persistField("profile_location", profileLocation)}
                    placeholder={t("userProfile.locationFieldPlaceholder")}
                    placeholderTextColor={MUTED}
                  />
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("visibility")} onPress={() => setLocationVisibilityMenuOpen((v) => !v)} hitSlop={8}>
                    {locationVisibility === "public" ? (
                      <WorldIcon size={22} color="#fff" />
                    ) : locationVisibility === "private" ? (
                      <PrivacyLockIcon size={22} color="#fff" />
                    ) : (
                      <Users size={22} color="#fff" />
                    )}
                  </TouchableOpacity>
                </View>
                {locationVisibilityMenuOpen && (
                  <View style={styles.visibilityMenu}>
                    {(
                      [
                        { key: "public" as const, label: t("userProfile.visibilityPublic"), VisIcon: WorldIcon, iconOffset: -2 },
                        { key: "private" as const, label: t("userProfile.visibilityPrivate"), VisIcon: PrivacyLockIcon, iconOffset: -2 },
                        { key: "friends" as const, label: t("userProfile.visibilityFriends"), VisIcon: Users, iconOffset: -4 },
                      ]
                    ).map((opt) => (
                      <TouchableOpacity
                        key={opt.key}
                        style={[styles.visibilityMenuRow, locationVisibility === opt.key && styles.visibilityMenuRowActive]}
                        onPress={() => {
                          setLocationVisibility(opt.key);
                          setLocationVisibilityMenuOpen(false);
                        }}
                      >
                        <View style={{ marginTop: opt.iconOffset }}>
                          <opt.VisIcon size={16} color={locationVisibility === opt.key ? "#fff" : MUTED} />
                        </View>
                        <Text
                          style={[
                            styles.visibilityMenuRowText,
                            locationVisibility === opt.key && styles.visibilityMenuRowTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                <LinearGradient colors={[ACCENT, "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.editFieldDivider} />
              </View>

              <View style={[styles.editField, styles.editFieldLast, { position: "relative", zIndex: birthdayVisibilityMenuOpen ? 20 : 1 }]}>
                <Text style={styles.editFieldLabel}>
                  {upper(t("userProfile.editProfileBirthday"))}
                  <Text style={styles.requiredStar}> *</Text>
                </Text>
                <View style={styles.editHandleRow}>
                  <TextInput
                    onFocus={revealEditInput}
                    style={[styles.editFieldInput, { flex: 1 }]}
                    value={birthdayInput}
                    onChangeText={(v) => setBirthdayInput(maskBirthdayInput(v))}
                    onBlur={() => persistField("birthday", birthdayInput)}
                    placeholder={t("userProfile.birthdayFormat")}
                    placeholderTextColor={MUTED}
                    keyboardType="number-pad"
                    maxLength={10}
                  />
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("visibility")} onPress={() => setBirthdayVisibilityMenuOpen((v) => !v)} hitSlop={8}>
                    {birthdayVisibility === "public" ? (
                      <WorldIcon size={22} color="#fff" />
                    ) : birthdayVisibility === "private" ? (
                      <PrivacyLockIcon size={22} color="#fff" />
                    ) : (
                      <Users size={22} color="#fff" />
                    )}
                  </TouchableOpacity>
                </View>
                {birthdayVisibilityMenuOpen && (
                  <View style={styles.visibilityMenu}>
                    {(
                      [
                        { key: "public" as const, label: t("userProfile.visibilityPublic"), VisIcon: WorldIcon, iconOffset: -2 },
                        { key: "private" as const, label: t("userProfile.visibilityPrivate"), VisIcon: PrivacyLockIcon, iconOffset: -2 },
                        { key: "friends" as const, label: t("userProfile.visibilityFriends"), VisIcon: Users, iconOffset: -4 },
                      ]
                    ).map((opt) => (
                      <TouchableOpacity
                        key={opt.key}
                        style={[styles.visibilityMenuRow, birthdayVisibility === opt.key && styles.visibilityMenuRowActive]}
                        onPress={async () => {
                          const previous = birthdayVisibility;
                          setBirthdayVisibility(opt.key);
                          setBirthdayVisibilityMenuOpen(false);
                          if (!myUserId || opt.key === previous) return;
                          // Secim artik KAYDEDILIYOR - eskiden sadece ekranda
                          // degisiyor, dogum gunu herkese gorunmeye devam ediyordu.
                          const { error } = await supabase
                            .from("profiles")
                            .update({ birthday_visibility: opt.key })
                            .eq("id", myUserId);
                          if (error) setBirthdayVisibility(previous);
                        }}
                      >
                        <View style={{ marginTop: opt.iconOffset }}>
                          <opt.VisIcon size={16} color={birthdayVisibility === opt.key ? "#fff" : MUTED} />
                        </View>
                        <Text
                          style={[
                            styles.visibilityMenuRowText,
                            birthdayVisibility === opt.key && styles.visibilityMenuRowTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                <LinearGradient colors={[ACCENT, "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.editFieldDivider} />
                <View style={styles.editFieldFooter}>
                  <Text style={styles.editFieldError}>
                    {birthdayErr && (showRequiredErrors || birthdayInput.length === 10)
                      ? t(birthdayErrorKey(birthdayErr))
                      : ""}
                  </Text>
                </View>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* avatarSheet/bannerSheet Modal'lari BILEREK burada, "Profili Duzenle"
          tam ekraninin Modal'indan SONRA - react-native-web'de her Modal
          document.body'ye kendi portal'ini ekliyor, ve body'de SONRAKI
          kardes her zaman ONCEKINI gorsel olarak ORTUYOR. Bu iki sheet
          "Profili Duzenle" ekraninin ICINDEN acildigi icin, ondan once
          tanimlanirlarsa (DOM'da ondan once mount olup) o tam ekranin
          ALTINDA kalip gorunmuyorlardi. */}
      <Modal
        visible={shareSheetVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setShareSheetVisible(false)}
        statusBarTranslucent
      >
        <TouchableOpacity style={[styles.sheetOverlay, { backgroundColor: "transparent" }]} activeOpacity={1} onPress={() => setShareSheetVisible(false)}>
          <DragToCloseSheet capture onClose={() => setShareSheetVisible(false)}>
            <TouchableOpacity activeOpacity={1} style={[styles.sheetCard, { paddingBottom: scalePx(28) + insets.bottom }]}>
              <View style={styles.sheetHandle} />
              <ShareProfileContent
                name={name}
                handle={handle}
                friends={composerFriends}
              />
            </TouchableOpacity>
          </DragToCloseSheet>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={avatarSheetVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAvatarSheetVisible(false)}
        statusBarTranslucent
      >
        <TouchableOpacity
          style={styles.sheetOverlay}
          activeOpacity={1}
          onPress={() => setAvatarSheetVisible(false)}
        >
          <DragToCloseSheet onClose={() => setAvatarSheetVisible(false)}>
            <TouchableOpacity activeOpacity={1} style={styles.sheetCard}>
              <View style={styles.sheetHandle} />
              <TouchableOpacity style={styles.sheetRow} onPress={takeAvatarPhoto}>
                <Text style={styles.sheetRowText}>{t("userProfile.takePhoto")}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.sheetRow} onPress={pickFromGallery}>
                <Text style={styles.sheetRowText}>{t("userProfile.avatarPhotos")}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.sheetRow} onPress={removeAvatar}>
                <Text style={styles.sheetRowText}>{t("userProfile.avatarRemove")}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.sheetRow, styles.sheetRowLast]} onPress={() => setAvatarSheetVisible(false)}>
                <Text style={[styles.sheetRowText, styles.sheetCancelText]}>{t("common.close")}</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          </DragToCloseSheet>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={bannerSheetVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setBannerSheetVisible(false)}
        statusBarTranslucent
      >
        <TouchableOpacity
          style={styles.sheetOverlay}
          activeOpacity={1}
          onPress={() => setBannerSheetVisible(false)}
        >
          <DragToCloseSheet onClose={() => setBannerSheetVisible(false)}>
            <TouchableOpacity activeOpacity={1} style={styles.sheetCard}>
              <View style={styles.sheetHandle} />
              <TouchableOpacity
                style={styles.sheetRow}
                onPress={() => {
                  setBannerSheetVisible(false);
                  takeBannerPhoto();
                }}
              >
                <Text style={styles.sheetRowText}>{t("userProfile.takePhoto")}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.sheetRow}
                onPress={() => {
                  setBannerSheetVisible(false);
                  pickBannerPhoto();
                }}
              >
                <Text style={styles.sheetRowText}>{t("userProfile.bannerPhotoPick")}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.sheetRow}
                onPress={() => {
                  setBannerSheetVisible(false);
                  removeBannerPhoto();
                }}
              >
                <Text style={styles.sheetRowText}>{t("userProfile.bannerPhotoRemove")}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.sheetRow, styles.sheetRowLast]} onPress={() => setBannerSheetVisible(false)}>
                <Text style={[styles.sheetRowText, styles.sheetCancelText]}>{t("common.close")}</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          </DragToCloseSheet>
        </TouchableOpacity>
      </Modal>

      {/* Galeride bir fotografa ya da avatara basinca acilan ortak tam ekran
          gorunumu (bkz. components/PhotoViewerModal.tsx) - Oda/DM sohbetindeki
          ChatImageBubble ile AYNI bilesen. */}
      <PhotoViewerModal uri={viewingPhotoUrl} onClose={() => setViewingPhotoUrl(null)} />
      <PhotoViewerModal
        uri={postPhotoViewer ? postPhotoViewer.photos[postPhotoViewer.index] : null}
        photos={postPhotoViewer?.photos}
        initialIndex={postPhotoViewer?.index}
        senderName={postPhotoViewer?.senderName}
        sentAt={postPhotoViewer?.sentAt}
        caption={postPhotoViewer?.caption}
        onClose={() => setPostPhotoViewer(null)}
      />
      <VideoViewerModal
        uri={postVideoViewer?.uri ?? null}
        senderName={postVideoViewer?.senderName}
        sentAt={postVideoViewer?.sentAt}
        caption={postVideoViewer?.caption}
        onClose={() => setPostVideoViewer(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Discover/diger ekranlardaki GIBI - App.tsx'teki PAYLASILAN AppBackground
  // degradesi (koyu lacivertten siyaha) arkadan gorunsun diye opak siyah
  // DEGIL, seffaf (eskiden BG ile opak siyaha boyanip bu degradeyi tamamen
  // kapatiyordu).
  screen: { flex: 1, backgroundColor: "transparent" },
  scrollContent: { paddingBottom: 40 },
  topBlock: { paddingHorizontal: 24, position: "relative" },
  bodyContent: { paddingHorizontal: 16 },
  bannerWrap: {
    height: BANNER_HEIGHT,
    overflow: "hidden",
    marginHorizontal: -24,
    alignItems: "flex-start",
    justifyContent: "center",
    backgroundColor: "#ECECE8",
  },
  // Kapak fotografi HENUZ eklenmediyse - duz, mat gri bir yer tutucu.
  bannerWrapEmpty: { backgroundColor: "#55554F" },
  // top: 34 degil 44 - kucultulmus arama banner'i (bkz. CallEngineContext.tsx
  // marginTop: -36) acikken ekranin ilk 36px'i KASITLI olarak banner'in
  // altina biniyor; bu satir o bolgenin icinde kalirsa butonlar banner'a
  // "temas eder" gorunuyordu. 44, o bindirme bolgesinin tamamen disinda.
  bannerActionsRow: { position: "absolute", top: st(44), right: 14, flexDirection: "row", gap: 8 },
  bannerActionButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(20,20,20,0.75)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarSquareWrap: { width: 88, height: 88, marginTop: 18, marginBottom: 10, marginLeft: -LEFT_SHIFT },
  // SABIT bir deger (AVATAR_OVERLAP) - avatar boyutu degisse bile bu
  // taşma miktarı ORANLA degil, px olarak SABIT kalir.
  avatarSquareOverlap: { marginTop: -AVATAR_OVERLAP },
  avatarSquareCore: {
    width: 88,
    height: 88,
    borderRadius: 44,
    // SABIT bir renk (eskisi beyaz, sonra koyu) DEGIL - borderRadius
    // kirpmasinin kenarindaki (anti-aliasing) ince seritte bu renk GERCEK
    // arkaplan penceresiyle (asagidaki avatarBgWindow) tam ortusmuyordu,
    // bu da kenarda farkli tonda ince bir cizgi gibi goruluyordu. Seffaf
    // yapilinca o kenarda bile GERCEK arkaplanin kendisi (banner/govde)
    // gorunuyor - yani cizgi de "arkaplana tabi" oluyor.
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarBgWindow: {
    position: "absolute",
    width: raw(SCREEN_WIDTH),
    height: raw(SCREEN_HEIGHT),
  },
  bannerNotch: {
    position: "absolute",
    width: NOTCH_DIAMETER,
    height: NOTCH_DIAMETER,
    borderRadius: NOTCH_DIAMETER / 2,
    overflow: "hidden",
  },
  // Sadece bannerin icine tasan ust kisim kadar (avatarSquareOverlap'taki
  // 23px ile AYNI) yukseklikte bir pencere - halka sadece bu pencerenin
  // icinde gorunur, govde tarafinda (23px'ten sonrasi) kirpilip yok olur.
  presenceDot: {
    position: "absolute",
    bottom: 2,
    right: 2,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: BG,
  },
  avatarWrap: { width: 128, height: 128, alignSelf: "center", marginBottom: 18 },
  // Halka gizliyken (showPresenceRing=false) gosterecek bir sey olmadigi
  // icin halkanin ekstra 20px'lik yer kaplamasina gerek yok - kutuyu
  // kuculterek ismi fotografa biraz daha yaklastiriyoruz.
  avatarFallback: { width: "100%", height: "100%", alignItems: "center", justifyContent: "center" },
  avatarInitial: { color: "#fff", fontSize: 30, fontWeight: "700" },
  avatarImage: { width: "100%", height: "100%", borderRadius: 44 },
  nameBlockLeft: { marginBottom: 14, gap: 4, marginLeft: -LEFT_SHIFT },
  // supabase/migrations/0018_is_premium.sql - isim/parıltı rozetini yan
  // yana gostermek icin (bkz. isPremium).
  nameRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  // flexShrink + minWidth:0 - uzun isim ekranin disina tasmasin, HER ZAMAN
  // tek satirda kalip "..." ile kesilsin ("..." menusu sagda yerinde kalir).
  nameRowLeft: { flexDirection: "row", alignItems: "center", flex: 1, minWidth: 0 },
  // lineHeight: "İ" noktalarinin ustte yeri olsun - yoksa 2 satira kesilen
  // ismin gizli 3. satirindaki noktalar ismin altindan gorunuyordu.
  // Kullanici: "biraz daha kucuk olsa ve uc nokta kalmasa" - 30 karakterlik
  // en uzun isim de "..." olmadan gorunsun diye 22 -> 20; sigmazsa 2. satira
  // gecer (30 karakter en fazla 2 satir tutar).
  name: { color: TEXT, fontSize: 22, lineHeight: 30, fontWeight: "800", letterSpacing: 0.3 },
  nameInputLeft: {
    color: TEXT,
    fontSize: 24,
    fontWeight: "700",
    borderBottomWidth: 1,
    borderBottomColor: MUTED,
    minWidth: 140,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  handleRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  handle: { color: MUTED, fontSize: 14, fontWeight: "600", letterSpacing: 0.2 },
  // Uzun handle tek satirda "..." ile kesilsin.
  handleText: { flexShrink: 1 },
  // Profili Duzenle'de isim/kullanici adi kutusunun altindaki "12/30" sayaci.
  editFieldCounter: { color: MUTED, fontSize: 12, textAlign: "right", marginTop: 6 },
  editFieldFooter: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12, minHeight: 20 },
  editFieldError: { flex: 1, color: "#FF6B81", fontSize: 12, marginTop: 6 },
  requiredStar: { color: "#FF6B81" },
  completeProfileInfo: { color: "#FFFFFF", opacity: 0.85, fontSize: 14, lineHeight: 20, textAlign: "center", paddingHorizontal: 32, marginTop: 16 },
  completeSaveButtonDisabled: { opacity: 0.45 },
  // @ isareti bu fontta buyuk harflerin tepe yuksekligine gore kisa
  // ciziliyor (hemen hemen her fontta boyle) - harflerle tepeden
  // hizalansin diye yukari kaydiriliyor.
  handleAtNudge: { marginTop: -2 },
  handleEditRow: { flexDirection: "row", alignItems: "center", marginTop: 4 },
  handleAt: { color: MUTED, fontSize: 14, fontWeight: "600" },
  handleInput: {
    color: TEXT,
    fontSize: 14,
    fontWeight: "600",
    borderBottomWidth: 1,
    borderBottomColor: MUTED,
    minWidth: 100,
    paddingVertical: 2,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  bioLeft: { color: "#C9BFAE", fontSize: 14, lineHeight: 20, marginTop: 6 },
  bioInputLeft: {
    color: "#C9BFAE",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
    borderWidth: 1,
    borderColor: "#262626",
    borderRadius: 8,
    padding: 10,
    minHeight: 50,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  bioSaveButton: {
    flexDirection: "row",
    alignSelf: "flex-end",
    alignItems: "center",
    gap: 6,
    backgroundColor: ACCENT,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 6,
  },
  bioSaveButtonText: { color: "#04140D", fontSize: 13, fontWeight: "800" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  // Pin ve takvim ikonlari (govdeleri/kuyruklari nedeniyle) yaninndaki
  // yaziya gore hafifce asagida duruyordu - yukari nudge.
  metaIconNudge: { marginTop: -2 },
  metaText: {
    color: MUTED,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.3,
    // Ikon (14px) ile dikey hizayi tutturmak icin - yazi tipi/platform
    // varsayilan satir yuksekligindeki fazladan bosluk (Android'de
    // includeFontPadding) ikona gore ortalamayi kaydiriyordu.
    lineHeight: 15,
    includeFontPadding: false,
    marginTop: 2,
  } as any,
  metaInput: {
    color: TEXT,
    fontSize: 13,
    fontWeight: "700",
    borderBottomWidth: 1,
    borderBottomColor: MUTED,
    minWidth: 100,
    paddingVertical: 2,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  ownActionRow: { flexDirection: "row", gap: 10, marginBottom: 8, marginLeft: -LEFT_SHIFT },
  pillOutlineButton: { flex: 1 },
  incomingStrip: { marginTop: 12, marginBottom: 4 },
  // Mavi-beyaz gradyan "cerceve" - gercek bir borderColor degrade
  // olamadigi icin, disi gradyanla dolu bir kutu + icinde 1.5px (border
  // kalinligi) kucuk, govde rengine yakin dolgulu bir ic kutu ile
  // "sadece kenarlik gradyanli" gorunumu taklit ediliyor.
  pillGradientBorder: {
    borderRadius: 24,
    padding: 2,
  },
  pillInner: {
    borderRadius: 22,
    paddingVertical: 10,
    alignItems: "center",
    backgroundColor: BG,
  },
  pillOutlineButtonText: { color: TEXT, fontSize: 13, fontWeight: "800", letterSpacing: 0.4 },
  // "Takip Et" pill'iyle AYNI mavi-beyaz gradyan cerceve deseni
  // (pillGradientBorder/pillInner), sadece yuvarlak (dairesel) hali.
  moreCircleGradientBorder: { width: 32, height: 32, borderRadius: 16, padding: 2 },
  moreCircleInner: { flex: 1, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: BG },
  moreMenuAnchor: { position: "relative", zIndex: 20 },
  moreMenuPos: { minWidth: 170 },
  topTabsRow: { flexDirection: "row", justifyContent: "space-around", marginHorizontal: -24, paddingTop: 7 },
  topTabTouch: { flex: 1, alignItems: "center", paddingTop: 0, paddingBottom: 12, position: "relative" },
  // Bu menu diger visibilityMenu kullanimlarindan farkli olarak solid siyah
  // bir modalin degil, dogrudan profil sayfasinin koyu lacivert arka
  // planinin UZERINDE yuzuyor - renk AYNI (#15202B, visibilityMenu'den
  // geliyor) ama kenarlik + golge ekleyerek arka plandan ayrismasi
  // (opakligi belirginlesmesi) saglaniyor.
  sectionVisibilityMenuAppearance: {
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  sectionVisibilityMenuPosStart: { left: 0, right: "auto" },
  sectionVisibilityMenuPosCenter: { left: "50%", right: "auto", marginLeft: -80 },
  topTabsBottomBar: { height: 1, marginHorizontal: -24 },
  stickyBar: { position: "absolute", top: 0, left: 0, right: 0, overflow: "hidden", zIndex: 30 },
  stickyBarTint: { backgroundColor: "rgba(5,8,15,0.78)" },
  // Bulanik kenarlar seffaflasmasin diye resim bar'dan biraz tasar.
  stickyBarBannerImage: { top: -100, bottom: -100, left: -100, right: -100 },
  stickyBarBannerTint: { backgroundColor: "rgba(0,0,0,0.18)" },
  // Bulaniklik kenarda seffaflasirsa arkadaki icerik gorunmesin diye.
  stickyBarBase: { backgroundColor: "#0B1220" },
  stickyHeaderRow: { height: STICKY_HEADER_ROW, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 },
  stickyIdentity: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 },
  stickyNameCol: { flex: 1, minWidth: 0 },
  stickyAvatar: { width: 34, height: 34, borderRadius: 17, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  stickyAvatarImage: { width: 34, height: 34 },
  stickyHandle: { color: "rgba(255,255,255,0.72)", fontSize: 12, lineHeight: 16, fontWeight: "600" },
  stickyAvatarInitial: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  stickyName: { color: TEXT, fontSize: 14, lineHeight: 18, fontWeight: "800", letterSpacing: 0.3 },
  // Gercek sekme satiriyla AYNI stil (topTabsRow/topTabTouch); yalnizca
  // onun ust blok dolgusunu geri alan eksi kenar boslugu yok.
  stickyHead: { position: "absolute", left: 0, right: 0, height: STICKY_HEADER_ROW },
  stickyTabs: { position: "absolute", left: 0, right: 0, zIndex: 31 },
  stickyTabsRow: { marginHorizontal: 0 },
  sectionHeaderActions: { flexDirection: "row", alignItems: "center", gap: 14 },
  // "height" SABIT verilmezse bu yatay ScrollView, DIKEY ScrollView'in
  // (sayfanin kendisi) icine ic ice girince native'de SIFIRA YAKIN
  // yukseklige collapse olup fotograflari GORUNMEZ yapiyordu (bkz.
  // RoomScreen.tsx pendingImageBar'daki AYNI sinif hata).
  galleryScroll: { height: 84, flexGrow: 0, flexShrink: 0, marginTop: 14, marginBottom: 24 },
  galleryRow: { gap: 10 },
  galleryThumb: { width: 84, height: 84, borderRadius: 10, overflow: "hidden" },
  galleryThumbImage: { width: "100%", height: "100%" },
  emptyHistoryText: { color: MUTED, fontSize: 12, marginBottom: 24 },
  fullDivider: { height: 1, backgroundColor: "#1C1C1C", marginHorizontal: -16 },
  statsBlock: {
    paddingVertical: 4,
    marginTop: 4,
    marginBottom: 24,
  },
  statRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12 },
  statRowLabel: { flex: 1, color: MUTED, fontSize: 13.5, fontWeight: "500", letterSpacing: 0.1 },
  statRowValue: { color: TEXT, fontSize: 14, fontWeight: "700" },
  chartBlock: { paddingTop: 6, paddingBottom: 12 },
  chartBars: { flexDirection: "row", alignItems: "flex-end", gap: 6, height: 100, marginTop: 6, marginBottom: 10 },
  chartBarTouch: { flex: 1, alignItems: "center", justifyContent: "flex-end", height: "100%" },
  chartBar: { width: "100%", borderRadius: 2 },
  chartSelected: { color: MUTED, fontSize: 11, textAlign: "center" },
  sectionHeader: { color: MUTED, fontSize: 11, fontWeight: "700", letterSpacing: 1.2, paddingVertical: 12 },
  sectionHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 12 },
  videoGrid: { marginTop: 14 },
  videoCard: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 10 },
  videoThumb: {
    width: 150,
    aspectRatio: 16 / 9,
    borderRadius: 8,
    backgroundColor: "#0D0D0D",
    borderWidth: 1,
    borderColor: "#1C1C1C",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  videoThumbImage: { width: "100%", height: "100%" },
  videoInfo: { flex: 1, minWidth: 0, marginTop: 10 },
  videoTitleRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  videoTitle: { color: TEXT, fontSize: 13, fontWeight: "600", flexShrink: 1 },
  videoPlatformRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 },
  videoPlatformText: { color: MUTED, fontSize: 11, fontWeight: "700" },
  videoMetaRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  videoMeta: { color: MUTED, fontSize: 11, fontWeight: "700" },
  videoMenuAnchor: { position: "relative" },
  videoActionMenuPos: { minWidth: 190 },
  videoMenuRowText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
  sheetOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  sheetCard: {
    backgroundColor: "#15202B",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingTop: 8,
    paddingBottom: 30,
    alignItems: "center",
  },
  sheetRow: { width: "100%", paddingVertical: 18, alignItems: "center" },
  sheetRowLast: { borderBottomWidth: 0 },
  sheetRowText: { color: TEXT, fontSize: 16, fontWeight: "700" },
  sheetCancelText: { color: MUTED },
  tagPickerDoneText: { color: "#FFFFFF", marginTop: 23 },
  tagPickerSheetCard: { paddingBottom: 10 },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#FFFFFF", marginBottom: 14 },
  tagPickerRow: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 20 },
  tagPickerRowChecked: { backgroundColor: "rgba(14,165,233,0.16)" },
  tagPickerNameWrap: { flexDirection: "row", alignItems: "center", gap: 10 },
  tagPickerHandleRow: { flexDirection: "row", alignItems: "flex-start", gap: 0, marginTop: 2 },
  tagPickerHandle: { color: MUTED, fontSize: 12, fontWeight: "600", letterSpacing: 0.2 },
  tagPickerHandleLetters: { marginTop: 1 },

  postDivider: { height: 1, backgroundColor: "#141414", marginVertical: 4 },

  composerScreen: { flex: 1, backgroundColor: "transparent" },
  composerHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: st(54),
    paddingBottom: 14,
  },
  composerVisibilityWrap: { paddingHorizontal: 20, marginBottom: 14, marginTop: 5 },
  composerVisibilityGradientBorder: { alignSelf: "flex-start", borderRadius: 20, padding: 1 },
  composerVisibilityPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#000000",
    borderRadius: 19,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  composerVisibilityPillText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800", letterSpacing: 0.5 },
  composerVisibilityMenuPos: { left: 10, right: "auto" },
  composerBody: { flex: 1, paddingHorizontal: 20 },
  // Onizlemeler (bkz. PreviewFrame)
  pvSection: { marginTop: 12 },
  pvImageRow: { flexDirection: "row", gap: 10, marginTop: 12 },
  pvImageWrap: { width: 98, height: 98 },
  pvImage: { width: "100%", height: "100%" },
  pvRemove: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#1F1F1F",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  pvRemoveOnImage: { position: "absolute", top: 6, right: 6, backgroundColor: "rgba(0,0,0,0.65)" },
  pvPollCard: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingLeft: 10, paddingRight: 12 },
  pvPollIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  pvPollQuestion: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  pvPollOptions: { color: MUTED, fontSize: 12, fontWeight: "600", marginTop: 2 },
  pvChipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pvChip: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4, paddingLeft: 4, paddingRight: 4, maxWidth: 330 },
  pvChipIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  pvChipText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700", flexShrink: 1 },
  composerFullInput: {
    color: TEXT,
    fontSize: 17,
    fontWeight: "600",
    lineHeight: 24,
    minHeight: 48,
    padding: 0,
    marginTop: 5,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  composerTaggedPreview: { color: ACCENT, fontSize: 13, marginTop: 12 },
  composerBottomBarDivider: { height: 1, width: "100%" },
  composerBottomBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 24,
  },

  // Tam ekran "Profili Duzenle" sayfasi
  editScreen: { flex: 1, backgroundColor: "transparent" },
  editScrollContent: { paddingBottom: 60 },
  editHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: st(54),
    paddingBottom: 14,
  },
  editHeaderSideButton: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  editHeaderTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "800", letterSpacing: 0.3, marginTop: 1 },
  editHeaderTitleFontLoaded: { fontFamily: "BebasNeue_400Regular", fontWeight: "400", fontSize: 22, letterSpacing: 1.4 },
  editBannerWrap: {
    height: BANNER_HEIGHT,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ECECE8",
  },
  editBannerText: { color: "#0A0A0A", fontSize: 32, fontWeight: "900", letterSpacing: 0.5, paddingHorizontal: 60 },
  editBannerInput: {
    color: "#0A0A0A",
    fontSize: 32,
    fontWeight: "900",
    letterSpacing: 0.5,
    textAlign: "center",
    paddingHorizontal: 60,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  editBannerCameraButton: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(20,20,20,0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  bannerUploadingOverlay: { backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" },
  editAvatarWrap: { width: 88, height: 88, marginTop: -44, marginLeft: 24 },
  editAvatarCore: {
    width: 88,
    height: 88,
    borderRadius: 44,
    overflow: "hidden",
    borderWidth: 3,
    borderColor: BG,
  },
  editAvatarImage: { width: "100%", height: "100%" },
  editAvatarCameraButton: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: "rgba(20,20,20,0.55)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: BG,
  },
  editFieldsWrap: { paddingHorizontal: 24, paddingTop: 24 },
  editField: { marginBottom: 12 },
  editFieldDivider: { height: 1, width: "100%", marginTop: 10 },
  editFieldLast: { marginBottom: 0 },
  editFieldLabel: { color: MUTED, fontSize: 11, fontWeight: "700", letterSpacing: 1, marginBottom: 6, lineHeight: 14 },
  editFieldInput: {
    color: TEXT,
    fontSize: 16,
    fontWeight: "700",
    lineHeight: 20,
    padding: 0,
    margin: 0,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  editFieldInputBio: { minHeight: 0, paddingVertical: 0 } as any,
  editHandleRow: { flexDirection: "row", alignItems: "baseline", gap: 2 },
  editHandleAt: { color: TEXT, fontSize: 16, fontWeight: "700", lineHeight: 20 },
  visibilityMenu: {
    position: "absolute",
    top: "100%",
    right: 0,
    marginTop: 8,
    backgroundColor: "#15202B",
    borderRadius: 14,
    paddingVertical: 4,
    minWidth: 160,
    zIndex: 10,
    overflow: "hidden",
  },
  // Dil secim kutusundaki (ProfileScreen.tsx popoverOptionRow) AYNI desen -
  // secili satirin vurgusu karta tam yapismiyor, kenarlardan icerlek
  // (marginHorizontal) yuvarlak kose bir "hap" gibi duruyor.
  visibilityMenuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginHorizontal: 6,
    borderRadius: 12,
  },
  visibilityMenuRowActive: { backgroundColor: "rgba(14,165,233,0.18)" },
  visibilityMenuRowText: { color: MUTED, fontSize: 14, fontWeight: "600" },
  visibilityMenuRowTextActive: { color: TEXT },
});

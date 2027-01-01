import React from "react";
import {
  XMarkIcon as XMarkIconOutline,
  MagnifyingGlassIcon as MagnifyingGlassIconOutline,
  AtSymbolIcon as AtSymbolIconOutline,
  ArrowRightOnRectangleIcon as ArrowRightOnRectangleIconOutline,
  NoSymbolIcon as NoSymbolIconOutline,
  Cog6ToothIcon as Cog6ToothIconOutline,
  ExclamationTriangleIcon as ExclamationTriangleIconOutline,
  MicrophoneIcon as MicrophoneIconOutline,
} from "../scaled/heroOutline";
import {
  PlusIcon,
  PencilIcon,
  ChevronRightIcon,
  ChevronLeftIcon,
  EllipsisHorizontalIcon,
  PlayIcon,
  EyeIcon,
  EyeSlashIcon,
  CalendarIcon,
  BellIcon,
  BellSlashIcon,
  ExclamationTriangleIcon,
  CheckIcon,
  MapPinIcon,
  PhoneIcon,
  ArrowUturnLeftIcon,
  PauseIcon,
  SpeakerWaveIcon,
  SpeakerXMarkIcon,
  ClipboardDocumentIcon,
  TrashIcon,
  SparklesIcon,
  ArrowDownTrayIcon,
  GlobeEuropeAfricaIcon,
  LanguageIcon,
} from "../scaled/heroSolid";
import { Hourglass, Crown, RotateCcw, RotateCw, Heart, Maximize, Minimize, Radar, CirclePlay, ListVideo, Vote, User, UserPlus, UserX, UserMinus, UserCheck, Users, DoorClosed, Award, MessageCircle, MessageCircleOff, LocateFixed, MoreVertical, TriangleAlert, Trash2, MapPin, Copy, Play, Pause, Check } from "../scaled/lucide";
import { PaperPlaneIcon, ParticipantsIcon, PersonBlockIcon, PersonBanIcon, MicIcon, MicOffIcon, VideoIcon, VideoOffIcon, SquarePhotoIcon, InvitePersonIcon, CompassBadgeIcon, ClockIcon, ShareBoxIcon, FilledCrownIcon, PhoneDeviceIcon, PhoneDeviceOffIcon, VolumeOnIcon, VolumeOffIcon, UndoArrowIcon } from "./CustomIcons";
import AdultBadge from "./AdultBadge";
import { SkipForwardIcon, SkipBackIcon } from "./SkipIcons";
import ModeratorBadge from "./ModeratorBadge";

export type IconName =
  | "close"
  | "settings"
  | "search"
  | "people"
  | "friendsUsers"
  | "mic"
  | "micOutline"
  | "micOff"
  | "video"
  | "videoOff"
  | "send"
  | "plus"
  | "mention"
  | "image"
  | "invite"
  | "shareBox"
  | "undoArrow"
  | "globe"
  | "edit"
  | "chevronRight"
  | "chevronLeft"
  | "moreHoriz"
  | "play"
  | "eye"
  | "eyeOff"
  | "calendar"
  | "clock"
  | "hourglass"
  | "bell"
  | "bellOff"
  | "personBlock"
  | "personBan"
  | "warning"
  | "warningOutline"
  | "check"
  | "pin"
  | "radar"
  | "locate"
  | "inviteKey"
  | "worldOpen"
  | "playOnlyControl"
  | "autoplayQueue"
  | "voteBox"
  | "crownFilled"
  | "phoneOff"
  | "phoneDevice"
  | "language"
  | "adultOff"
  | "crown"
  | "skipForward"
  | "skipBack"
  | "phone"
  | "kicked"
  | "reply"
  | "heart"
  | "heartOutline"
  | "pause"
  | "rotateCcw"
  | "rotateCw"
  | "expand"
  | "collapse"
  | "volume"
  | "volumeOff"
  // Kullanicinin ayri ayri onayladigi/numaralandirdigi yeni ikon seti -
  // mevcut "volume" (Heroicons solid) ile KARISTIRILMASIN, o baska
  // yerlerde (oda ses ayari, profil secenekleri) zaten kullaniliyor.
  | "sesAcik1"
  | "sesKapali1"
  | "chatBubble"
  | "chatMuted"
  | "clipboard"
  | "person"
  | "personAdd"
  | "personRemove"
  | "personMinus"
  | "personCheck"
  | "block"
  | "shield"
  | "leaderAward"
  | "trash"
  | "sparkles"
  | "download";

interface Props {
  name: IconName;
  size?: number;
  color?: string;
  /** Sadece close/search/settings icin: 24'luk cizim alanina gore cizgi kalinligi. */
  strokeWidth?: number;
}

// LUNA'nin ikon seti Heroicons Solid (react-native-heroicons/solid) - Tailwind
// ekibinin tasarladigi, tutarli dolu stil. Heroicons'ta "mic kapali",
// "kum saati" ve "tac" glyph'leri olmadigi icin bu uc tanesi lucide-
// react-native'den (zaten kurulu) geliyor - gorsel olarak farkli bir aile
// ama ayni "dolu/net" agirlikta oldugu icin yan yana durunca fark etmiyor.
const HEROICONS: Partial<Record<IconName, React.ComponentType<{ size?: number; color?: string }>>> = {
  plus: PlusIcon,
  edit: PencilIcon,
  chevronRight: ChevronRightIcon,
  chevronLeft: ChevronLeftIcon,
  // Kullanici secimi: ayni is icin her yerde ayni ikon.
  moreHoriz: MoreVertical, // uc nokta her yerde dikey
  play: PlayIcon,
  eye: EyeIcon,
  eyeOff: EyeSlashIcon,
  calendar: CalendarIcon,
  bell: BellIcon,
  bellOff: BellSlashIcon,
  warning: TriangleAlert, // bildir: ici bos ucgen
  warningOutline: TriangleAlert,
  micOutline: MicrophoneIconOutline,
  trash: Trash2, // sil: mesajlardaki cop kovasi
  sparkles: SparklesIcon,
  download: ArrowDownTrayIcon,
  language: LanguageIcon,
  worldOpen: GlobeEuropeAfricaIcon,
  check: CheckIcon,
  pin: MapPin, // konum: ici bos igne
  volume: SpeakerWaveIcon,
  volumeOff: SpeakerXMarkIcon,
  phone: PhoneIcon,
  reply: ArrowUturnLeftIcon,
  pause: PauseIcon,
  clipboard: Copy, // kopyala: iki kagit
};

const LUCIDE_FALLBACK: Partial<Record<IconName, React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>>> = {
  crown: Crown,
  rotateCcw: RotateCcw,
  rotateCw: RotateCw,
  expand: Maximize,
  collapse: Minimize,
  radar: Radar,
  locate: LocateFixed,
  playOnlyControl: CirclePlay,
  autoplayQueue: ListVideo,
  voteBox: Vote,
};

const CUSTOM: Partial<Record<IconName, React.ComponentType<{ size?: number; color?: string }>>> = {
  skipForward: SkipForwardIcon,
  skipBack: SkipBackIcon,
  shield: ModeratorBadge,
  leaderAward: Award,
  send: PaperPlaneIcon,
  people: ParticipantsIcon,
  mic: MicIcon,
  micOff: MicOffIcon,
  video: VideoIcon,
  videoOff: VideoOffIcon,
  image: SquarePhotoIcon,
  invite: InvitePersonIcon,
  undoArrow: UndoArrowIcon,
  crownFilled: FilledCrownIcon,
  phoneOff: PhoneDeviceOffIcon,
  adultOff: AdultBadge,
  phoneDevice: PhoneDeviceIcon,
  globe: CompassBadgeIcon,
  clock: ClockIcon,
  shareBox: ShareBoxIcon,
  personBlock: PersonBlockIcon,
  sesAcik1: VolumeOnIcon,
  sesKapali1: VolumeOffIcon,
  personBan: PersonBanIcon,
  chatBubble: MessageCircle,
  chatMuted: MessageCircleOff,
};

export default function Icon({ name, size = 24, color = "#F5F5F7", strokeWidth }: Props) {
  // Kalp (begeni) - Ikon gozden gecirmesinde secilen "B (geometrik)" stili:
  // Heroicons'un cok yuvarlak kalbi YERINE lucide'in daha koseli/geometrik
  // Heart glyph'i - begenilmisken dolgulu (fill=color), degilken sadece
  // cizgi (outline) olsun diye TEK bir bilesen uzerinde fill'i degistiriyoruz.
  // Kullanici secimi (ikon esitleme): oynat/duraklat her yerde ici dolu
  // lucide cizimi, onay isareti her yerde ayni kalinlikta lucide Check.
  if (name === "play") return <Play size={size} color={color} fill={color} />;
  if (name === "pause") return <Pause size={size} color={color} fill={color} />;
  if (name === "check") return <Check size={size} color={color} strokeWidth={strokeWidth ?? 2.4} />;
  if (name === "heart") return <Heart size={size} color={color} fill={color} />;
  if (name === "heartOutline") return <Heart size={size} color={color} fill="none" />;
  // Ikon gozden gecirmesinde outline'a cevrilen ilk ikon - "kalin" istegi
  // uzerine 2.2 strokeWidth veriliyor (lucide ikonlarinda da ayni kalinlik
  // kullaniliyor, bkz. LUCIDE_FALLBACK render'i asagida - tutarli dursun diye).
  if (name === "close") return <XMarkIconOutline size={size} color={color} strokeWidth={strokeWidth ?? 2} />;
  if (name === "search") return <MagnifyingGlassIconOutline size={size} color={color} strokeWidth={strokeWidth ?? 2.8} />;
  // Kullanici: "Çark ikonu içi boş çark ikonu kullanmıştık ya burdakide o
  // olsun" - dolu (solid) Cog6ToothIcon yerine outline/icici bos hali.
  if (name === "settings") return <Cog6ToothIconOutline size={size} color={color} strokeWidth={strokeWidth ?? 2} />;
  if (name === "mention") return <AtSymbolIconOutline size={size} color={color} strokeWidth={2.1} />;
  if (name === "kicked") return <ArrowRightOnRectangleIconOutline size={size} color={color} strokeWidth={2} />;
  // Alt sekme cubugundaki "Profil" ikonuyla (bkz. TabGlowIcon.tsx) AYNI
  // cizgisel (lucide) stil - eskiden dolu/custom PersonIcon'du.
  if (name === "person") return <User size={size} color={color} strokeWidth={1.8} />;
  if (name === "personAdd") return <UserPlus size={size} color={color} strokeWidth={strokeWidth ?? 1.8} />;
  if (name === "personRemove") return <UserX size={size} color={color} strokeWidth={1.8} />;
  if (name === "personMinus") return <UserMinus size={size} color={color} strokeWidth={1.8} />;
  if (name === "personCheck") return <UserCheck size={size} color={color} strokeWidth={1.8} />;
  // Kullanici: "Oda gizliliği kısmındaki arkadaşlar ikonu lucide arkadaşlar
  // ikonu olsun" - UserProfileScreen.tsx'teki "Arkadaşlar" gorunurluk
  // secenegiyle AYNI lucide Users glyph'i (varsayilan strokeWidth).
  if (name === "friendsUsers") return <Users size={size} color={color} />;
  // Kullanici: "Davetli ikonu için bana seçenekler sun" -> "17yi deneyelim"
  // (DoorClosed) - eski ozel anahtar (OrnateKeyIcon) yerine.
  if (name === "inviteKey") return <DoorClosed size={size} color={color} strokeWidth={1.8} />;
  if (name === "block") return <NoSymbolIconOutline size={size} color={color} strokeWidth={2} />;
  // "Bekleniyor" (hourglass) - lucide'nin varsayilan cizgi (fill=none) hali
  // yerine dolgulu istendi - digerlerinden (hourglass DISI lucide ikonlar)
  // FARKLI olarak burada fill={color} VERILIYOR, stroke de ayni renkte kalip
  // kenarlari net tutuyor.
  if (name === "hourglass") return <Hourglass size={size} color={color} fill={color} strokeWidth={2.2} />;
  const HeroGlyph = HEROICONS[name];
  if (HeroGlyph) return <HeroGlyph size={size} color={color} />;
  const LucideGlyph = LUCIDE_FALLBACK[name];
  if (LucideGlyph) return <LucideGlyph size={size} color={color} strokeWidth={2.2} />;
  const CustomGlyph = CUSTOM[name];
  if (CustomGlyph) return <CustomGlyph size={size} color={color} />;
  return null;
}

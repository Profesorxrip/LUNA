import type { SupabaseClient } from "@supabase/supabase-js";
import "dotenv/config";
import express from "express";
import cors from "cors";
import http from "http";
import { randomUUID, createHmac } from "crypto";
import { Server, Socket } from "socket.io";
import { getFaviconBadge, getRawFavicon } from "./faviconBadge";
import { fetchLinkTitle } from "./linkTitle";
import { getLinkPreview } from "./linkPreview";
import { encodeGif, isValidGifInput } from "./gifEncoder";
import { getRelatedVideos, pickNextAutoplayVideo, searchVideos } from "./youtubeRelated";
import {
  createRoom,
  getRoom,
  joinRoom,
  leaveRoom,
  kickParticipant,
  isBannedFromRoom,
  transferHost,
  restoreFounder,
  setModerator,
  isModerator,
  updatePlayback,
  updateRoomSettings,
  setHostMicOpen,
  setParticipantMuted,
  setParticipantCamMuted,
  setChatBanned,
  voteSkipAdultContent,
  proposeSource,
  startVideoEndedPoll,
  startPollCountdown,
  castVote,
  resolvePoll,
  goToPreviousVideo,
  voteSkipToNext,
  voteGoToPrevious,
  likeVideo,
  unlikeVideo,
  applyVotedGoToPrevious,
  setPlaybackRate,
  canEnqueueSource,
  enqueueSource,
  advanceQueue,
  playedYoutubeIdsInRoom,
  currentPlaybackPosition,
  applyAutoplayNext,
  endCurrentVideo,
  roomToPublicState,
  listPublicRooms,
  hostUserIdOf,
  setBuffering,
  expireStaleBuffering,
  playbackShouldHaveEnded,
  allRooms,
  setParticipantLocation,
  setSocketGps,
  getSocketGps,
  isRoomNearby,
  isHost,
  MediaSource,
  PrivacyLevel,
  PlaybackMode,
  POLL_DURATION_MS,
  Room,
  ROOM_SETUP_MS,
  inRoomSetup,
} from "./rooms";
// Oda ici sesli sohbet: bkz. "voice:*" olaylari ve mobile/src/hooks/useVoiceChat.ts.

// Oda kodu -> (socketId -> mikrofon acik mi). Sadece SESLI SOHBETE bagli
// olanlar burada; ses cihazlar arasi dogrudan (WebRTC) gider, sunucu sadece
// kimin bagli oldugunu tutar ve SDP/ICE mesajlarini iletir.
const voiceRooms = new Map<string, Map<string, { micOn: boolean; level?: number; levelAtMs?: number }>>();

// Odadaki HERKESE (sesli sohbete girmemis olanlar dahil) kimin mikrofonunun
// acik oldugunu yayinlar - ust cubukta logonun yerinde ses acanlarin profil
// resimleri gorunsun diye (bkz. mobile VoiceAvatarStack.tsx).
function roomMicsOf(code: string): Record<string, boolean> {
  const members = voiceRooms.get(code);
  return members ? Object.fromEntries(Array.from(members.entries()).map(([sid, m]) => [sid, m.micOn])) : {};
}
function emitRoomMics(code: string) {
  io.to(code).emit("voice:roomMics", { mics: roomMicsOf(code) });
}
import {
  openConversation,
  loadOlderMessages,
  setDmReaction,
  previewConversation,
  listConversations,
  sendMessage,
  sendImageMessage,
  sendVoiceMessage,
  consumeVoiceOnce,
  consumeMediaOnce,
  sendVideoMessage,
  sendLocationMessage,
  sendFileMessage,
  sendContactMessage,
  sendPollMessage,
  voteDmPoll,
  sendMusicMessage,
  sendStickerMessage,
  sendCallMessage,
  setExpiryMs,
  setDmPinned,
  setDmMuted,
  setDmArchived,
  setDmManualUnread,
  hideDmConversation,
  setOnline,
  removeOnlineBySocket,
  getSocketIdForUser,
  getSocketIdsForUser,
  userRoom,
  deleteMessageForEveryone,
  editMessage,
  deleteMessageForMe,
  pinMessage,
  unpinMessage,
  forwardMessage,
  DMReply,
  DMMessage,
} from "./dm";
import {
  createGroup,
  setGroupAvatar,
  renameGroup,
  setGroupMemberAdmin,
  removeGroupMember,
  leaveGroup,
  addGroupMembers,
  groupMembers,
  editGroupMessage,
  markGroupRead,
  markGroupSeen,
  setGroupPinned,
  setGroupMuted,
  groupMutedUserIds,
  openGroup,
  loadOlderGroupMessages,
  setGroupReaction,
  recentSystemMessages,
  sendGroupMessage,
  sendGroupImage,
  sendGroupVoice,
  sendGroupVideo,
  sendGroupLocation,
  sendGroupFile,
  sendGroupMusic,
  sendGroupContact,
  sendGroupPoll,
  voteGroupPoll,
  sendGroupSticker,
  consumeGroupMediaOnce,
  deleteGroupMessageForEveryone,
  deleteGroupMessageForMe,
  pinGroupMessage,
  unpinGroupMessage,
  listMyGroups,
  groupMemberUserIds,
  GroupReply,
} from "./group";
import {
  getMyPrivateSettings,
  getProfileName,
  submitReportV2,
  getBanState,
  REPORT_CATEGORIES,
  ReportCategory,
  getFriendStatus,
  sendRequest,
  cancelRequest,
  respondRequest,
  removeFriend,
  blockUser,
  unblockUser,
  listFriends,
  listIncoming,
  listBlocked,
  getPublicProfile,
  profilesFor,
  ensureCountry,
  ensureCity,
} from "./social";
import { verifyAccessToken, clientForUser, isSupabaseConfigured, publicReadClient, rememberClientOwner } from "./supabase";
import { renderDrivePickPage, drivePickConfigFromEnv } from "./drivePickPage";
import { renderProfileLinkPage } from "./profileLinkPage";
import { lookupCountry, lookupCity, clientIpFromHandshake } from "./geoip";
import { logRoomEvent, logLikeEvent } from "./analytics";
import { registerPushToken, unregisterPushToken, notifyIfOffline, PushPlatform } from "./notifications";
import { startCall, getCall, getCallForUser, acceptCall, addMember, removeMember, endCallForUser, isUserBusy } from "./calls";
import { isNonEmptyString, isOptionalString, isBoolean, isFiniteNumber, isOneOf } from "./validate";
import { translateToLanguages } from "./translate";
import { isImageAdult, warmUpNsfwModel } from "./nsfwDetector";
import { safeFetchBuffer } from "./safeFetch";

// Sohbete gonderilen bir fotografin +18 denetimi icin indirilecegi en buyuk boyut.
const MAX_CHAT_IMAGE_BYTES = 15_000_000;

// Oda sohbeti mesajlari veritabaninda durmaz. Bir mesaj SIKAYET edildiginde
// neyin sikayet edildigi bilinsin diye her odanin son mesajlarinin kucuk bir
// kopyasi bellekte tutulur (oda kapaninca silinir) ve sikayete kanit olarak
// eklenir.
interface RoomMessageRecord {
  // Mesaji yazan baglanti - duzenleme/silme yetkisi icin (misafirlerin userId'si yok).
  socketId: string | null;
  // Yalnizca duz yazi mesajlari duzenlenebilir.
  editable: boolean;
  deleted?: boolean;
  id: string;
  userId: string | null;
  fromName: string;
  text: string | null;
  mediaUrl: string | null;
  ts: number;
}
const ROOM_MESSAGE_KEEP = 300;
// Acilmayan arama bu kadar calar, sonra kendiliginden biter.
const CALL_RING_TIMEOUT_MS = 30_000;
// Aramadaki birinin baglantisi kopunca (Wi-Fi'den mobil veriye gecis, kisa
// ag kesintisi) arama HEMEN bitirilmez: bu kadar beklenir. Kisi bu surede
// geri gelirse ("call:rejoin") arama kaldigi yerden surer.
const CALL_RECONNECT_GRACE_MS = 20_000;

const recentRoomMessages = new Map<string, Map<string, RoomMessageRecord>>();

function rememberRoomMessage(code: string, userId: string | null, payload: Record<string, any>): void {
  if (!payload || typeof payload.id !== "string") return;
  let bucket = recentRoomMessages.get(code);
  if (!bucket) {
    // Kapanmis odalarin kayitlari burada temizlenir.
    for (const key of recentRoomMessages.keys()) if (!getRoom(key)) recentRoomMessages.delete(key);
    bucket = new Map();
    recentRoomMessages.set(code, bucket);
  }
  bucket.set(payload.id, {
    id: payload.id,
    userId,
    socketId: typeof payload.fromSocketId === "string" ? payload.fromSocketId : null,
    editable: !payload.kind && !payload.mediaUrl && typeof payload.text === "string",
    fromName: typeof payload.from === "string" ? payload.from : "?",
    text: typeof payload.text === "string" ? payload.text.slice(0, 1000) : null,
    mediaUrl: typeof payload.mediaUrl === "string" ? payload.mediaUrl.slice(0, 2000) : null,
    ts: typeof payload.ts === "number" ? payload.ts : Date.now(),
  });
  if (bucket.size > ROOM_MESSAGE_KEEP) bucket.delete(bucket.keys().next().value as string);
}

// "Verilerimi indir" icin profil satirinin tablodan dogrudan okunabilen sutunlari.
const EXPORT_PROFILE_COLUMNS =
  "id,name,handle,avatar_url,bio,country,created_at,stat_visibility,bio_visible,posts_visibility,tagged_visibility,history_visibility,liked_visibility,banner_text,banner_url,profile_location,default_auto_translate,default_reaction_emoji,invite_restriction,message_restriction,call_restriction,read_receipts,hide_adult_content,hide_location,is_premium";

const SOURCE_TYPES = ["youtube", "hls", "mp4", "external"] as const;
// Herkes AYNI mesaja en fazla bu kadar FARKLI emojiyle tepki verebilir
// (bkz. "message:react").
const MAX_REACTIONS_PER_USER = 3;

// Sohbet akisindaki "ayar degisti" sistem mesajlarinda gosterilen Turkce
// etiketler - RoomSettingsSheet.tsx'teki secenek isimleriyle tutarli.
const PRIVACY_LABEL: Record<PrivacyLevel, string> = {
  open: "Herkese Açık",
  nearby: "Yakındakiler",
  friends: "Arkadaş Çemberi",
  invite: "Anahtarlı Kapı",
};
const PLAYBACK_MODE_LABEL: Record<PlaybackMode, string> = {
  leader: "Komuta Lider'de",
  playOnly: "Herkes Oynatır",
  autoplay: "Akış Durmaz",
  vote: "Oda Oylasın",
};

function isValidMediaSource(value: unknown): value is MediaSource {
  if (!value || typeof value !== "object") return false;
  const s = value as Record<string, unknown>;
  return (
    isOneOf(s.type, SOURCE_TYPES) &&
    isNonEmptyString(s.url, 2000) &&
    isOptionalString(s.label, 200) &&
    isOptionalString(s.coverUrl, 2000) &&
    isOptionalString(s.channelName, 200) &&
    // Sadece GOSTERIM icin (oylama kartindaki sure etiketi) - videonun ne
    // zaman bitecegi buna gore HESAPLANMAZ (bkz. playback.durationSeconds).
    (s.durationSeconds === undefined || isFiniteNumber(s.durationSeconds, 0, 172_800))
  );
}

// Kullanicinin kendi klasorundeki ({userId}/...) tum dosyalari bes
// kovadan da siler (bkz. "account:delete", migration 0061).
const USER_STORAGE_BUCKETS = ["avatars", "banners", "gallery", "post-images", "chat-media"];
async function purgeUserStorage(db: SupabaseClient, userId: string): Promise<void> {
  for (const bucket of USER_STORAGE_BUCKETS) {
    for (let round = 0; round < 50; round++) {
      const { data, error } = await db.storage.from(bucket).list(userId, { limit: 1000 });
      if (error || !data || data.length === 0) break;
      // Grup fotograflari (group-*.jpg) da bu klasorde ama grup diger
      // uyeler icin yasamaya devam ediyor - onlara dokunma.
      const paths = data
        .filter((f) => f.name && !(bucket === "avatars" && f.name.startsWith("group-")))
        .map((f) => `${userId}/${f.name}`);
      if (paths.length === 0) break;
      const { error: removeError } = await db.storage.from(bucket).remove(paths);
      if (removeError) break;
    }
  }
}

const app = express();
app.use(cors());

// Video onizlemesindeki "GIF" dugmesi: telefon videodan cikardigi kareleri
// buraya yollar, burada GERCEK bir .gif dosyasi uretilip gonderenin kendi
// chat-media klasorune yuklenir ve adresi geri doner (bkz. gifEncoder.ts).
// Govde buyuk (onlarca kare) oldugu icin kendi sinirini tasir; bu yuzden
// asagidaki genel express.json()'dan ONCE tanimli olmali.
const gifJobsByUser = new Map<string, number[]>();
const gifBusyUsers = new Set<string>();
app.post("/gif/encode", express.json({ limit: "8mb" }), async (req, res) => {
  const header = String(req.headers.authorization || "");
  const accessToken = header.startsWith("Bearer ") ? header.slice(7) : "";
  const user = await verifyAccessToken(accessToken);
  if (!user) return res.status(401).json({ ok: false, error: "Gecersiz oturum." });
  if (!isValidGifInput(req.body)) return res.status(400).json({ ok: false, error: "Gecersiz istek." });
  // Kisi basina: ayni anda tek cevirme, dakikada en fazla 4.
  const now = Date.now();
  const recent = (gifJobsByUser.get(user.id) || []).filter((t) => now - t < 60_000);
  if (gifBusyUsers.has(user.id) || recent.length >= 4) {
    return res.status(429).json({ ok: false, error: "Cok hizli deniyorsun, biraz bekle." });
  }
  recent.push(now);
  gifJobsByUser.set(user.id, recent);
  gifBusyUsers.add(user.id);
  try {
    const gif = await encodeGif(req.body);
    const path = `${user.id}/${now}-gif-${Math.random().toString(36).slice(2, 8)}.gif`;
    const db = clientForUser(accessToken);
    const { error } = await db.storage.from("chat-media").upload(path, gif, { contentType: "image/gif" });
    if (error) return res.status(500).json({ ok: false, error: "GIF yuklenemedi." });
    const { data } = db.storage.from("chat-media").getPublicUrl(path);
    res.json({ ok: true, url: data.publicUrl });
  } catch {
    res.status(400).json({ ok: false, error: "GIF olusturulamadi." });
  } finally {
    gifBusyUsers.delete(user.id);
  }
});

app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true, supabase: isSupabaseConfigured() }));

// GECICI TANI: gercek uygulama (APK) acilirken cokerse, cokme nedenini
// buraya gonderir (bkz. mobile/plugins/withCokmeTanisi.js). Son 5 kayit
// sadece bellekte durur; /tani adresinden okunur. Sebep bulununca kaldirilacak.
const cokmeKayitlari: { zaman: string; metin: string }[] = [];
app.post("/tani", express.text({ type: "*/*", limit: "40kb" }), (req, res) => {
  const metin = typeof req.body === "string" ? req.body.slice(0, 20000) : "";
  if (metin) {
    cokmeKayitlari.unshift({ zaman: new Date().toISOString(), metin });
    cokmeKayitlari.length = Math.min(cokmeKayitlari.length, 5);
  }
  res.json({ ok: true });
});
app.get("/tani", (_req, res) => {
  res.type("text/plain; charset=utf-8").send(
    cokmeKayitlari.length ? cokmeKayitlari.map((k) => `=== ${k.zaman}\n${k.metin}`).join("\n\n") : "Kayit yok."
  );
});

// "Web" ile girilip markali bir platformla eslesmeyen genel siteler icin -
// sitenin kendi favicon'unu ceker, digerleri gibi beyaz "hayalet" siluete
// cevirip dondurur (bkz. faviconBadge.ts, mobile/src/utils/media.ts).
app.get("/favicon-badge", async (req, res) => {
  const domain = String(req.query.domain || "");
  const buffer = await getFaviconBadge(domain);
  if (!buffer) return res.status(404).end();
  res.set("Content-Type", "image/png");
  res.set("Cache-Control", "public, max-age=86400");
  res.send(buffer);
});

// Web mini tarayicisindaki "Sık Kullanılanlar" kutusu icin - favicon-badge'in
// AKSINE rengi beyaz siluete cevirmeden, sitenin GERCEK renkli ikonunu
// dondurur (bkz. faviconBadge.ts getRawFavicon, MediaPickerSheet.tsx).
app.get("/favicon-raw", async (req, res) => {
  const domain = String(req.query.domain || "");
  const buffer = await getRawFavicon(domain);
  if (!buffer) return res.status(404).end();
  res.set("Content-Type", "image/png");
  res.set("Cache-Control", "public, max-age=86400");
  res.send(buffer);
});

// "Web" ile yapistirilan genel sayfa linkleri (external tur) icin oda/kart
// ismi olarak alan adi yerine sayfanin GERCEK basligini kullanabilmek icin
// (bkz. linkTitle.ts, MediaPickerSheet.tsx handleWebUrlSubmit).
app.get("/link-title", async (req, res) => {
  const url = String(req.query.url || "");
  const title = await fetchLinkTitle(url);
  if (!title) return res.status(404).end();
  res.json({ title });
});

// Paylasilan profil linki - uygulamasi olmayanlarda da acilan sayfa
// (bkz. profileLinkPage.ts, mobile/src/components/ShareProfileContent.tsx).
app.get("/u/:handle", async (req, res) => {
  const { status, html } = await renderProfileLinkPage(publicReadClient(), String(req.params.handle || ""), String(req.headers["accept-language"] || ""));
  res.status(status).set("Content-Type", "text/html; charset=utf-8").set("Cache-Control", "public, max-age=300").send(html);
});

// Google Drive'dan video secme sayfasi (bkz. drivePickPage.ts,
// mobile/src/components/MediaPickerSheet.tsx startDrivePick).
app.get("/drive/pick", (req, res) => {
  const html = renderDrivePickPage(drivePickConfigFromEnv(), String(req.query.lang || req.headers["accept-language"] || ""), String(req.query.return || ""), req.query.skip === "1");
  res.status(200).set("Content-Type", "text/html; charset=utf-8").set("Cache-Control", "no-store").set("Referrer-Policy", "no-referrer").send(html);
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

// "yakindakiler"/"arkadaslar" gizlilik seviyeleri her istemciye FARKLI bir
// Discover listesi gerektirir (bkz. rooms.ts listPublicRooms) - bu yuzden
// her socket'in kimligini burada da (kendi baglanti kapsaminin disinda,
// TUM istemcilere kisisellestirilmis yayin yapabilmek icin) tutuyoruz.
interface ConnMeta {
  userId: string | null;
  country: string | null;
  // "Yakindakiler" icin il bilgisi - "Konumu Gizle" aciksa hep null kalir
  // (bkz. rooms.ts visibleToViewer, turkeyProvinces.ts).
  city: string | null;
  db: ReturnType<typeof clientForUser> | null;
  // Ayarlar ekranindaki "Yetiskin Icerigini Gizle" tercihi - Discover
  // listesini kisisellestirirken kullanilir (bkz. rooms.ts visibleToViewer).
  hideAdultContent: boolean;
  // Uygulamanin su anki dili (i18n) - "Chat Mesajlarini Otomatik Cevir"
  // acikken bir mesaji KIME hangi dile cevirecegimizi bulmak icin (bkz.
  // "chat:send"). Misafirler de (giris yapmamis) bildirebilir.
  language: string;
  // Oda sohbetini KENDISI icin otomatik cevirsin mi (kisisel tercih -
  // oda ayarlarindaki anahtar artik herkesin kendi anahtari).
  autoTranslate?: boolean;
}
const connectionMeta = new Map<string, ConnMeta>();

// Her oda kodu icin en fazla bir aktif oylama sayacı (setTimeout) - oda
// silinince veya playback modu degisince temizlenir.
const pollTimers = new Map<string, NodeJS.Timeout>();

// Biri bir arkadasini bir odaya davet ettiginde burada tutulur - userId ->
// (oda kodu -> davet bilgisi). Supabase'e YAZILMIYOR (digerleri gibi oda
// verisi de kalici degil) - sunucu yeniden baslayinca sifirlanir, bu kabul
// edilebilir (bkz. "room:invite"). Davet edilen kisi Discover'inda bu odayi
// gizlilik tipinden BAGIMSIZ olarak "Davetliler" bolumunde gorur.
const pendingInvites = new Map<string, Map<string, { invitedAtMs: number; fromName: string; fromUserId: string }>>();

// Engelleme yapilinca iki kisi arasindaki bekleyen oda davetleri (iki yonde
// de) silinir - engellenen kisinin daveti Discover'da gorunmesin.
function dropInvitesBetween(a: string, b: string) {
  const toA = pendingInvites.get(a);
  if (toA) for (const [code, info] of toA) if (info.fromUserId === b) toA.delete(code);
  const toB = pendingInvites.get(b);
  if (toB) for (const [code, info] of toB) if (info.fromUserId === a) toB.delete(code);
}

// Arkadaslar ekranindaki "Son Zamanlarda" sekmesi icin - biri bir odaya
// girdiginde, o odada ZATEN olan diger GERCEK (userId'li) katilimcilarla
// "son birlikte olduk" bilgisi karsilikli guncellenir. pendingInvites gibi
// Supabase'e YAZILMIYOR - oda verisi zaten kalici degil, sunucu yeniden
// baslayinca sifirlanmasi kabul edilebilir.
interface RoommateIdentity {
  userId: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
}

const recentRoommates = new Map<string, Map<string, { name: string; handle: string | null; avatarUrl: string | null; lastTogetherMs: number }>>();

function recordTogether(a: RoommateIdentity, b: RoommateIdentity) {
  const now = Date.now();
  let aMap = recentRoommates.get(a.userId);
  if (!aMap) {
    aMap = new Map();
    recentRoommates.set(a.userId, aMap);
  }
  aMap.set(b.userId, { name: b.name, handle: b.handle, avatarUrl: b.avatarUrl, lastTogetherMs: now });
  let bMap = recentRoommates.get(b.userId);
  if (!bMap) {
    bMap = new Map();
    recentRoommates.set(b.userId, bMap);
  }
  bMap.set(a.userId, { name: a.name, handle: a.handle, avatarUrl: a.avatarUrl, lastTogetherMs: now });
}

function recentRoommatesFor(userId: string): { userId: string; name: string; handle: string | null; avatarUrl: string | null; lastTogetherMs: number }[] {
  const mates = recentRoommates.get(userId);
  if (!mates) return [];
  return Array.from(mates.entries())
    .map(([mateId, info]) => ({ userId: mateId, name: info.name, handle: info.handle, avatarUrl: info.avatarUrl, lastTogetherMs: info.lastTogetherMs }))
    .sort((a, b) => b.lastTogetherMs - a.lastTogetherMs);
}

function invitedCodesFor(userId: string | null): Map<string, number> {
  const map = new Map<string, number>();
  if (!userId) return map;
  const invites = pendingInvites.get(userId);
  if (!invites) return map;
  // Suresi gecmis (oda artik yok) davetleri sessizce temizleyip atliyoruz.
  for (const [code, info] of invites) {
    if (getRoom(code)) map.set(code, info.invitedAtMs);
    else invites.delete(code);
  }
  return map;
}

function broadcastRoom(code: string) {
  const room = getRoom(code);
  if (room) io.to(code).emit("room:state", roomToPublicState(room));
}

/** Kesif/ana ekrandaki oda listesini TUM baglı istemcilere yayinlar - ama
 * gizlilik seviyeleri (yakindakiler/arkadaslar) yuzunden HERKESE AYNI liste
 * gonderilemez, bu yuzden her socket icin ayri ayri kisisellestirilmis bir
 * liste hesaplanip SADECE o socket'e gonderilir. Bir oda acildiginda/
 * kapandiginda/katilimci sayisi ya da video degistiginde cagrilir. */
async function broadcastRoomsList() {
  for (const socketId of connectionMeta.keys()) {
    await broadcastRoomsListTo(socketId);
  }
}

// broadcastRoomsList'in TEK bir baglantiya gonderilen hali - birine yeni bir
// davet geldiginde TUM baglantilari degil, SADECE o kisiyi guncellemek icin
// (bkz. "room:invite").
async function broadcastRoomsListTo(socketId: string) {
  // Hesap odasi verildiyse (bkz. dm.ts userRoom) o hesabin her cihazina
  // AYRI AYRI gonder - liste cihaza gore (konum vb.) degisebilir.
  if (socketId.startsWith("user:")) {
    for (const sid of getSocketIdsForUser(socketId.slice(5))) await broadcastRoomsListTo(sid);
    return;
  }
  const meta = connectionMeta.get(socketId);
  if (!meta) return;
  const friendIds = meta.userId && meta.db ? new Set((await listFriends(meta.db, meta.userId)).map((f) => f.userId)) : new Set<string>();
  io.to(socketId).emit(
    "rooms:list",
    listPublicRooms({
      userId: meta.userId,
      country: meta.country,
      city: meta.city,
      gps: getSocketGps(socketId),
      friendIds,
      hideAdultContent: meta.hideAdultContent,
      invitedCodes: invitedCodesFor(meta.userId),
    })
  );
}

function clearPollTimer(code: string) {
  const t = pollTimers.get(code);
  if (t) {
    clearTimeout(t);
    pollTimers.delete(code);
  }
}

/** "Haydi Oylayalım" suresi dolunca (ya da herkes oy kullaninca) cagrilir -
 * en cok oyu alan aday uygulanir ve oda/Discover'a yayinlanir. */
// Video bitince 10 sn'lik SURELI oylama yapilan modlar: "Oylama", "Herkes"
// ve "Kurucu" (kullanici karari). Yalnizca "Kesintisiz"de bekleme yoktur.
/** "nowPlaying" sohbet kartina videonun kendisini de ekler: karttaki kalp
 * (begen) hangi videoyu kaydedecegini buradan bilir. */
function nowPlayingMedia(src: MediaSource | null | undefined): { npUrl?: string; npType?: string; npCoverUrl?: string | null } {
  return src ? { npUrl: src.url, npType: src.type, npCoverUrl: src.coverUrl ?? null } : {};
}

function isTimedVoteMode(room: Room): boolean {
  return room.playbackMode !== "autoplay";
}

// "Kurucu" modunda yalnizca kurucu ve liderlerin oyu sayilir.
function canVoteInRoom(room: Room, sid: string): boolean {
  return room.playbackMode !== "leader" || isHost(room, sid) || isModerator(room, sid);
}
function eligibleVoterCount(room: Room): number {
  if (room.playbackMode !== "leader") return room.participants.size;
  let n = 0;
  for (const [sid, p] of room.participants) if (sid === room.hostSocketId || p.isModerator) n++;
  return Math.max(1, n);
}
function videoIsOver(room: Room, code: string): boolean {
  const p = room.playback;
  return (
    !p.source ||
    room.endedUrl === p.source.url ||
    autoEndedUrl.get(code) === p.source.url ||
    playbackShouldHaveEnded(room, 0) ||
    (!p.isPlaying && !!p.durationSeconds && p.positionSeconds >= p.durationSeconds - 2)
  );
}
// Video bitmis, oy var ama geri sayim baslamamissa (orn. "Kurucu" modunda
// sure oysuz dolduktan sonra lider oy verdi) 10 sn'lik sayimi baslatir.
function startCountdownIfDue(room: Room, code: string): void {
  if (!isTimedVoteMode(room) || !room.poll || room.poll.deadlineMs != null) return;
  if (room.poll.votes.size === 0 || !videoIsOver(room, code)) return;
  startPollCountdown(room);
  clearPollTimer(code);
  pollTimers.set(code, setTimeout(() => resolvePollAndBroadcast(code), POLL_DURATION_MS));
}

function resolvePollAndBroadcast(code: string) {
  clearPollTimer(code);
  const room = getRoom(code);
  if (!room || !room.poll) return;
  // "Kurucu" modunda kurucu/lider hic oy vermediyse video KENDILIGINDEN
  // baslamaz: oneriler ekranda kalir, sayim biter.
  if (room.playbackMode === "leader" && room.poll.proposals.length > 0 && room.poll.votes.size === 0) {
    room.poll.deadlineMs = null;
    broadcastRoom(code);
    return;
  }
  const winner = resolvePoll(room);
  broadcastRoom(code);
  broadcastRoomsList();
  if (winner) {
    const title = winner.label || winner.type;
    io.to(code).emit("room:chat", {
      system: true,
      kind: "nowPlaying",
      ...nowPlayingMedia(winner),
      title,
      nowPlayingReason: "vote",
      text: `Oylama bitti: simdi ${title} oynatiliyor`,
      ts: Date.now(),
    });
  }
}

// Oda esitleme bekcisi: (1) video, bilinen suresine gore bitmis olmasi
// gerekiyorsa liderin telefonunu BEKLEMEDEN herkeste ayni anda bitirir
// (oylama herkese ayni anda acilir); (2) tek bir kisinin uzun suren
// "yukleniyor" durumu odayi en fazla BUFFER_FREEZE_MAX_MS dondurur.
const SOLO_ROOM_GRACE_MS = 30_000;
const END_GRACE_SECONDS = 1.5;
const AUTO_END_DEDUPE_MS = 6000;
const BUFFER_FREEZE_MAX_MS = 10_000;
const lastAutoEndAt = new Map<string, number>();
const autoEndedUrl = new Map<string, string>();

// Secme ekraninda gosterilen platform onerileri: oynayan YouTube videosunun
// ilgili videolari. Video degistikce yenilenir; video bitip kaynak bosalinca
// son oneriler KALIR (secme ekrani bos kalmasin).
const MAX_SUGGESTIONS = 12;
async function refreshSuggestions(room: Room): Promise<void> {
  const src = room.playback.source;
  if (!src || room.suggestionsFor === src.url) return;
  room.suggestionsFor = src.url;
  try {
    // YouTube disi platformlarda (Prime vb.) herkes KENDI hesabiyla gordugu
    // icerikleri kendi telefonunda gorur (bkz. mobile utils/myRelated.ts).
    // Sunucudan gelen bu liste, o platforma giris yapmamis kisiler icindir:
    // ayni adla YouTube aramasi. Ad yoksa/sonuc yoksa onceki oneriler kalir.
    // Secme ekrani HIC bos kalmasin: ilgili video bulunamazsa (ya da kaynak
    // YouTube degilse) videonun adiyla YouTube'da arama yapilir.
    let related = src.type === "youtube" ? await getRelatedVideos(src.url) : [];
    if (related.length === 0 && src.label) related = await searchVideos(src.label);
    if (related.length === 0) return;
    const fresh = getRoom(room.code);
    if (!fresh || fresh.suggestionsFor !== src.url) return;
    const played = playedYoutubeIdsInRoom(fresh);
    fresh.suggestions = related
      .filter((v) => !played.has(v.videoId))
      .slice(0, MAX_SUGGESTIONS)
      .map((v) => ({
        type: "youtube" as const,
        url: v.videoId,
        label: v.title || "YouTube Videosu",
        ...(v.durationSeconds ? { durationSeconds: v.durationSeconds } : {}),
      }));
    broadcastRoom(room.code);
  } catch (err) {
    console.error("[oneriler] hata", room.code, err);
  }
}

/** Video bitince, video oynarken toplanan SURESIZ oylamayi sonuclandirir:
 * en cok oy alan hemen oynar, digerleri siraya girer. Oneri yoksa false. */
function resolveUntimedPollOnEnd(room: Room, roomCode: string): boolean {
  if (!room.poll) return false;
  const winner = resolvePoll(room);
  if (!winner) return false;
  broadcastRoom(roomCode);
  broadcastRoomsList();
  const title = winner.label || winner.type;
  io.to(roomCode).emit("room:chat", {
    system: true,
    kind: "nowPlaying",
    ...nowPlayingMedia(winner),
    title,
    nowPlayingReason: "vote",
    text: `Simdi ${title} oynatiliyor`,
    ts: Date.now(),
  });
  return true;
}

async function roomSyncTick(now = Date.now()): Promise<void> {
  for (const room of allRooms()) {
    const code = room.code;
    try {
      if (expireStaleBuffering(room, BUFFER_FREEZE_MAX_MS, now)) broadcastRoom(code);
      void refreshSuggestions(room);
      // Geri sayimi BASLAMIS oylama varken bekle; suresiz (video oynarken
      // toplanan) oylama video bitisinin algilanmasini engellemez.
      if (isTimedVoteMode(room) && room.poll && room.poll.deadlineMs != null) continue;
      const url = room.playback.source?.url ?? null;
      if (!playbackShouldHaveEnded(room, END_GRACE_SECONDS, now)) {
        // Baska videoya gecildi ya da geri sarildi: "bitirildi" isaretini sil.
        if (autoEndedUrl.has(code) && (autoEndedUrl.get(code) !== url || !playbackShouldHaveEnded(room, -3, now))) {
          autoEndedUrl.delete(code);
        }
        continue;
      }
      // Ayni videoyu ikinci kez bitirme (or. oylama sonucsuz kaldiysa tekrar tekrar oylama acilmasin).
      if (autoEndedUrl.get(code) === url) continue;
      if (now - (lastAutoEndAt.get(code) ?? 0) < AUTO_END_DEDUPE_MS) continue;
      lastAutoEndAt.set(code, now);
      if (url) autoEndedUrl.set(code, url);
      room.endedUrl = url;
      await advancePastCurrentVideo(room, code, true);
    } catch (err) {
      console.error("[roomSync] hata", code, err);
    }
  }
  for (const code of Array.from(lastAutoEndAt.keys())) {
    if (!getRoom(code)) {
      lastAutoEndAt.delete(code);
      autoEndedUrl.delete(code);
    }
  }
}
setInterval(() => void roomSyncTick(), 1000).unref();

/** Video "bittiginde" yapilmasi gereken TEK ortak mantik - bu, DOGAL bitisten
 * (bkz. "playback:ended") YA DA yeterli "Atla" oyu toplanmasindan (bkz.
 * "room:voteSkipAdult") GELEBILIR, ikisi de AYNI sekilde islenir. Playback
 * moduna gore sıradaki videoya/oylamaya geciyor - "Liderin Secimi" modunda
 * hicbir sey yapmiyor (sadece host video secebilir). */
// waitForChoice: video DOGAL bittiyse true ("Akis Durmaz"da secme ekrani
// 10 sn acilir); "Atla" oyuyla gecildiyse false (beklemeden gecilir).
async function advancePastCurrentVideo(room: Room, roomCode: string, waitForChoice = false): Promise<void> {
  // "Lider" modunda sunucu kendiliginden video DEGISTIRMEZ: yalnizca videonun
  // bittigi herkese bildirilir (secme ekrani acilir, lider secer).
  if (isTimedVoteMode(room)) {
    if (room.poll && room.poll.deadlineMs != null) return;
    // Video oynarken oneri toplandiysa: simdi 10 sn'lik geri sayim baslar,
    // sure bitince en cok oy alan oynar (bkz. resolvePollAndBroadcast).
    if (room.poll && room.poll.proposals.length > 0) {
      startPollCountdown(room);
      clearPollTimer(roomCode);
      pollTimers.set(roomCode, setTimeout(() => resolvePollAndBroadcast(roomCode), POLL_DURATION_MS));
      broadcastRoom(roomCode);
      return;
    }
    const queued = advanceQueue(room);
    if (queued) {
      broadcastRoom(roomCode);
      broadcastRoomsList();
      const title = queued.label || queued.type;
      io.to(roomCode).emit("room:chat", {
        system: true,
        kind: "nowPlaying",
        ...nowPlayingMedia(queued),
        title,
        nowPlayingReason: "queue",
        text: `Simdi ${title} oynatiliyor`,
        ts: Date.now(),
      });
      return;
    }
    startVideoEndedPoll(room);
    pollTimers.set(roomCode, setTimeout(() => resolvePollAndBroadcast(roomCode), POLL_DURATION_MS));
    broadcastRoom(roomCode);
  } else if (room.playbackMode === "playOnly") {
    // Video oynarken secilen videolar oy sayilir: en cok oy alan oynar.
    if (resolveUntimedPollOnEnd(room, roomCode)) return;
    const next = advanceQueue(room);
    if (next) {
      broadcastRoom(roomCode);
      broadcastRoomsList();
      const title = next.label || next.type;
      io.to(roomCode).emit("room:chat", {
        system: true,
        kind: "nowPlaying",
        ...nowPlayingMedia(next),
        title,
        nowPlayingReason: "queue",
        text: `Simdi ${title} oynatiliyor`,
        ts: Date.now(),
      });
      return;
    }
    // Sirada video yoksa oy cogunlugu (ya da dogal bitis) BOSA GITMESIN -
    // oynayan videoyu dogrudan bitirip "Henuz bir medya secilmedi"
    // durumuna dusuruyoruz (bkz. RoomScreen.tsx skipToNext'teki ayni
    // mantik, "Liderin Secimi" modunda).
    if (room.playback.source) {
      endCurrentVideo(room);
      broadcastRoom(roomCode);
    }
  } else if (room.playbackMode === "autoplay") {
    // "Haydi Oylayalim" ile AYNI oneri/oy mekanizmasi (bkz. "room:proposeSource")
    // ama SURESIZ: video oynarken biri oneride bulunduysa (room.poll dolu)
    // burada - video DOGAL bittigi an - hemen sonuclandiriyoruz, kaybeden
    // oneriler de "vote" modundaki gibi siraya giriyor (asagidaki
    // advanceQueue). Kimse hic oneri vermediyse (ne poll ne kuyruk var)
    // eski otomatik "ilgili YouTube videosu" davranisina duser - akis boylece
    // HICBIR ZAMAN bir "oylama bekleniyor" ekraniyla durmaz.
    if (resolveUntimedPollOnEnd(room, roomCode)) return;
    const queuedNext = advanceQueue(room);
    if (queuedNext) {
      broadcastRoom(roomCode);
      broadcastRoomsList();
      const title = queuedNext.label || queuedNext.type;
      io.to(roomCode).emit("room:chat", {
        system: true,
        kind: "nowPlaying",
        ...nowPlayingMedia(queuedNext),
        title,
        nowPlayingReason: "queue",
        text: `Simdi ${title} oynatiliyor`,
        ts: Date.now(),
      });
      return;
    }
    // Kullanici (son karar): secili video yoksa HICBIR durumda video
    // kendiliginden baslamaz - ne video dogal bitince ne de "siradaki"
    // oyuyla atlaninca. Video durur, "bitti" olur ve secme ekrani acilir;
    // biri secince HEMEN oynar (bkz. "room:proposeSource").
    if (!room.playback.source) return;
    endCurrentVideo(room);
    broadcastRoom(roomCode);
  }
}

/** "Akis Durmaz"da video bittikten sonraki 10 sn'lik secme suresi doldu. */
async function autoplayWaitOver(roomCode: string, endedUrl: string): Promise<void> {
  clearPollTimer(roomCode);
  const room = getRoom(roomCode);
  if (!room || room.playbackMode !== "autoplay" || room.playback.source?.url !== endedUrl) return;
  try {
    // Bu arada biri sectiyse o oynar; secmediyse otomatik oneriye gecilir.
    if (room.poll && room.poll.proposals.length > 0) {
      resolveUntimedPollOnEnd(room, roomCode);
      return;
    }
    room.poll = null;
    await advancePastCurrentVideo(room, roomCode, false);
  } catch (err) {
    console.error("[autoplayWait] hata", roomCode, err);
  }
}

// Genel istek sinirindan muaf, dogasi geregi cok sik gelen olaylar.
const GENERAL_LIMIT_EXEMPT = new Set(["voice:signal", "voice:level", "ping:rtt", "disconnect", "chat:typing", "dm:typing", "group:typing"]);

/** Basit sabit-pencereli rate limit: ayni socket'in ayni event'i pencere
 * basina belirli sayidan fazla gondermesini engeller (spam/abuse koruma -
 * roadmap AŞAMA 10 Socket.io guvenlik checklist). */
function makeRateLimiter() {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return function allow(key: string, max: number, windowMs: number): boolean {
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (entry.count >= max) return false;
    entry.count += 1;
    return true;
  };
}

// Son guvenlik agi: bir yerde yakalanmamis bir hata olursa sunucu KAPANMASIN
// (kapanirsa tum odalar ve aramalar duser) - hata kaydedilip devam edilir.
process.on("unhandledRejection", (reason) => {
  console.error("[sunucu] yakalanmamis promise hatasi:", reason);
});
process.on("uncaughtException", (err) => {
  console.error("[sunucu] yakalanmamis hata:", err);
});

io.on("connection", (socket: Socket) => {
  let currentRoomCode: string | null = null;
  // Bu socket su an hangi odanin SESLI SOHBETINE bagli (bkz. "voice:join").
  let myVoiceRoom: string | null = null;
  let myUserId: string | null = null;
  let myName = "Misafir";
  let myDb: ReturnType<typeof clientForUser> | null = null;
  let myCountry: string | null = null;
  let myCity: string | null = null;
  let myHideLocation = true;
  // GUVENLI VARSAYILAN: baglanti acilir acilmaz (identify/profil sorgusu
  // HENUZ sonuclanmadan) biri "rooms:list" ya da "user:activeRoom"
  // cagirirsa, bu kisa pencerede +18 icerigi SIZDIRMAMAK icin "gizli"
  // kabul ediyoruz - gercek tercih yuklenince (asagida) dogru degere
  // duzeltilir. Eskiden false (yani "gizleme") ile basliyordu, bu da
  // tam bu pencerede +18'i gizlemis bir kullaniciya bile icerik
  // sizdirabiliyordu (fail-open). "false" DEGIL, hesabi olmayan/henuz
  // giris yapmamis misafirler icin de ayni guvenli varsayilan gecerli.
  let myHideAdultContent = true;
  let myLanguage = "tr";
  const allow = makeRateLimiter();

  // GUVENLIK AGI: bu baglantidaki TUM olay isleyicileri buradan gecer.
  // 1) Bozuk/eksik bir istek (orn. veri hic gonderilmeden cagirmak, "ack"
  //    yerine fonksiyon olmayan bir sey yollamak) isleyicide hata firlatirsa
  //    eskiden TUM sunucu cokuyordu (giris yapmamis biri bile yapabiliyordu).
  //    Artik hata burada yakalanir, sadece o istek basarisiz olur.
  // 2) Odadan atilan (ya da odasi kapanan) kisinin baglantisi hala o odayi
  //    "icinde" saniyordu; atilan kisi yazmaya devam edebiliyordu. Her
  //    istekten once uyelik kontrol edilir, uye degilse oda baglantisi ve
  //    sesli sohbet uyeligi dusurulur.
  const rawOn = socket.on.bind(socket) as (event: string, handler: (...args: any[]) => any) => Socket;
  (socket as any).on = (event: string, handler: (...args: any[]) => any) =>
    rawOn(event, (...args: any[]) => {
      const last = args[args.length - 1];
      const fail = () => {
        if (typeof last !== "function") return;
        try {
          last({ ok: false, error: "Gecersiz istek." });
        } catch {
          // istemci cevabi alamadi - yapacak bir sey yok
        }
      };
      // 3) GENEL SINIR: kendi siniri olmayan olaylar dahil, bir baglanti 10
      //    saniyede en fazla 400 istek atabilir (normal kullanimin cok
      //    ustunde). Canli ses / esitleme olaylari (cok sik gelir) haric.
      if (!GENERAL_LIMIT_EXEMPT.has(event) && !event.startsWith("playback:") && !allow("*genel", 400, 10_000)) {
        fail();
        return;
      }
      try {
        if (currentRoomCode && !getRoom(currentRoomCode)?.participants.has(socket.id)) {
          socket.leave(currentRoomCode);
          currentRoomCode = null;
          voiceLeave();
        }
        const result = handler(...args);
        if (result && typeof result.then === "function") {
          result.catch((err: unknown) => {
            console.error(`[socket] "${event}" isleyicisinde hata:`, err);
            fail();
          });
        }
      } catch (err) {
        console.error(`[socket] "${event}" isleyicisinde hata:`, err);
        fail();
      }
    });

  // Giris yapmamis (anonim) bir istemci de Discover'da "acik" odalari
  // gorebilmeli - bu yuzden HERKES (identify olsun olmasin) buraya kaydedilir.
  connectionMeta.set(socket.id, { userId: null, country: null, city: null, db: null, hideAdultContent: true, language: myLanguage });

  // Sesli arama ekranindaki "Baglanti kalitesi" gostergesi icin - istemci
  // bunu periyodik gonderip donus suresini (RTT) olcer, sunucu sadece
  // o anki zaman damgasini geri yollar.
  socket.on("ping:rtt", (ack) => {
    ack?.(Date.now());
  });

  // "Yakindakiler" icin telefonun GPS konumu (bkz. mobile
  // utils/nearbyLocation.ts) - sadece hafizada, sadece 150 km mesafe
  // hesabinda kullanilir, kimseye gonderilmez. null = konum kapandi.
  socket.on("discover:location", async (data: { lat: number | null; lng: number | null }, ack) => {
    if (!allow("discover:location", 20, 60_000)) return ack?.({ ok: false });
    const lat = data?.lat ?? null;
    const lng = data?.lng ?? null;
    if (lat === null || lng === null) setSocketGps(socket.id, null);
    else if (isFiniteNumber(lat, -90, 90) && isFiniteNumber(lng, -180, 180)) setSocketGps(socket.id, { lat, lng });
    else return ack?.({ ok: false });
    ack?.({ ok: true });
    // Bir odadaysam baskalarinin "Yakindakiler"i de degisebilir.
    if (currentRoomCode) broadcastRoomsList();
    else await broadcastRoomsListTo(socket.id);
  });

  socket.on("rooms:list", async (_data, ack) => {
    const friendIds = myUserId && myDb ? new Set((await listFriends(myDb, myUserId)).map((f) => f.userId)) : new Set<string>();
    ack?.(
      listPublicRooms({
        userId: myUserId,
        country: myCountry,
        city: myCity,
        gps: getSocketGps(socket.id),
        friendIds,
        hideAdultContent: myHideAdultContent,
        invitedCodes: invitedCodesFor(myUserId),
      })
    );
  });

  // Ozelden mesajlasma / arkadaslik icin: kullanici Supabase access token'ini
  // gonderir, sunucu bunu DOGRULAR ve GERCEK kullanici id'sini kendisi
  // belirler. Client'in "ben buyum" dedigi bir id ASLA kabul edilmez -
  // aksi halde biri baskasinin id'sini bilerek onun DM'lerini/arkadaslik
  // isteklerini yonetebilirdi (roadmap AŞAMA 4, IDOR).
  // Kullanicinin oda sohbetine yazdigi mesaji yayinlar ve sikayet kaniti
  // icin kopyasini saklar (bkz. rememberRoomMessage).
  // Odada gorunecek isim: giris yapmis kullanicida HER ZAMAN profildeki isim.
  // Uygulamanin gonderdigi isim ("Misafir" varsayilani olabilir) yalnizca
  // profil ismi yoksa kullanilir.
  function roomDisplayName(clientName: unknown, fallback: string): string {
    const sent = typeof clientName === "string" ? clientName.trim() : "";
    if (myUserId && myName && myName !== "Misafir" && myName !== "Kullanici") return myName;
    return sent || myName || fallback;
  }
  function emitRoomUserChat(code: string, payload: Record<string, any>): void {
    // Gonderenin hesabi da eklenir: baglanti kopup yeniden kurulunca socket.id
    // degisir; uygulama kendi eski mesajlarini bu bilgiyle tanir (yoksa kendi
    // mesajin karsi tarafin mesaji gibi solda gorunuyordu).
    if (myUserId && payload.fromUserId === undefined) payload.fromUserId = myUserId;
    rememberRoomMessage(code, myUserId, payload);
    io.to(code).emit("room:chat", payload);
  }

  // Aramalarda kullanilacak aktarma (TURN) sunuculari. Sunucunun ayar
  // dosyasinda TURN_URLS tanimliysa onlar verilir; degilse null doner ve
  // uygulama kendi icindeki ucretsiz ortak sunuculara duser (zor aglarda
  // baglanmayabilir). Iki kimlik yolu desteklenir:
  //   * TURN_SECRET  : sureli (12 saat) tek kullanimlik kimlik uretilir -
  //                    kendi coturn sunucusu ("use-auth-secret") icin.
  //   * TURN_USERNAME + TURN_CREDENTIAL : saglayicinin verdigi sabit kimlik.
  socket.on("ice:config", (_payload: unknown, ack) => {
    const reply = typeof _payload === "function" ? (_payload as (r: unknown) => void) : ack;
    const urls = (process.env.TURN_URLS || "").split(",").map((u) => u.trim()).filter(Boolean);
    if (urls.length === 0) return reply?.({ ok: true, iceServers: null });
    let username = process.env.TURN_USERNAME || "";
    let credential = process.env.TURN_CREDENTIAL || "";
    const secret = process.env.TURN_SECRET || "";
    if (secret) {
      username = `${Math.floor(Date.now() / 1000) + 12 * 60 * 60}:${myUserId || "luna"}`;
      credential = createHmac("sha1", secret).update(username).digest("base64");
    }
    if (!username || !credential) return reply?.({ ok: true, iceServers: null });
    reply?.({
      ok: true,
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls, username, credential },
      ],
    });
  });

  socket.on("user:identify", async ({ accessToken }: { accessToken: string }, ack) => {
    if (!accessToken) return ack?.({ ok: false, error: "accessToken gerekli." });
    const user = await verifyAccessToken(accessToken);
    if (!user) return ack?.({ ok: false, error: "Gecersiz oturum." });

    // Yonetici tarafindan uzaklastirilan hesap iceri alinmaz (bkz. 0072).
    const candidateDb = clientForUser(accessToken);
    const ban = await getBanState(candidateDb, user.id).catch(() => ({ banned: false, reason: null }));
    if (ban.banned) return ack?.({ ok: false, banned: true, reason: ban.reason, error: "Hesabin uzaklastirildi." });

    // Ayni baglanti baska bir hesaba gecerse eski hesabin odasindan cik.
    if (myUserId && myUserId !== user.id) {
      socket.leave(userRoom(myUserId));
      removeOnlineBySocket(socket.id);
    }
    myUserId = user.id;
    myDb = candidateDb;
    rememberClientOwner(myDb, myUserId);
    // Isim PROFILDEN okunur. Eskiden her giriste e-postanin bas kismi isim
    // olarak profile YAZILIYORDU: kullanicinin sectigi isim siliniyor ve
    // e-posta adresinin bir parcasi herkese gorunuyordu.
    myName = (await getProfileName(myDb, myUserId).catch(() => null)) || "Kullanici";
    connectionMeta.set(socket.id, { userId: myUserId, country: myCountry, city: myCity, db: myDb, hideAdultContent: myHideAdultContent, language: myLanguage, autoTranslate: connectionMeta.get(socket.id)?.autoTranslate });
    setOnline(myUserId, socket.id);
    // Ayni hesabin tum cihazlari ayni odada: mesajlar hepsine ulasir.
    socket.join(userRoom(myUserId));
    ack?.({ ok: true, userId: myUserId, name: myName });

    // Kayitli "Yetiskin Icerigini Gizle" tercihini yukle - kritik degil,
    // basarisiz olursa/gecikirse akisi bloklamaz (ulke tespiti gibi).
    myDb
      .from("profiles")
      .select("hide_adult_content")
      .eq("id", myUserId)
      .maybeSingle()
      .then(
        ({ data }) => {
          myHideAdultContent = data?.hide_adult_content === true;
          const meta = connectionMeta.get(socket.id);
          if (meta) meta.hideAdultContent = myHideAdultContent;
        },
        () => {}
      );

    // Ulke bilgisi kritik degil - basarisiz olursa/gecikirse akisi bloklamaz.
    const ip = clientIpFromHandshake(socket.handshake);
    console.log(
      "[ULKE-TESPIT] GEÇİCİ TEŞHİS - cf-connecting-ip:",
      socket.handshake.headers["cf-connecting-ip"],
      "| x-forwarded-for:",
      socket.handshake.headers["x-forwarded-for"],
      "| handshake.address:",
      socket.handshake.address,
      "| kullanilan ip:",
      ip
    );
    ensureCountry(myDb, myUserId, ip, lookupCountry)
      .then((country) => {
        console.log("[ULKE-TESPIT] GEÇİCİ TEŞHİS - sonuc:", country, "(userId:", myUserId, ")");
        myCountry = country;
        const meta = connectionMeta.get(socket.id);
        if (meta) meta.country = country;
      })
      .catch((err) => {
        console.log("[ULKE-TESPIT] GEÇİCİ TEŞHİS - HATA:", err);
      });

    // Kayitli "Konumu Gizle" tercihini yukle - SADECE kapaliysa (paylasmayi
    // sectiyse) il tespiti (ensureCity) calistirilir, aciksa (varsayilan) il
    // hic sorgulanmaz - "Yakindakiler" bu kullaniciyi hic yakalayamaz.
    myDb
      .from("profiles")
      .select("hide_location")
      .eq("id", myUserId)
      .maybeSingle()
      .then(async ({ data: hideRow }) => {
        myHideLocation = hideRow?.hide_location !== false; // varsayilan: gizli
        if (myHideLocation) return;
        // Il ozel bir alan - sahibi get_my_private_settings ile okur (0069).
        const data = await getMyPrivateSettings(myDb!, myUserId!).catch(() => null);
        if (data?.city) {
          myCity = data.city;
          const meta = connectionMeta.get(socket.id);
          if (meta) meta.city = myCity;
          return;
        }
        ensureCity(myDb!, myUserId!, ip, lookupCity)
          .then((city) => {
            myCity = city;
            const meta = connectionMeta.get(socket.id);
            if (meta) meta.city = city;
          })
          .catch(() => {});
      }, () => {});
  });

  function requireAuth(ack?: (res: any) => void): boolean {
    if (!myUserId || !myDb) {
      ack?.({ ok: false, error: "Once giris yapmalisin." });
      return false;
    }
    return true;
  }

  // Ayarlar ekranindaki "Yetiskin Icerigini Gizle" - GERCEK deger hem
  // kaydediliyor hem de bu baglantinin Discover listesini ANINDA
  // kisisellestirmek icin bellekte guncelleniyor (bkz. broadcastRoomsList).
  // Oda ayarlarindaki kisisel "Sohbeti otomatik cevir" anahtari - misafir
  // dahil herkes KENDISI icin acip kapatir (bkz. "chat:send").
  socket.on("room:myAutoTranslate", ({ enabled }: { enabled: boolean }, ack) => {
    if (!isBoolean(enabled)) return ack?.({ ok: false });
    const meta = connectionMeta.get(socket.id);
    if (meta) meta.autoTranslate = enabled;
    ack?.({ ok: true });
  });

  socket.on("profile:hideAdultContent", async ({ enabled }: { enabled: boolean }, ack) => {
    if (!requireAuth(ack) || !isBoolean(enabled)) return ack?.({ ok: false });
    myHideAdultContent = enabled;
    const meta = connectionMeta.get(socket.id);
    if (meta) meta.hideAdultContent = enabled;
    await myDb!.from("profiles").update({ hide_adult_content: enabled }).eq("id", myUserId);
    ack?.({ ok: true });
    broadcastRoomsList();
  });

  // Ayarlar ekranindaki "Konumu Gizle" - GERCEK deger hem kaydediliyor hem
  // bu baglantinin "Yakindakiler" eslesmesini ANINDA guncelliyor. Kapatilirsa
  // (paylasmayi SECERSE) il hemen tespit edilir; acilirsa (gizlerse) bilinen
  // il DE siliniyor - "gizle" dedikten sonra eski ilin DB'de kalmasi mantiksiz.
  socket.on("profile:hideLocation", async ({ enabled }: { enabled: boolean }, ack) => {
    if (!requireAuth(ack) || !isBoolean(enabled)) return ack?.({ ok: false });
    myHideLocation = enabled;
    if (enabled) {
      myCity = null;
      const meta = connectionMeta.get(socket.id);
      if (meta) meta.city = null;
      await myDb!.from("profiles").update({ hide_location: true, city: null }).eq("id", myUserId);
    } else {
      await myDb!.from("profiles").update({ hide_location: false }).eq("id", myUserId);
      const ip = clientIpFromHandshake(socket.handshake);
      ensureCity(myDb!, myUserId!, ip, lookupCity)
        .then((city) => {
          myCity = city;
          const meta = connectionMeta.get(socket.id);
          if (meta) meta.city = city;
        })
        .catch(() => {});
    }
    ack?.({ ok: true });
  });

  // Uygulamanin su anki dili - "Chat Mesajlarini Otomatik Cevir" acik bir
  // odada bir mesaji HANGI dillere cevirecegimizi bulmak icin (bkz.
  // "chat:send"). Giris yapmamis MISAFIRLER de chat'e yazip okudugu icin
  // requireAuth YOK - herkes bildirebilir. Client bunu App.tsx acilisinda
  // ve Ayarlar'da dil degistirince gonderir (bkz. mobile/src/i18n/index.ts).
  socket.on("profile:language", ({ lang }: { lang: string }) => {
    if (!isNonEmptyString(lang, 10)) return;
    myLanguage = lang;
    const meta = connectionMeta.get(socket.id);
    if (meta) meta.language = lang;
  });

  socket.on("friend:status", async ({ withUserId }: { withUserId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(withUserId, 200)) return ack?.({ ok: false });
    ack?.({ ok: true, status: await getFriendStatus(myDb!, withUserId) });
  });

  // Bir katilimcinin avatarina basildiginda profilini acmak icin - isim,
  // handle, avatar, bio ve ulke herkese acik bilgiler (profiles_select_all).
  socket.on("user:profile", async ({ userId }: { userId: string }, ack) => {
    if (!isNonEmptyString(userId, 200)) return ack?.({ ok: false, error: "Gecersiz kullanici." });
    const db = myDb || publicReadClient();
    if (!db) return ack?.({ ok: false, error: "Sunucu yapilandirilmamis." });
    const profile = await getPublicProfile(db, userId);
    if (!profile) return ack?.({ ok: false, error: "Kullanici bulunamadi." });
    // Gercek cevrimici durumu - getSocketIdForUser dolu donerse o kullanici
    // su an bagli bir socket'e sahip demektir (bkz. dm.ts online Map'i).
    // Sahibi profilinde "cevrimici durumunu" gizlediyse (statVisibility.
    // onlineStatus=false) baskalarina HER ZAMAN cevrimdisi gorunur - eskiden
    // gizleme sadece ekranda yapiliyordu, gercek bilgi yine gonderiliyordu.
    const hidesOnline = userId !== myUserId && profile.statVisibility?.onlineStatus === false;
    ack?.({ ok: true, profile: { ...profile, isOnline: !hidesOnline && Boolean(getSocketIdForUser(userId)) } });
  });

  // Profildeki GERCEK "LUNA Suresi / En Uzun Oturum / En Buyuk Odaniz /
  // Gunluk Saatler" - supabase/migrations/0003_profile_stats_and_history.sql
  // icindeki get_user_activity_stats RPC'si room_events'i hesaplayarak
  // bu dort degeri dondurur (herkese acik - profil sayfasinda gosteriliyor).
  // "days" ARTIK VERILMIYOR (bkz. 0024_activity_stats_full_history.sql) -
  // kullanici "girdigim her gun gozukmeli" dedi, "daily" artik hesabin
  // TUM gecmisindeki gercek oturum gunlerini donduruyor.
  socket.on("user:activityStats", async ({ userId }: { userId: string }, ack) => {
    if (!isNonEmptyString(userId, 200)) return ack?.({ ok: false, error: "Gecersiz kullanici." });
    const db = myDb || publicReadClient();
    if (!db) return ack?.({ ok: false, error: "Sunucu yapilandirilmamis." });
    const { data, error } = await db.rpc("get_user_activity_stats", { target: userId });
    if (error || !data || !data[0]) return ack?.({ ok: false, error: "Istatistikler alinamadi." });
    const row = data[0];
    ack?.({
      ok: true,
      stats: {
        totalHours: Number(row.total_hours) || 0,
        longestSessionHours: Number(row.longest_session_hours) || 0,
        biggestRoom: Number(row.biggest_room) || 0,
        daily: row.daily || {},
      },
    });
  });

  // Gercek arkadas SAYISI - get_friend_count RPC'si RLS'i (friendships_
  // select_involved sadece kendi iliskini gormene izin verir) guvenli bir
  // sekilde bypass eder, sadece SAYI doner, listeyi degil.
  socket.on("user:friendCount", async ({ userId }: { userId: string }, ack) => {
    if (!isNonEmptyString(userId, 200)) return ack?.({ ok: false, error: "Gecersiz kullanici." });
    const db = myDb || publicReadClient();
    if (!db) return ack?.({ ok: false, error: "Sunucu yapilandirilmamis." });
    const { data, error } = await db.rpc("get_friend_count", { target: userId });
    if (error) return ack?.({ ok: false, error: "Sayi alinamadi." });
    ack?.({ ok: true, count: Number(data) || 0 });
  });

  // Ayarlar > "İstatistikler" ekranindaki "Platformlar" halka grafigi -
  // supabase/migrations/0025_user_platform_stats.sql icindeki
  // get_user_platform_stats RPC'si saat bazinda platform dagilimini dondurur
  // (herkese acik - sadece SAYI/saat, oda icerigi degil).
  socket.on("user:platformStats", async ({ userId }: { userId: string }, ack) => {
    if (!isNonEmptyString(userId, 200)) return ack?.({ ok: false, error: "Gecersiz kullanici." });
    const db = myDb || publicReadClient();
    if (!db) return ack?.({ ok: false, error: "Sunucu yapilandirilmamis." });
    const { data, error } = await db.rpc("get_user_platform_stats", { target: userId });
    if (error) return ack?.({ ok: false, error: "Platform istatistikleri alinamadi." });
    ack?.({
      ok: true,
      platforms: (data || []).map((row: any) => ({ platform: row.platform as string, hours: Number(row.hours) || 0 })),
    });
  });

  // Profildeki GERCEK "Galeri"/"Videolar" - get_user_room_history RPC'si
  // target KENDISI degilse, SADECE target'in profilinde galeri/video
  // gorunurlugu aciksa veri dondurur (gizlilik "goz" ikonuyla gercekten
  // kontrol edilebiliyor artik).
  socket.on("user:roomHistory", async ({ userId }: { userId: string }, ack) => {
    if (!isNonEmptyString(userId, 200)) return ack?.({ ok: false, error: "Gecersiz kullanici." });
    const db = myDb || publicReadClient();
    if (!db) return ack?.({ ok: false, error: "Sunucu yapilandirilmamis." });
    const { data, error } = await db.rpc("get_user_room_history", { target: userId, max_rows: 12 });
    if (error) return ack?.({ ok: false, error: "Gecmis alinamadi." });
    ack?.({
      ok: true,
      history: (data || []).map((row: any) => ({
        eventId: row.event_id,
        roomCode: row.room_code,
        mediaLabel: row.media_label,
        mediaCoverUrl: row.media_cover_url,
        mediaType: row.media_type,
        mediaUrl: row.media_url,
        participantCount: row.participant_count || 0,
        createdAt: new Date(row.created_at).getTime(),
        visibility: row.visibility || "public",
      })),
    });
  });

  // "Begenilenler" sekmesi - kullanicinin KENDI gecmisinden kalp ikonuyla
  // isaretledigi altkume (bkz. 0008_video_likes_and_best.sql).
  socket.on("user:likedHistory", async ({ userId }: { userId: string }, ack) => {
    if (!isNonEmptyString(userId, 200)) return ack?.({ ok: false, error: "Gecersiz kullanici." });
    const db = myDb || publicReadClient();
    if (!db) return ack?.({ ok: false, error: "Sunucu yapilandirilmamis." });
    const { data, error } = await db.rpc("get_user_liked_history", { target: userId, max_rows: 12 });
    if (error) return ack?.({ ok: false, error: "Begenilenler alinamadi." });
    ack?.({
      ok: true,
      history: (data || []).map((row: any) => ({
        eventId: row.event_id,
        roomCode: row.room_code,
        mediaLabel: row.media_label,
        mediaCoverUrl: row.media_cover_url,
        mediaType: row.media_type,
        mediaUrl: row.media_url,
        participantCount: row.participant_count || 0,
        createdAt: new Date(row.created_at).getTime(),
        visibility: row.visibility || "public",
      })),
    });
  });

  // Profildeki Gecmis/Begenilenler kartlarinin "..." menusu - kaydin KENDI
  // gorunurlugunu degistirme ve kaldirma (bkz. 0059_history_item_visibility.sql).
  // Fonksiyonlar auth.uid() ile sadece kaydin sahibine izin veriyor.
  socket.on(
    "user:historyItemVisibility",
    async ({ list, eventId, visibility }: { list: "history" | "liked"; eventId: string; visibility: string }, ack) => {
      if (!requireAuth(ack)) return;
      if (!isNonEmptyString(eventId, 200) || !["public", "private", "friends"].includes(visibility))
        return ack?.({ ok: false, error: "Gecersiz istek." });
      const fn = list === "liked" ? "set_liked_item_visibility" : "set_history_item_visibility";
      const { data, error } = await myDb!.rpc(fn, { event: eventId, new_visibility: visibility });
      if (error || !data) return ack?.({ ok: false, error: "Gorunurluk degistirilemedi." });
      ack?.({ ok: true });
    }
  );

  socket.on("user:historyItemRemove", async ({ list, eventId }: { list: "history" | "liked"; eventId: string }, ack) => {
    if (!requireAuth(ack)) return;
    if (!isNonEmptyString(eventId, 200)) return ack?.({ ok: false, error: "Gecersiz istek." });
    if (list === "liked") {
      const { error } = await myDb!.from("room_event_likes").delete().eq("event_id", eventId).eq("user_id", myUserId);
      if (error) return ack?.({ ok: false, error: "Kaldirilamadi." });
      return ack?.({ ok: true });
    }
    const { data, error } = await myDb!.rpc("hide_history_item", { event: eventId });
    if (error || !data) return ack?.({ ok: false, error: "Kaldirilamadi." });
    ack?.({ ok: true });
  });

  // Oda icinde izlenen videoyu "begen" - su an oynatilan medyanin GUNCEL
  // bilgisiyle yeni bir "like" olayi olusturup begeniyi ona bagliyor (bkz.
  // logLikeEvent aciklamasi). Geri donen eventId, "room:unlike" ile geri
  // almak icin istemcide tutulur.
  socket.on("room:like", async (data: { source?: { type?: unknown; url?: unknown; coverUrl?: unknown } } | undefined, ack) => {
    if (!requireAuth(ack)) return;
    if (!currentRoomCode) return ack?.({ ok: false, error: "Bir odada degilsin." });
    const room = getRoom(currentRoomCode);
    if (!room) return ack?.({ ok: false, error: "Bir odada degilsin." });
    // Sohbetteki video kartinin kalbi (kullanici): kart ESKI bir videoya aitse
    // o video begenilir; kaynak verilmediyse su an oynatilan video.
    const asked = data?.source;
    const askedOk = !!asked && isNonEmptyString(asked.url, 2000) && isNonEmptyString(asked.type, 40);
    const current = room.playback.source;
    const isCurrent = !askedOk || (!!current && current.url === asked!.url);
    if (isCurrent && !current) return ack?.({ ok: false, error: "Su an oynatilan bir video yok." });
    const eventId = await logLikeEvent(myDb!, myUserId!, room.code, room.title, {
      participantCount: room.participants.size,
      coverUrl: isCurrent ? current!.coverUrl ?? null : isNonEmptyString(asked!.coverUrl, 2000) ? (asked!.coverUrl as string) : null,
      type: isCurrent ? current!.type : (asked!.type as MediaSource["type"]),
      url: isCurrent ? current!.url : (asked!.url as string),
    });
    if (!eventId) return ack?.({ ok: false, error: "Begenilemedi, tekrar dene." });
    const { error } = await myDb!.from("room_event_likes").insert({ event_id: eventId, user_id: myUserId });
    if (error) return ack?.({ ok: false, error: "Begenilemedi, tekrar dene." });
    // Kalp butonunun odadaki PAYLASIMLI begeni sayaci (bkz. rooms.ts
    // likeVideo) - DB kaydindan bagimsiz, sadece su anki videoya ozel.
    if (isCurrent) {
      likeVideo(room, socket.id);
      broadcastRoom(currentRoomCode!);
    }
    ack?.({ ok: true, eventId });
  });

  socket.on("room:unlike", async ({ eventId, other }: { eventId: string; other?: boolean }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(eventId, 200)) return ack?.({ ok: false });
    // RLS zaten "user_id = auth.uid()" ile sinirliyor - baskasinin begenisini
    // silemezsin, ekstra kontrole gerek yok.
    await myDb!.from("room_event_likes").delete().eq("event_id", eventId).eq("user_id", myUserId);
    // "other": begeni su an oynatilan videoya degil, eski bir karta aitti -
    // o zaman su anki videonun paylasimli sayaci degismez.
    if (currentRoomCode && !other) {
      const room = getRoom(currentRoomCode);
      if (room) {
        unlikeVideo(room, socket.id);
        broadcastRoom(currentRoomCode);
      }
    }
    ack?.({ ok: true });
  });

  socket.on("friends:list", async (_data, ack) => {
    if (!requireAuth(ack)) return;
    ack?.({
      ok: true,
      friends: await listFriends(myDb!, myUserId!),
      incoming: await listIncoming(myDb!, myUserId!),
      blocked: await listBlocked(myDb!, myUserId!),
      recentRoommates: recentRoommatesFor(myUserId!),
    });
  });

  socket.on("friend:request", async ({ toUserId }: { toUserId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(toUserId, 200)) return ack?.({ ok: false });
    if (!allow("friend:request", 20, 60_000)) return ack?.({ ok: false, error: "Cok fazla istek, biraz bekle." });
    // Karsi taraf bana ZATEN istek gondermisse ikinci bir istek acilmaz:
    // onun istegi kabul edilir, iki taraf hemen arkadas olur.
    if ((await getFriendStatus(myDb!, toUserId)) === "incoming") {
      await respondRequest(myDb!, toUserId, true);
      if ((await getFriendStatus(myDb!, toUserId)) === "friends") {
        ack?.({ ok: true, accepted: true });
        const peerSocketId = getSocketIdForUser(toUserId);
        if (peerSocketId) io.to(peerSocketId).emit("friend:accepted", { byUserId: myUserId, byName: myName });
        notifyIfOffline(myDb!, toUserId, Boolean(peerSocketId), "Arkadaşlık isteği kabul edildi", `${myName} arkadaşlık isteğini kabul etti`, "friendRequests").catch(() => {});
        // Benim acik ekranlarim da (profil, arkadaslar) guncellensin.
        io.to(userRoom(myUserId!)).emit("friend:accepted", { byUserId: toUserId, byName: "" });
        return;
      }
    }
    const ok = await sendRequest(myDb!, toUserId);
    ack?.({ ok });
    if (ok) {
      const peerSocketId = getSocketIdForUser(toUserId);
      if (peerSocketId) io.to(peerSocketId).emit("friend:incoming", { fromUserId: myUserId, fromName: myName });
      notifyIfOffline(myDb!, toUserId, Boolean(peerSocketId), "Yeni arkadaşlık isteği", `${myName} sana arkadaşlık isteği gönderdi`, "friendRequests").catch(() => {});
    }
  });

  socket.on("friend:cancel", async ({ toUserId }: { toUserId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(toUserId, 200)) return ack?.({ ok: false });
    await cancelRequest(myDb!, toUserId);
    ack?.({ ok: true });
    const peerSocketId = getSocketIdForUser(toUserId);
    if (peerSocketId) io.to(peerSocketId).emit("friend:cancelled", { byUserId: myUserId });
  });

  socket.on(
    "friend:respond",
    async ({ fromUserId, accept }: { fromUserId: string; accept: boolean }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(fromUserId, 200) || !isBoolean(accept)) return ack?.({ ok: false });
      await respondRequest(myDb!, fromUserId, accept);
      ack?.({ ok: true });
      // Istegi yanitladigim yer disindaki kendi acik ekranlarim da (ustteki
      // serit, profilim, Arkadaslar sayfasi) guncellensin.
      io.to(userRoom(myUserId!)).emit("friend:handled", { userId: fromUserId, accepted: accept });
      const peerSocketId = getSocketIdForUser(fromUserId);
      if (peerSocketId) {
        io.to(peerSocketId).emit(accept ? "friend:accepted" : "friend:declined", {
          byUserId: myUserId,
          byName: myName,
        });
      }
      // Istegi gonderen uygulamada degilse onaylandigini bildirimle ogrenir.
      // Reddedilince bildirim GITMEZ.
      if (accept) {
        notifyIfOffline(myDb!, fromUserId, Boolean(peerSocketId), "Arkadaşlık isteği kabul edildi", `${myName} arkadaşlık isteğini kabul etti`, "friendRequests").catch(() => {});
      }
    }
  );

  socket.on("friend:remove", async ({ userId }: { userId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(userId, 200)) return ack?.({ ok: false });
    await removeFriend(myDb!, userId);
    ack?.({ ok: true });
    const peerSocketId = getSocketIdForUser(userId);
    if (peerSocketId) io.to(peerSocketId).emit("friend:removed", { byUserId: myUserId });
  });

  socket.on("friend:block", async ({ userId }: { userId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(userId, 200)) return ack?.({ ok: false });
    await blockUser(myDb!, userId);
    dropInvitesBetween(myUserId!, userId);
    ack?.({ ok: true });
    broadcastRoomsListTo(socket.id);
    const blockedSocketId = getSocketIdForUser(userId);
    if (blockedSocketId) broadcastRoomsListTo(blockedSocketId);
  });

  socket.on("friend:unblock", async ({ userId }: { userId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(userId, 200)) return ack?.({ ok: false });
    await unblockUser(myDb!, userId);
    ack?.({ ok: true });
  });

  // Arkadaslar listesinde son mesaj onizlemesi gostermek icin - dm:open'in
  // aksine "gorundu" isaretlemez, sadece son mesaji dondurur.
  socket.on("dm:preview", async ({ withUserId }: { withUserId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(withUserId, 200)) return ack?.({ ok: false });
    const lastMessage = await previewConversation(myDb!, myUserId!, withUserId);
    ack?.({ ok: true, lastMessage });
  });

  // Alt bardaki DM listesi sekmesi icin - tum konusmalarin ozeti.
  socket.on("dm:list", async (_payload, ack) => {
    if (!requireAuth(ack)) return;
    const conversations = await listConversations(myDb!, myUserId!);
    ack?.({ ok: true, conversations });
  });

  // ---------------------------------------------------------------------
  // Grup sohbeti - ilk surum (SADECE metin mesaji, bkz. server/src/group.ts
  // ve 0047_groups.sql). DM'deki "dm:*" olaylariyla AYNI desen.
  // ---------------------------------------------------------------------

  // DM listesindeki ("+" -> "Yeni Grup Oluştur" -> uye sec -> grup bilgisi
  // -> onayla) akisin son adimi - bkz. FriendsScreen.tsx onCreateGroup.
  socket.on(
    "group:create",
    async ({ name, memberIds }: { name: string; memberIds: string[] }, ack) => {
      if (
        !requireAuth(ack) ||
        !isNonEmptyString(name, 60) ||
        !Array.isArray(memberIds) ||
        memberIds.length === 0 ||
        memberIds.length > 200 ||
        !memberIds.every((id) => isNonEmptyString(id, 200))
      ) {
        return ack?.({ ok: false });
      }
      const result = await createGroup(myDb!, name, memberIds);
      if (!result.ok || !result.group) return ack?.({ ok: false, error: "Grup olusturulamadi." });
      ack?.({ ok: true, group: result.group });
    }
  );

  // Grup bilgilendirme mesajlari ("X gruptan cikarildi", "grup adi degisti"
  // ...) veritabaninda TETIKLEYICIYLE olusur (bkz. 0066_group_system_
  // messages.sql). Burada sadece az once olusanlari geri okuyup o an
  // cevrimici olan TUM uyelere (ben dahil - kendi ekranimda da gorunsun)
  // "group:message" olarak iletiyoruz. Bildirim (push) GONDERILMEZ.
  async function broadcastGroupSystemMessages(groupId: string, sinceMs: number) {
    try {
      const systemMessages = await recentSystemMessages(myDb!, groupId, sinceMs);
      if (!systemMessages.length) return;
      const memberIds = await groupMemberUserIds(myDb!, groupId);
      for (const memberId of memberIds) {
        const memberSocketId = getSocketIdForUser(memberId);
        if (!memberSocketId) continue;
        for (const message of systemMessages) io.to(memberSocketId).emit("group:message", { groupId, message });
      }
    } catch {
      // Bilgilendirme iletilemedi - sohbet yeniden acilinca gecmisle gelir.
    }
  }
  // Veritabani saati ile sunucu saati arasindaki kucuk farki tolere et.
  const SYSTEM_MESSAGE_SLACK_MS = 3000;

  // Grup olusturulduktan sonra secilen fotograf - client'in KENDI
  // (olusturan kisinin) "avatars" storage klasorune yukledigi public URL'i
  // buraya iletir, biz sadece DB'ye yaziyoruz (bkz. UserProfileScreen.tsx
  // uploadAvatar ile AYNI storage, GroupInfoScreen.tsx pickGroupAvatar).
  socket.on("group:setAvatar", async ({ groupId, avatarUrl }: { groupId: string; avatarUrl: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isNonEmptyString(avatarUrl, 2000)) {
      return ack?.({ ok: false });
    }
    const startedAt = Date.now() - SYSTEM_MESSAGE_SLACK_MS;
    const ok = await setGroupAvatar(myDb!, groupId, avatarUrl);
    ack?.({ ok });
    if (ok) broadcastGroupSystemMessages(groupId, startedAt);
  });

  // GroupInfoScreen.tsx'teki (SADECE olusturan kisi icin acik) isim
  // duzenleme + kaydet ikonu - set_group_avatar ile AYNI yetki kisitlamasi.
  socket.on("group:rename", async ({ groupId, name }: { groupId: string; name: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isNonEmptyString(name, 60)) {
      return ack?.({ ok: false });
    }
    const startedAt = Date.now() - SYSTEM_MESSAGE_SLACK_MS;
    const ok = await renameGroup(myDb!, groupId, name);
    ack?.({ ok });
    if (ok) broadcastGroupSystemMessages(groupId, startedAt);
  });

  // Kullanici: "Uc noktaya basinca kurucu [...] Yonetici Yap [...] Hepsini
  // yapalim" - set_group_member_admin RPC'si (0055_group_admin_
  // management.sql) kurucu/yetki kontrolunu kendi icinde yapiyor (yetkisiz
  // istek exception -> ok:false). Basarili olursa TUM cevrimici uyelere
  // canli yayinliyoruz ki o an GroupChatScreen'i ACIK olan baskasinin
  // rozeti/yetkisi hemen guncellensin.
  socket.on(
    "group:setMemberAdmin",
    async ({ groupId, userId, isAdmin }: { groupId: string; userId: string; isAdmin: boolean }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isNonEmptyString(userId, 200) || typeof isAdmin !== "boolean") {
        return ack?.({ ok: false });
      }
      const startedAt = Date.now() - SYSTEM_MESSAGE_SLACK_MS;
      const ok = await setGroupMemberAdmin(myDb!, groupId, userId, isAdmin);
      if (ok) {
        broadcastGroupSystemMessages(groupId, startedAt);
        const memberIds = await groupMemberUserIds(myDb!, groupId);
        for (const memberId of memberIds) {
          const memberSocketId = getSocketIdForUser(memberId);
          if (memberSocketId) io.to(memberSocketId).emit("group:memberAdminChanged", { groupId, userId, isAdmin });
        }
      }
      ack?.({ ok });
    }
  );

  // AYNI menunun "Gruptan Çıkar" aksiyonu - remove_group_member RPC'si
  // kurucuyu hedeflemeyi VE yoneticilerin birbirini cikarmasini zaten
  // reddediyor. Cikarilan kullanici online'sa kendi GroupChatScreen'i
  // ANINDA kapatip uyari gostersin diye AYRI bir olay yollaniyor, geri
  // kalan uyelere de liste guncellensin diye AYNI olay yayinlaniyor -
  // uye listesi SILINMEDEN ONCE alinmali, yoksa cikarilan kisinin kendisine
  // ulasamayiz.
  socket.on("group:removeMember", async ({ groupId, userId }: { groupId: string; userId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isNonEmptyString(userId, 200)) {
      return ack?.({ ok: false });
    }
    const memberIdsBefore = await groupMemberUserIds(myDb!, groupId);
    const startedAt = Date.now() - SYSTEM_MESSAGE_SLACK_MS;
    const ok = await removeGroupMember(myDb!, groupId, userId);
    if (ok) {
      broadcastGroupSystemMessages(groupId, startedAt);
      for (const memberId of memberIdsBefore) {
        const memberSocketId = getSocketIdForUser(memberId);
        if (memberSocketId) io.to(memberSocketId).emit("group:memberRemoved", { groupId, userId });
      }
    }
    ack?.({ ok });
  });

  // "Gruptan Ayril" - leave_group RPC'si (0068) kuruculugu gerekirse
  // devreder, son kisi ayrilirsa grubu siler. Ayrilan kisi artik uye
  // olmadigi icin bilgilendirme mesajini RPC'nin dondurdugu satirdan
  // aliyoruz. Kalan uyelere var olan "group:memberRemoved" olayi gider
  // (uye listeleri guncellensin) + kuruculuk degismis olabilecegi icin
  // "group:creatorChanged".
  socket.on("group:leave", async ({ groupId }: { groupId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(groupId, 200)) return ack?.({ ok: false });
    const memberIdsBefore = await groupMemberUserIds(myDb!, groupId);
    const result = await leaveGroup(myDb!, groupId);
    ack?.({ ok: result.ok });
    if (!result.ok) return;
    for (const memberId of memberIdsBefore) {
      if (memberId === myUserId) continue;
      const memberSocketId = getSocketIdForUser(memberId);
      if (!memberSocketId) continue;
      if (result.systemMessage) io.to(memberSocketId).emit("group:message", { groupId, message: result.systemMessage });
      io.to(memberSocketId).emit("group:memberLeft", { groupId, userId: myUserId });
    }
  });

  // "Uye Ekle" (var olan grup) - add_group_members RPC'si (0068) yetkiyi
  // (kurucu/yonetici) ve "sadece arkadaslar" kuralini kendisi denetler.
  // Basariliysa GUNCEL uye listesi herkese (yeni eklenenler dahil) yayinlanir.
  socket.on("group:addMembers", async ({ groupId, userIds }: { groupId: string; userIds: string[] }, ack) => {
    if (
      !requireAuth(ack) ||
      !isNonEmptyString(groupId, 200) ||
      !Array.isArray(userIds) ||
      userIds.length === 0 ||
      userIds.length > 200 ||
      !userIds.every((id) => isNonEmptyString(id, 200))
    ) {
      return ack?.({ ok: false });
    }
    const startedAt = Date.now() - SYSTEM_MESSAGE_SLACK_MS;
    const result = await addGroupMembers(myDb!, groupId, userIds);
    if (!result.ok) return ack?.({ ok: false });
    const members = await groupMembers(myDb!, groupId);
    ack?.({ ok: true, added: result.added, members });
    if (result.added === 0) return;
    // Bana da gider: arkadaki sohbet ekranimin uye listesi de guncellensin.
    for (const member of members) {
      const memberSocketId = getSocketIdForUser(member.userId);
      if (memberSocketId) io.to(memberSocketId).emit("group:membersChanged", { groupId, members });
    }
    broadcastGroupSystemMessages(groupId, startedAt);
  });

  // Grupta "goruldu": grubu acan / acikken yeni mesaj alan uye kendini
  // "okudu" isaretler (bkz. 0068 mark_group_read). "Goruldu Bilgisi" kapali
  // olan icin RPC null doner ve kimseye bir sey yayinlanmaz.
  socket.on("group:markRead", async ({ groupId }: { groupId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(groupId, 200)) return ack?.({ ok: false });
    if (!allow("group:markRead", 40, 10_000)) return ack?.({ ok: false });
    // Okunmamis sayisi "Goruldu Bilgisi" ayarindan bagimsizdir (bkz. 0073).
    await markGroupSeen(myDb!, groupId).catch(() => {});
    const at = await markGroupRead(myDb!, groupId).catch(() => null);
    ack?.({ ok: true });
    if (!at) return;
    const memberIds = await groupMemberUserIds(myDb!, groupId);
    for (const memberId of memberIds) {
      if (memberId === myUserId) continue;
      const memberSocketId = getSocketIdForUser(memberId);
      if (memberSocketId) io.to(memberSocketId).emit("group:read", { groupId, userId: myUserId, at });
    }
  });

  // Mesaj duzenleme (sadece kendi duz metin mesajim, ilk 15 dakika - bkz.
  // 0068 edit_group_message). Guncel mesaj TUM cevrimici uyelere gider.
  socket.on(
    "group:editMessage",
    async ({ groupId, messageId, text }: { groupId: string; messageId: string; text: string }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isNonEmptyString(messageId, 200) || !isNonEmptyString(text, 1000)) {
        return ack?.({ ok: false });
      }
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false });
      const result = await editGroupMessage(myDb!, messageId, text);
      if (!result.ok || !result.message) return ack?.({ ok: false, error: result.error });
      ack?.({ ok: true, message: result.message });
      const memberIds = await groupMemberUserIds(myDb!, groupId);
      socket.to(userRoom(myUserId!)).emit("group:message:edited", { groupId, message: result.message }); // diger cihazlarim
      for (const memberId of memberIds) {
        if (memberId === myUserId) continue;
        const memberSocketId = getSocketIdForUser(memberId);
        if (memberSocketId) io.to(memberSocketId).emit("group:message:edited", { groupId, message: result.message });
      }
    }
  );

  socket.on(
    "dm:editMessage",
    async ({ withUserId, messageId, text }: { withUserId: string; messageId: string; text: string }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(withUserId, 200) || !isNonEmptyString(messageId, 200) || !isNonEmptyString(text, 1000)) {
        return ack?.({ ok: false });
      }
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false });
      const result = await editMessage(myDb!, messageId, text);
      if (!result.ok || !result.message) return ack?.({ ok: false, error: result.error });
      ack?.({ ok: true, message: result.message });
      const peerSocketId = getSocketIdForUser(withUserId);
      if (peerSocketId) io.to(peerSocketId).emit("dm:message:edited", { fromUserId: myUserId, message: result.message });
      socket.to(userRoom(myUserId!)).emit("dm:message:edited", { fromUserId: myUserId, message: result.message, withUserId });
    }
  );

  // DM listesiyle BIRLESTIRILMEK uzere - bkz. DMListScreen.tsx.
  socket.on("group:list", async (_payload, ack) => {
    if (!requireAuth(ack)) return;
    const groups = await listMyGroups(myDb!, myUserId!);
    ack?.({ ok: true, groups });
  });

  // Mesaj listesinde gruba basili tutunca cikan menu - SADECE benim
  // listemi etkiler, diger uyeler bilmez (bkz. migration 0073).
  socket.on("group:setPinned", async ({ groupId, pinned }: { groupId: string; pinned: boolean }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isBoolean(pinned)) return ack?.({ ok: false });
    if (!allow("group:setState", 30, 10_000)) return ack?.({ ok: false });
    ack?.({ ok: await setGroupPinned(myDb!, groupId, pinned) });
  });

  socket.on("group:setMuted", async ({ groupId, muted }: { groupId: string; muted: boolean }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isBoolean(muted)) return ack?.({ ok: false });
    if (!allow("group:setState", 30, 10_000)) return ack?.({ ok: false });
    ack?.({ ok: await setGroupMuted(myDb!, groupId, muted) });
  });

  // GroupChatScreen.tsx acilinca gecmis mesajlari + guncel uye listesini
  // getirir - RLS sayesinde uye DEGILSEM group_conversations bos doner.
  socket.on("group:open", async ({ groupId }: { groupId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(groupId, 200)) return ack?.({ ok: false });
    const result = await openGroup(myDb!, myUserId!, groupId);
    if (!result) return ack?.({ ok: false, error: "Grup bulunamadi." });
    markGroupSeen(myDb!, groupId).catch(() => {});
    ack?.({
      ok: true,
      group: result.group,
      messages: result.messages,
      hasMore: result.hasMore,
      pinned: result.pinned,
      readState: result.readState,
    });
  });

  // "Yaziyor..." - oda sohbetindeki chat:typing ile AYNI mantik: sunucu
  // HICBIR durum tutmaz, sadece o an cevrimici olan diger uyelere iletir
  // (istemci 3 sn yazmayinca "durdu" yollar, alici taraf da guvenlik icin
  // kendi zaman asimini tutar).
  socket.on("group:typing", async ({ groupId, isTyping }: { groupId: string; isTyping: boolean }) => {
    if (!myUserId || !myDb || !isNonEmptyString(groupId, 200) || !isBoolean(isTyping)) return;
    if (!allow("chat:typing", 40, 10_000)) return;
    const memberIds = await groupMemberUserIds(myDb, groupId);
    if (!memberIds.includes(myUserId)) return;
    for (const memberId of memberIds) {
      if (memberId === myUserId) continue;
      const memberSocketId = getSocketIdForUser(memberId);
      if (memberSocketId) io.to(memberSocketId).emit("group:typing", { groupId, fromUserId: myUserId, name: myName, isTyping });
    }
  });

  // Mesajdaki baglantinin onizleme karti (baslik/aciklama/resim) - bkz.
  // linkPreview.ts. Sadece giris yapmis kullanicilar, hiz sinirli.
  socket.on("link:preview", async ({ url }: { url: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(url, 2000)) return ack?.({ ok: false });
    if (!allow("link:preview", 20, 10_000)) return ack?.({ ok: false });
    const preview = await getLinkPreview(url);
    ack?.({ ok: true, preview });
  });

  socket.on("dm:typing", ({ withUserId, isTyping }: { withUserId: string; isTyping: boolean }) => {
    if (!myUserId || !isNonEmptyString(withUserId, 200) || !isBoolean(isTyping)) return;
    if (!allow("chat:typing", 40, 10_000)) return;
    const peerSocketId = getSocketIdForUser(withUserId);
    if (peerSocketId) io.to(peerSocketId).emit("dm:typing", { fromUserId: myUserId, isTyping });
  });

  // Kisi mesaji basligindaki "cevrimici / son gorulme" (bkz. 0067_presence.sql).
  // Gizlilik ve engel kontrolu get_presence RPC'sinde; gorunmemesi
  // gerekiyorsa cevrimici bilgisi de VERILMEZ.
  socket.on("dm:presence", async ({ userId }: { userId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(userId, 200)) return ack?.({ ok: false });
    if (!allow("dm:presence", 30, 10_000)) return ack?.({ ok: false });
    const { data, error } = await myDb!.rpc("get_presence", { target: userId });
    const row = Array.isArray(data) ? data[0] : data;
    if (error || !row || !row.visible) return ack?.({ ok: true, visible: false, online: false, lastSeenAt: null });
    ack?.({
      ok: true,
      visible: true,
      online: Boolean(getSocketIdForUser(userId)),
      lastSeenAt: row.last_seen_at ? new Date(row.last_seen_at).getTime() : null,
    });
  });

  // Yukari kaydirinca bir onceki sayfa (bkz. group.ts loadOlderGroupMessages).
  socket.on("group:loadOlder", async ({ beforeMessageId }: { beforeMessageId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(beforeMessageId, 100)) return ack?.({ ok: false });
    if (!allow("chat:loadOlder", 30, 10_000)) return ack?.({ ok: false });
    const result = await loadOlderGroupMessages(myDb!, myUserId!, beforeMessageId);
    ack?.({ ok: true, messages: result.messages, hasMore: result.hasMore });
  });

  // Grubun tum CEVRIMICI uyelerine (ben haric) "group:message" yayinlar,
  // cevrimdisi olanlara push bildirimi dener - text/foto/ses gonderiminin
  // UCU AYNI, bu yuzden ortak bir yardimci.
  // Bir mesaji GRUBA iletme: grup tablosunda ayri bir "iletildi" alani
  // olmadigi icin mesaj, turune gore grubun kendi gonderme fonksiyonuyla
  // yeni bir mesaj olarak eklenir. Tek gonderimlik ve arama kayitlari
  // iletilmez.
  async function forwardToGroups(toGroupIds: unknown, m: any): Promise<{ groupId: string; ok: boolean }[]> {
    const out: { groupId: string; ok: boolean }[] = [];
    if (!Array.isArray(toGroupIds) || !m || m.viewOnce || m.kind === "call" || m.kind === "system") return out;
    for (const groupId of toGroupIds.slice(0, 20)) {
      if (!isNonEmptyString(groupId, 200)) continue;
      const text = typeof m.text === "string" ? m.text : "";
      let result: { ok: boolean; message?: any } = { ok: false };
      const media = isNonEmptyString(m.mediaUrl, 2000) ? (m.mediaUrl as string) : null;
      if (m.kind === "photo" && media) result = await sendGroupImage(myDb!, groupId, media, m.isAdult === true, text || undefined, false);
      else if (m.kind === "video" && media) result = await sendGroupVideo(myDb!, groupId, media, m.durationMs ?? undefined, text || undefined, false);
      else if (m.kind === "voice" && media) result = await sendGroupVoice(myDb!, groupId, media, m.durationMs ?? undefined, false);
      else if (m.kind === "file" && media) result = await sendGroupFile(myDb!, groupId, media, m.fileName || "dosya", m.fileSize ?? undefined, m.mimeType ?? undefined, text || undefined);
      else if (m.kind === "music" && media) result = await sendGroupMusic(myDb!, groupId, media, m.fileName || "muzik", m.fileSize ?? undefined, m.mimeType ?? undefined, text || undefined);
      else if (m.kind === "location" && typeof m.latitude === "number" && typeof m.longitude === "number") result = await sendGroupLocation(myDb!, groupId, m.latitude, m.longitude);
      else if (m.kind === "contact" && isNonEmptyString(m.sharedUserId, 200)) result = await sendGroupContact(myDb!, groupId, m.sharedUserId);
      else if (m.kind === "sticker") result = await sendGroupSticker(myDb!, groupId, m.stickerId ?? undefined, media ?? undefined);
      else if (m.kind === "poll" && isNonEmptyString(m.pollQuestion, 300) && Array.isArray(m.pollOptions)) result = await sendGroupPoll(myDb!, groupId, m.pollQuestion, m.pollOptions, m.pollOptionImages ?? undefined);
      else if ((!m.kind || m.kind === "text") && isNonEmptyString(text, 1000)) result = await sendGroupMessage(myDb!, groupId, text, null);
      out.push({ groupId, ok: result.ok });
      if (result.ok && result.message) {
        // "Iletildi" isareti (migration 0077 uygulanmadiysa sessizce atlanir).
        const marked = await myDb!.rpc("mark_group_forwarded", { message_id: result.message.id });
        if (!marked.error && marked.data === true) result.message.isForwarded = true;
        socket.emit("group:message", { groupId, message: result.message });
        await broadcastGroupMessage(groupId, result.message, (text || "Mesaj").trim().slice(0, 120));
      }
    }
    return out;
  }

  async function broadcastGroupMessage(groupId: string, message: any, notifyBody: string, mentionedUserIds?: Set<string>) {
    const memberIds = await groupMemberUserIds(myDb!, groupId);
    // Grubu sessize alanlara bildirim gitmez (mesaj yine ulasir).
    const mutedIds = await groupMutedUserIds(groupId).catch(() => new Set<string>());
    // Benim diger acik cihazlarim da mesaji gorsun (gonderen cihaz haric).
    if (myUserId) socket.to(userRoom(myUserId)).emit("group:message", { groupId, message });
    for (const memberId of memberIds) {
      if (memberId === myUserId) continue;
      const memberSocketId = getSocketIdForUser(memberId);
      if (memberSocketId) io.to(memberSocketId).emit("group:message", { groupId, message });
      if (mutedIds.has(memberId)) continue;
      const body = mentionedUserIds?.has(memberId) ? `Seni etiketledi: ${notifyBody}` : notifyBody;
      notifyIfOffline(myDb!, memberId, Boolean(memberSocketId), myName, body, "group").catch(() => {});
    }
  }

  // Metindeki "@kullaniciadi" etiketlerinden grubun GERCEK uyelerine denk
  // gelenleri bulur (bildirim metnini "Seni etiketledi" yapmak icin).
  async function mentionedMemberIds(groupId: string, text: string): Promise<Set<string>> {
    const handles = new Set((text.match(/@[A-Za-z0-9_.]{1,30}/g) || []).flatMap((m) => {
      const handle = m.slice(1).toLowerCase();
      return [handle, handle.replace(/[._]+$/, "")]; // "@ali." -> "ali"
    }));
    const result = new Set<string>();
    if (!handles.size) return result;
    try {
      const members = await groupMembers(myDb!, groupId);
      for (const member of members) {
        if (member.handle && handles.has(member.handle.toLowerCase())) result.add(member.userId);
      }
    } catch {
      // Etiket cozulemedi - normal bildirim gider.
    }
    return result;
  }

  socket.on(
    "group:send",
    async ({ groupId, text, replyTo }: { groupId: string; text: string; replyTo?: GroupReply | null }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isNonEmptyString(text, 1000)) {
        return ack?.({ ok: false });
      }
      const validReplyTo =
        replyTo &&
        isNonEmptyString(replyTo.text, 1000) &&
        isNonEmptyString(replyTo.fromName, 200) &&
        isOptionalString(replyTo.kind ?? undefined, 20) &&
        isOptionalString(replyTo.mediaUrl ?? undefined, 2000) &&
        isOptionalString(replyTo.stickerId ?? undefined, 100) &&
        (replyTo.viewOnce === undefined || typeof replyTo.viewOnce === "boolean")
          ? replyTo
          : null;
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendGroupMessage(myDb!, groupId, text, validReplyTo);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "not_member" ? "Bu grubun uyesi degilsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      const mentioned = text.includes("@") ? await mentionedMemberIds(groupId, text) : undefined;
      await broadcastGroupMessage(groupId, result.message, text.trim().slice(0, 120), mentioned);
    }
  );

  // Grupta GERCEK fotograf/kamera gonderme - dm:sendImage ile AYNI desen:
  // client "chat-media" bucket'ina kendisi yukler, buraya sadece ortaya
  // cikan public URL'i gonderir, "+18 icerik" sunucunun nsfwjs ile kendisi
  // yaptigi otomatik siniflandirmaya dayanir.
  socket.on(
    "group:sendImage",
    async (
      { groupId, mediaUrl, caption, viewOnce }: { groupId: string; mediaUrl: string; caption?: string; viewOnce?: boolean },
      ack
    ) => {
      if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isNonEmptyString(mediaUrl, 2000)) {
        return ack?.({ ok: false });
      }
      if (caption !== undefined && !isOptionalString(caption, 1000)) return ack?.({ ok: false });
      if (viewOnce !== undefined && typeof viewOnce !== "boolean") return ack?.({ ok: false });
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      let isAdult = false;
      try {
        const buffer = await safeFetchBuffer(mediaUrl, MAX_CHAT_IMAGE_BYTES, 10_000);
        if (buffer) isAdult = await isImageAdult(buffer);
      } catch (err) {
        console.error("Grup fotografi indirilemedi, +18 tespiti atlaniyor:", err);
      }
      const result = await sendGroupImage(myDb!, groupId, mediaUrl, isAdult, caption?.trim() || undefined, viewOnce);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "not_member" ? "Bu grubun uyesi degilsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      await broadcastGroupMessage(groupId, result.message, "📷 Fotoğraf gönderdi");
    }
  );

  // Grupta sesli mesaj - client kaydi "chat-media" bucket'ina kendisi
  // yukler (foto ile AYNI desen), buraya sadece public URL + sure gelir.
  socket.on(
    "group:sendVoice",
    async (
      { groupId, mediaUrl, durationMs, viewOnce }: { groupId: string; mediaUrl: string; durationMs?: number; viewOnce?: boolean },
      ack
    ) => {
      if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isNonEmptyString(mediaUrl, 2000)) {
        return ack?.({ ok: false });
      }
      if (durationMs !== undefined && !isFiniteNumber(durationMs, 0, 3_600_000)) return ack?.({ ok: false });
      if (viewOnce !== undefined && typeof viewOnce !== "boolean") return ack?.({ ok: false });
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendGroupVoice(myDb!, groupId, mediaUrl, durationMs, viewOnce);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "not_member" ? "Bu grubun uyesi degilsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      await broadcastGroupMessage(groupId, result.message, "🎤 Sesli mesaj gönderdi");
    }
  );

  // Tek-gorunumluk sesli/foto mesaj ilk kez acildiginda - dm:consumeMediaOnce
  // ile AYNI mantik, HEM acan kisiye HEM diger tum uyelere (gonderen dahil)
  // "group:message:mediaOnceConsumed" ile yayinlanir ki herkesin ekranindaki
  // balon AYNI anda (medyasi kaldirilmis olarak) guncellensin.
  socket.on("group:consumeMediaOnce", async ({ groupId, messageId }: { groupId: string; messageId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isNonEmptyString(messageId, 200)) return ack?.({ ok: false });
    const message = await consumeGroupMediaOnce(myDb!, messageId);
    if (!message) return ack?.({ ok: false });
    ack?.({ ok: true });
    const memberIds = await groupMemberUserIds(myDb!, groupId);
    for (const memberId of memberIds) {
      const memberSocketId = getSocketIdForUser(memberId);
      if (memberSocketId) io.to(memberSocketId).emit("group:message:mediaOnceConsumed", { groupId, messageId });
    }
  });

  // Grupta video mesaji - foto ile AYNI desen (client "chat-media"
  // bucket'ina kendisi yukler), DM'in dm:sendVideo'suyla AYNI alanlar.
  socket.on(
    "group:sendVideo",
    async (
      { groupId, mediaUrl, durationMs, caption, viewOnce }: { groupId: string; mediaUrl: string; durationMs?: number; caption?: string; viewOnce?: boolean },
      ack
    ) => {
      if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isNonEmptyString(mediaUrl, 2000)) {
        return ack?.({ ok: false });
      }
      if (durationMs !== undefined && !isFiniteNumber(durationMs, 0, 24 * 60 * 60 * 1000)) return ack?.({ ok: false });
      if (caption !== undefined && !isOptionalString(caption, 1000)) return ack?.({ ok: false });
      if (viewOnce !== undefined && typeof viewOnce !== "boolean") return ack?.({ ok: false });
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendGroupVideo(myDb!, groupId, mediaUrl, durationMs, caption?.trim() || undefined, viewOnce);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "not_member" ? "Bu grubun uyesi degilsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      await broadcastGroupMessage(groupId, result.message, "🎥 Video gönderdi");
    }
  );

  // Grupta konum paylasimi - dosya yok, sadece iki koordinat.
  socket.on(
    "group:sendLocation",
    async ({ groupId, latitude, longitude }: { groupId: string; latitude: number; longitude: number }, ack) => {
      if (
        !requireAuth(ack) ||
        !isNonEmptyString(groupId, 200) ||
        !isFiniteNumber(latitude, -90, 90) ||
        !isFiniteNumber(longitude, -180, 180)
      ) {
        return ack?.({ ok: false });
      }
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendGroupLocation(myDb!, groupId, latitude, longitude);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "not_member" ? "Bu grubun uyesi degilsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      await broadcastGroupMessage(groupId, result.message, "📍 Konum gönderdi");
    }
  );

  // Grupta genel dosya - client "chat-media" bucket'ina kendisi yukler.
  socket.on(
    "group:sendFile",
    async (
      {
        groupId,
        mediaUrl,
        fileName,
        fileSize,
        mimeType,
        caption,
      }: { groupId: string; mediaUrl: string; fileName: string; fileSize?: number; mimeType?: string; caption?: string },
      ack
    ) => {
      if (
        !requireAuth(ack) ||
        !isNonEmptyString(groupId, 200) ||
        !isNonEmptyString(mediaUrl, 2000) ||
        !isNonEmptyString(fileName, 255)
      ) {
        return ack?.({ ok: false });
      }
      if (fileSize !== undefined && !isFiniteNumber(fileSize, 0, 500 * 1024 * 1024)) return ack?.({ ok: false });
      if (mimeType !== undefined && !isOptionalString(mimeType, 150)) return ack?.({ ok: false });
      if (caption !== undefined && !isOptionalString(caption, 1000)) return ack?.({ ok: false });
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendGroupFile(myDb!, groupId, mediaUrl, fileName, fileSize, mimeType, caption?.trim() || undefined);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "not_member" ? "Bu grubun uyesi degilsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      await broadcastGroupMessage(groupId, result.message, `📎 ${fileName}`);
    }
  );

  // Grupta muzik paylasma - Dosya ile AYNI desen, sadece kind='music'.
  socket.on(
    "group:sendMusic",
    async (
      {
        groupId,
        mediaUrl,
        fileName,
        fileSize,
        mimeType,
        caption,
      }: { groupId: string; mediaUrl: string; fileName: string; fileSize?: number; mimeType?: string; caption?: string },
      ack
    ) => {
      if (
        !requireAuth(ack) ||
        !isNonEmptyString(groupId, 200) ||
        !isNonEmptyString(mediaUrl, 2000) ||
        !isNonEmptyString(fileName, 255)
      ) {
        return ack?.({ ok: false });
      }
      if (fileSize !== undefined && !isFiniteNumber(fileSize, 0, 500 * 1024 * 1024)) return ack?.({ ok: false });
      if (mimeType !== undefined && !isOptionalString(mimeType, 150)) return ack?.({ ok: false });
      if (caption !== undefined && !isOptionalString(caption, 1000)) return ack?.({ ok: false });
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendGroupMusic(myDb!, groupId, mediaUrl, fileName, fileSize, mimeType, caption?.trim() || undefined);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "not_member" ? "Bu grubun uyesi degilsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      await broadcastGroupMessage(groupId, result.message, `🎵 ${fileName}`);
    }
  );

  // Grupta bir uyenin kisi kartini paylasma.
  socket.on(
    "group:sendContact",
    async ({ groupId, sharedUserId }: { groupId: string; sharedUserId: string }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isNonEmptyString(sharedUserId, 200)) {
        return ack?.({ ok: false });
      }
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendGroupContact(myDb!, groupId, sharedUserId);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "not_member" ? "Bu grubun uyesi degilsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      await broadcastGroupMessage(groupId, result.message, "👤 Kişi paylaştı");
    }
  );

  // Grupta anket olusturma - en az 2, en fazla 10 secenek.
  socket.on(
    "group:sendPoll",
    async (
      { groupId, question, options, optionImages }: { groupId: string; question: string; options: string[]; optionImages?: (string | null)[] },
      ack
    ) => {
      if (
        !requireAuth(ack) ||
        !isNonEmptyString(groupId, 200) ||
        !isNonEmptyString(question, 300) ||
        !Array.isArray(options) ||
        options.length < 2 ||
        options.length > 10 ||
        !options.every((o) => isNonEmptyString(o, 100))
      ) {
        return ack?.({ ok: false });
      }
      if (
        optionImages !== undefined &&
        (!Array.isArray(optionImages) ||
          optionImages.length !== options.length ||
          !optionImages.every((u) => u === null || isNonEmptyString(u, 2000)))
      ) {
        return ack?.({ ok: false });
      }
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendGroupPoll(myDb!, groupId, question, options, optionImages);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "not_member" ? "Bu grubun uyesi degilsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      await broadcastGroupMessage(groupId, result.message, "📊 Anket gönderdi");
    }
  );

  // Ankette oy verme/degistirme - grup N kisi oldugu icin guncel sayilari
  // TUM uyelere (DM'deki tek "karsi taraf" yerine) yayinlar.
  socket.on(
    "group:votePoll",
    async ({ groupId, messageId, optionIndex }: { groupId: string; messageId: string; optionIndex: number }, ack) => {
      if (
        !requireAuth(ack) ||
        !isNonEmptyString(groupId, 200) ||
        !isNonEmptyString(messageId, 100) ||
        !isFiniteNumber(optionIndex, 0, 9)
      ) {
        return ack?.({ ok: false });
      }
      const result = await voteGroupPoll(myDb!, messageId, optionIndex);
      if (!result.ok) return ack?.({ ok: false });
      ack?.({ ok: true, votes: result.votes });
      const memberIds = await groupMemberUserIds(myDb!, groupId);
      socket.to(userRoom(myUserId!)).emit("group:pollVote", { groupId, messageId, votes: result.votes, voterUserId: myUserId }); // diger cihazlarim
      for (const memberId of memberIds) {
        if (memberId === myUserId) continue;
        const memberSocketId = getSocketIdForUser(memberId);
        if (memberSocketId) io.to(memberSocketId).emit("group:pollVote", { groupId, messageId, votes: result.votes, voterUserId: myUserId });
      }
    }
  );

  // Grupta cikartma (bundle edilmis VEYA kullanicinin kendi yukledigi) -
  // dm:sendSticker ile AYNI desen.
  socket.on(
    "group:sendSticker",
    async ({ groupId, stickerId, mediaUrl }: { groupId: string; stickerId?: string; mediaUrl?: string }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(groupId, 200)) return ack?.({ ok: false });
      if (stickerId !== undefined && !isOptionalString(stickerId, 100)) return ack?.({ ok: false });
      if (mediaUrl !== undefined && !isOptionalString(mediaUrl, 2000)) return ack?.({ ok: false });
      if (!stickerId && !mediaUrl) return ack?.({ ok: false });
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendGroupSticker(myDb!, groupId, stickerId, mediaUrl);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "not_member" ? "Bu grubun uyesi degilsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      await broadcastGroupMessage(groupId, result.message, "🏷️ Çıkartma");
    }
  );

  // Grupta bir mesaja verilen tepki - ONCE veritabanina yazilir (KALICI,
  // bkz. 0065_message_reactions.sql; sohbet yeniden acilinca group:open ile
  // geri gelir), sonra o an cevrimici olan diger uyelere anlik iletilir.
  // Yazma basarisiz olsa bile (orn. migration henuz uygulanmamis) anlik
  // iletim yine yapilir - eski davranistan geriye gidilmez.
  socket.on(
    "group:react",
    async ({ groupId, messageId, emoji }: { groupId: string; messageId: string; emoji: string | null }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isNonEmptyString(messageId, 100)) {
        return ack?.({ ok: false });
      }
      if (emoji !== null && !isNonEmptyString(emoji, 8)) return ack?.({ ok: false });
      if (!allow("dm:react", 40, 10_000)) return ack?.({ ok: false });
      ack?.({ ok: true });
      await setGroupReaction(myDb!, messageId, emoji).catch(() => false);
      const memberIds = await groupMemberUserIds(myDb!, groupId);
      socket.to(userRoom(myUserId!)).emit("group:reaction", { groupId, fromUserId: myUserId, messageId, emoji }); // diger cihazlarim
      for (const memberId of memberIds) {
        if (memberId === myUserId) continue;
        const memberSocketId = getSocketIdForUser(memberId);
        if (memberSocketId) io.to(memberSocketId).emit("group:reaction", { groupId, fromUserId: myUserId, messageId, emoji });
      }
    }
  );

  // Basili tutma menusu: Sil (herkesten/benden), Sabitle. "Ilet" icin ayri
  // bir handler YOK - var olan dm:forwardMessage dogrudan kullanilir (bkz.
  // GroupChatScreen.tsx forwardToUsers).
  socket.on(
    "group:deleteMessage",
    async ({ groupId, messageId, forEveryone }: { groupId: string; messageId: string; forEveryone: boolean }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isNonEmptyString(messageId, 200)) {
        return ack?.({ ok: false });
      }
      const ok = forEveryone ? await deleteGroupMessageForEveryone(myDb!, messageId) : await deleteGroupMessageForMe(myDb!, messageId);
      if (!ok) return ack?.({ ok: false });
      ack?.({ ok: true });
      if (!forEveryone) socket.to(userRoom(myUserId!)).emit("group:message:deletedForMe", { groupId, messageId });
      if (forEveryone) {
        const memberIds = await groupMemberUserIds(myDb!, groupId);
        for (const memberId of memberIds) {
          const memberSocketId = getSocketIdForUser(memberId);
          if (memberSocketId) io.to(memberSocketId).emit("group:message:deletedForEveryone", { groupId, messageId });
        }
      }
    }
  );

  socket.on("group:pinMessage", async ({ groupId, messageId }: { groupId: string; messageId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isNonEmptyString(messageId, 200)) {
      return ack?.({ ok: false });
    }
    const ok = await pinGroupMessage(myDb!, messageId);
    if (!ok) return ack?.({ ok: false });
    const payload = { groupId, messageId, pinnedBy: myUserId, pinnedAt: Date.now() };
    ack?.({ ok: true, ...payload });
    const memberIds = await groupMemberUserIds(myDb!, groupId);
    for (const memberId of memberIds) {
      const memberSocketId = getSocketIdForUser(memberId);
      if (memberSocketId) io.to(memberSocketId).emit("group:message:pinned", payload);
    }
  });

  socket.on("group:unpinMessage", async ({ groupId, messageId }: { groupId: string; messageId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(groupId, 200) || !isNonEmptyString(messageId, 200)) {
      return ack?.({ ok: false });
    }
    const ok = await unpinGroupMessage(myDb!, messageId);
    if (!ok) return ack?.({ ok: false });
    ack?.({ ok: true });
    const memberIds = await groupMemberUserIds(myDb!, groupId);
    for (const memberId of memberIds) {
      const memberSocketId = getSocketIdForUser(memberId);
      if (memberSocketId) io.to(memberSocketId).emit("group:message:unpinned", { groupId, messageId });
    }
  });

  // Ilet: bir grup mesajini BIR YA DA BIRDEN FAZLA kisiye (DM'e) var olan
  // forward_dm_message RPC'siyle (bkz. dm.ts forwardMessage) yeniden
  // gonderir - GroupMessage alanlari DMMessage ile AYNI isimlerde oldugu
  // icin dogrudan eslesir, grup tarafinda ayri bir RPC/kayit GEREKMEZ.
  socket.on(
    "group:forwardToDm",
    async ({ toUserIds, toGroupIds, message }: { toUserIds: string[]; toGroupIds?: string[]; message: DMMessage }, ack) => {
      const hasGroups = Array.isArray(toGroupIds) && toGroupIds.length > 0;
      if (!requireAuth(ack) || !Array.isArray(toUserIds) || (toUserIds.length === 0 && !hasGroups) || toUserIds.length > 20 || !message) {
        return ack?.({ ok: false });
      }
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const results: { userId: string; ok: boolean }[] = [];
      for (const toUserId of toUserIds) {
        if (!isNonEmptyString(toUserId, 200)) {
          results.push({ userId: toUserId, ok: false });
          continue;
        }
        const result = await forwardMessage(myDb!, toUserId, message);
        results.push({ userId: toUserId, ok: result.ok });
        if (result.ok && result.message) {
          const peerSocketId = getSocketIdForUser(toUserId);
          if (peerSocketId) io.to(peerSocketId).emit("dm:message", { fromUserId: myUserId, message: result.message });
          mirrorOwnDm(toUserId, result.message);
          socket.emit("dm:message:self", { toUserId, message: result.message });
        }
      }
      const groupResults = hasGroups ? await forwardToGroups(toGroupIds, message) : [];
      ack?.({ ok: true, results, groupResults });
    }
  );

  // DM listesinde bir kisiye basili tutunca cikan menu - hepsi SADECE
  // benim listemi etkiler, karsi tarafa hicbir bildirim gitmez.
  socket.on("dm:setPinned", async ({ userId, pinned }: { userId: string; pinned: boolean }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(userId, 200) || !isBoolean(pinned)) return ack?.({ ok: false });
    await setDmPinned(myDb!, userId, pinned);
    ack?.({ ok: true });
  });

  socket.on("dm:setMuted", async ({ userId, muted }: { userId: string; muted: boolean }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(userId, 200) || !isBoolean(muted)) return ack?.({ ok: false });
    await setDmMuted(myDb!, userId, muted);
    ack?.({ ok: true });
  });

  socket.on("dm:setArchived", async ({ userId, archived }: { userId: string; archived: boolean }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(userId, 200) || !isBoolean(archived)) return ack?.({ ok: false });
    await setDmArchived(myDb!, userId, archived);
    ack?.({ ok: true });
  });

  socket.on("dm:setManualUnread", async ({ userId, unread }: { userId: string; unread: boolean }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(userId, 200) || !isBoolean(unread)) return ack?.({ ok: false });
    await setDmManualUnread(myDb!, userId, unread);
    ack?.({ ok: true });
  });

  // "Sohbeti sil" - sadece benim listemden gizler (bkz. dm.ts
  // listConversations - hidden_at'tan SONRA yeni mesaj gelirse geri doner).
  socket.on("dm:delete", async ({ userId }: { userId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(userId, 200)) return ack?.({ ok: false });
    await hideDmConversation(myDb!, userId);
    ack?.({ ok: true });
  });

  socket.on("dm:open", async ({ withUserId }: { withUserId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(withUserId, 200)) return ack?.({ ok: false });
    const result = await openConversation(myDb!, myUserId!, withUserId);
    if (!result) return ack?.({ ok: false, error: "Konusma acilamadi." });
    ack?.({ ok: true, messages: result.messages, hasMore: result.hasMore, expiresAfterMs: result.expiresAfterMs, pinned: result.pinned });
    const peerSocketId = getSocketIdForUser(withUserId);
    if (!peerSocketId) return;
    // Ayarlar > Gizlilik > "Goruldu Bilgisi" kapaliysa karsi tarafa
    // "goruldu" HIC gonderilmez (bkz. migration 0062 read_receipts).
    const { data: mine } = await myDb!.from("profiles").select("read_receipts").eq("id", myUserId).maybeSingle();
    if (mine?.read_receipts === false) return;
    io.to(peerSocketId).emit("dm:seen", { byUserId: myUserId, at: Date.now() });
  });

  // Yukari kaydirinca bir onceki sayfa (bkz. dm.ts loadOlderMessages).
  socket.on("dm:loadOlder", async ({ beforeMessageId }: { beforeMessageId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(beforeMessageId, 100)) return ack?.({ ok: false });
    if (!allow("chat:loadOlder", 30, 10_000)) return ack?.({ ok: false });
    const result = await loadOlderMessages(myDb!, myUserId!, beforeMessageId);
    ack?.({ ok: true, messages: result.messages, hasMore: result.hasMore });
  });

  // Basili tutma menusu: Sil (herkesten/benden), Sabitle, Ilet. "withUserId"
  // sadece ESLERE olay yonlendirmek icin - RPC'ler mesaj sahibi/konusma
  // uyeligini zaten auth.uid() ile kendisi dogruluyor (bkz. 0037_dm_message_
  // actions.sql), burada AYRICA kontrol etmiyoruz.
  socket.on(
    "dm:deleteMessage",
    async ({ withUserId, messageId, forEveryone }: { withUserId: string; messageId: string; forEveryone: boolean }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(withUserId, 200) || !isNonEmptyString(messageId, 200)) {
        return ack?.({ ok: false });
      }
      const ok = forEveryone ? await deleteMessageForEveryone(myDb!, messageId) : await deleteMessageForMe(myDb!, messageId);
      if (!ok) return ack?.({ ok: false });
      ack?.({ ok: true });
      if (!forEveryone) socket.to(userRoom(myUserId!)).emit("dm:message:deletedForMe", { messageId });
      if (forEveryone) {
        const peerSocketId = getSocketIdForUser(withUserId);
        if (peerSocketId) io.to(peerSocketId).emit("dm:message:deletedForEveryone", { messageId });
        io.to(userRoom(myUserId!)).emit("dm:message:deletedForEveryone", { messageId });
      }
    }
  );

  // Yanitlarken medya gonderme: medya mesajlari kendi RPC'leriyle eklenir ve
  // yanit bilgisi almaz; istemci mesaj gonderildikten hemen sonra yaniti
  // bununla baglar (bkz. migration 0076 attach_dm_reply / attach_group_reply).
  // Veritabani adimi uygulanmadiysa ok:false doner, mesaj yanitsiz kalir.
  function cleanReply(replyTo: any): DMReply | null {
    if (!replyTo || !isNonEmptyString(replyTo.text, 1000) || !isNonEmptyString(replyTo.fromName, 200)) return null;
    if (!isOptionalString(replyTo.kind ?? undefined, 30) || !isOptionalString(replyTo.mediaUrl ?? undefined, 2000)) return null;
    if (!isOptionalString(replyTo.stickerId ?? undefined, 100)) return null;
    return {
      text: replyTo.text,
      fromName: replyTo.fromName,
      kind: replyTo.kind ?? null,
      mediaUrl: replyTo.viewOnce ? null : replyTo.mediaUrl ?? null,
      viewOnce: replyTo.viewOnce === true,
      stickerId: replyTo.stickerId ?? null,
    } as DMReply;
  }
  async function attachReplyRpc(fn: "attach_dm_reply" | "attach_group_reply", messageId: string, reply: DMReply): Promise<boolean> {
    const r = reply as any;
    const { data, error } = await myDb!.rpc(fn, {
      message_id: messageId,
      reply_text: r.text,
      reply_from_name: r.fromName,
      reply_kind: r.kind ?? null,
      reply_media_url: r.mediaUrl ?? null,
      reply_view_once: r.viewOnce === true,
      reply_sticker_id: r.stickerId ?? null,
    });
    return !error && data === true;
  }
  socket.on("dm:attachReply", async ({ withUserId, messageId, replyTo }: { withUserId: string; messageId: string; replyTo: DMReply }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(withUserId, 200) || !isNonEmptyString(messageId, 100)) return ack?.({ ok: false });
    const reply = cleanReply(replyTo);
    if (!reply || !allow("dm:send", 30, 10_000)) return ack?.({ ok: false });
    if (!(await attachReplyRpc("attach_dm_reply", messageId, reply))) return ack?.({ ok: false });
    ack?.({ ok: true, replyTo: reply });
    const peerSocketId = getSocketIdForUser(withUserId);
    if (peerSocketId) io.to(peerSocketId).emit("dm:message:replyAttached", { messageId, replyTo: reply });
    socket.to(userRoom(myUserId!)).emit("dm:message:replyAttached", { messageId, replyTo: reply });
  });
  socket.on("group:attachReply", async ({ groupId, messageId, replyTo }: { groupId: string; messageId: string; replyTo: DMReply }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(groupId, 100) || !isNonEmptyString(messageId, 100)) return ack?.({ ok: false });
    const reply = cleanReply(replyTo);
    if (!reply || !allow("dm:send", 30, 10_000)) return ack?.({ ok: false });
    if (!(await attachReplyRpc("attach_group_reply", messageId, reply))) return ack?.({ ok: false });
    ack?.({ ok: true, replyTo: reply });
    const memberIds = await groupMemberUserIds(myDb!, groupId);
    for (const memberId of memberIds) {
      if (memberId === myUserId) continue;
      const memberSocketId = getSocketIdForUser(memberId);
      if (memberSocketId) io.to(memberSocketId).emit("group:message:replyAttached", { groupId, messageId, replyTo: reply });
    }
    socket.to(userRoom(myUserId!)).emit("group:message:replyAttached", { groupId, messageId, replyTo: reply });
  });

  socket.on("dm:pinMessage", async ({ withUserId, messageId }: { withUserId: string; messageId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(withUserId, 200) || !isNonEmptyString(messageId, 200)) {
      return ack?.({ ok: false });
    }
    const ok = await pinMessage(myDb!, messageId);
    if (!ok) return ack?.({ ok: false });
    const payload = { messageId, pinnedBy: myUserId, pinnedAt: Date.now() };
    ack?.({ ok: true, ...payload });
    const peerSocketId = getSocketIdForUser(withUserId);
    if (peerSocketId) io.to(peerSocketId).emit("dm:message:pinned", payload);
    io.to(userRoom(myUserId!)).emit("dm:message:pinned", payload);
  });

  socket.on("dm:unpinMessage", async ({ withUserId, messageId }: { withUserId: string; messageId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(withUserId, 200) || !isNonEmptyString(messageId, 200)) {
      return ack?.({ ok: false });
    }
    const ok = await unpinMessage(myDb!, messageId);
    if (!ok) return ack?.({ ok: false });
    ack?.({ ok: true });
    const peerSocketId = getSocketIdForUser(withUserId);
    if (peerSocketId) io.to(peerSocketId).emit("dm:message:unpinned", { messageId });
    io.to(userRoom(myUserId!)).emit("dm:message:unpinned", { messageId });
  });

  // Ilet: AYNI mesaji birden fazla kisiye tek tek yeniden gonderir - her
  // hedef icin ayri sonuc dondurur, biri basarisiz olsa da digerleri denenir.
  socket.on(
    "dm:forwardMessage",
    async ({ toUserIds, toGroupIds, message }: { toUserIds: string[]; toGroupIds?: string[]; message: DMMessage }, ack) => {
      const hasGroups = Array.isArray(toGroupIds) && toGroupIds.length > 0;
      if (!requireAuth(ack) || !Array.isArray(toUserIds) || (toUserIds.length === 0 && !hasGroups) || toUserIds.length > 20 || !message) {
        return ack?.({ ok: false });
      }
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const results: { userId: string; ok: boolean }[] = [];
      for (const toUserId of toUserIds) {
        if (!isNonEmptyString(toUserId, 200)) {
          results.push({ userId: toUserId, ok: false });
          continue;
        }
        const result = await forwardMessage(myDb!, toUserId, message);
        results.push({ userId: toUserId, ok: result.ok });
        if (result.ok && result.message) {
          const peerSocketId = getSocketIdForUser(toUserId);
          if (peerSocketId) io.to(peerSocketId).emit("dm:message", { fromUserId: myUserId, message: result.message });
          mirrorOwnDm(toUserId, result.message);
          socket.emit("dm:message:self", { toUserId, message: result.message });
        }
      }
      const groupResults = hasGroups ? await forwardToGroups(toGroupIds, message) : [];
      ack?.({ ok: true, results, groupResults });
    }
  );

  socket.on(
    "dm:send",
    async ({ toUserId, text, replyTo }: { toUserId: string; text: string; replyTo?: DMReply | null }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(toUserId, 200) || !isNonEmptyString(text, 1000)) {
        return ack?.({ ok: false });
      }
      const validReplyTo =
        replyTo &&
        isNonEmptyString(replyTo.text, 1000) &&
        isNonEmptyString(replyTo.fromName, 200) &&
        isOptionalString(replyTo.kind ?? undefined, 20) &&
        isOptionalString(replyTo.mediaUrl ?? undefined, 2000) &&
        isOptionalString(replyTo.stickerId ?? undefined, 100) &&
        (replyTo.viewOnce === undefined || typeof replyTo.viewOnce === "boolean")
          ? replyTo
          : null;
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendMessage(myDb!, toUserId, text, validReplyTo);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "blocked" ? "Bu kullaniciya mesaj gonderemezsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      const peerSocketId = getSocketIdForUser(toUserId);
      if (peerSocketId) io.to(peerSocketId).emit("dm:message", { fromUserId: myUserId, message: result.message });
      mirrorOwnDm(toUserId, result.message);
      notifyIfOffline(myDb!, toUserId, Boolean(peerSocketId), myName, text.trim().slice(0, 120), "dm").catch(() => {});
    }
  );

  // DM'de GERCEK fotograf gonderme - client fotografi "chat-media" storage
  // bucket'ina kendisi yukler (bkz. 0015_chat_media.sql), buraya sadece
  // ortaya cikan public URL'i (+ istege bagli bir caption) gonderir. "+18
  // icerik" client'in kendi beyanina DEGIL, oda sohbetindeki chat:sendImage
  // ile AYNI sekilde sunucunun nsfwjs ile kendisi yaptigi otomatik
  // siniflandirmaya dayanir (bkz. nsfwDetector.ts).
  socket.on(
    "dm:sendImage",
    async (
      { toUserId, mediaUrl, caption, viewOnce }: { toUserId: string; mediaUrl: string; caption?: string; viewOnce?: boolean },
      ack
    ) => {
      if (!requireAuth(ack) || !isNonEmptyString(toUserId, 200) || !isNonEmptyString(mediaUrl, 2000)) {
        return ack?.({ ok: false });
      }
      if (caption !== undefined && !isOptionalString(caption, 1000)) return ack?.({ ok: false });
      if (viewOnce !== undefined && typeof viewOnce !== "boolean") return ack?.({ ok: false });
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      let isAdult = false;
      try {
        const buffer = await safeFetchBuffer(mediaUrl, MAX_CHAT_IMAGE_BYTES, 10_000);
        if (buffer) isAdult = await isImageAdult(buffer);
      } catch (err) {
        console.error("DM fotografi indirilemedi, +18 tespiti atlaniyor:", err);
      }
      const result = await sendImageMessage(myDb!, toUserId, mediaUrl, isAdult, caption?.trim() || undefined, viewOnce);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "blocked" ? "Bu kullaniciya mesaj gonderemezsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      const peerSocketId = getSocketIdForUser(toUserId);
      if (peerSocketId) io.to(peerSocketId).emit("dm:message", { fromUserId: myUserId, message: result.message });
      mirrorOwnDm(toUserId, result.message);
      notifyIfOffline(myDb!, toUserId, Boolean(peerSocketId), myName, "📷 Fotoğraf gönderdi", "dm").catch(() => {});
    }
  );

  // DM'de sesli mesaj - client kaydi "chat-media" bucket'ina kendisi yukler
  // (foto ile AYNI desen), buraya sadece ortaya cikan public URL + sure gelir.
  socket.on(
    "dm:sendVoice",
    async (
      { toUserId, mediaUrl, durationMs, viewOnce }: { toUserId: string; mediaUrl: string; durationMs?: number; viewOnce?: boolean },
      ack
    ) => {
      if (!requireAuth(ack) || !isNonEmptyString(toUserId, 200) || !isNonEmptyString(mediaUrl, 2000)) {
        return ack?.({ ok: false });
      }
      if (durationMs !== undefined && !isFiniteNumber(durationMs, 0, 24 * 60 * 60 * 1000)) return ack?.({ ok: false });
      if (viewOnce !== undefined && typeof viewOnce !== "boolean") return ack?.({ ok: false });
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendVoiceMessage(myDb!, toUserId, mediaUrl, durationMs, viewOnce);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "blocked" ? "Bu kullaniciya mesaj gonderemezsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      const peerSocketId = getSocketIdForUser(toUserId);
      if (peerSocketId) io.to(peerSocketId).emit("dm:message", { fromUserId: myUserId, message: result.message });
      mirrorOwnDm(toUserId, result.message);
      notifyIfOffline(myDb!, toUserId, Boolean(peerSocketId), myName, "🎤 Sesli mesaj gönderdi", "dm").catch(() => {});
    }
  );

  // Tek-gorunumluk sesli mesaji ALICI dinlemeye basladiginda cagirir - bkz.
  // consume_dm_voice_once RPC (0038_dm_voice_view_once.sql). Basarili olursa
  // her iki soket ucuna da (gonderen + alici) yayinlanir ki ikisi de ayni
  // anda "dinlendi" placeholder'ina gecsin.
  socket.on(
    "dm:consumeVoiceOnce",
    async ({ withUserId, messageId }: { withUserId: string; messageId: string }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(withUserId, 200) || !isNonEmptyString(messageId, 200)) {
        return ack?.({ ok: false });
      }
      const result = await consumeVoiceOnce(myDb!, messageId);
      if (!result.ok) return ack?.({ ok: false });
      ack?.({ ok: true });
      const peerSocketId = getSocketIdForUser(withUserId);
      if (peerSocketId) io.to(peerSocketId).emit("dm:message:voiceOnceConsumed", { messageId });
      io.to(userRoom(myUserId!)).emit("dm:message:voiceOnceConsumed", { messageId });
    }
  );

  // Tek-gorunumluk foto/video mesajini ALICI acip gorunce cagirir - yukaridaki
  // dm:consumeVoiceOnce ile AYNI desen, sadece ucunu de kapsayan genel
  // consume_dm_media_once RPC'sini (bkz. 0039_dm_media_view_once.sql) kullanir.
  socket.on(
    "dm:consumeMediaOnce",
    async ({ withUserId, messageId }: { withUserId: string; messageId: string }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(withUserId, 200) || !isNonEmptyString(messageId, 200)) {
        return ack?.({ ok: false });
      }
      const result = await consumeMediaOnce(myDb!, messageId);
      if (!result.ok) return ack?.({ ok: false });
      ack?.({ ok: true });
      const peerSocketId = getSocketIdForUser(withUserId);
      if (peerSocketId) io.to(peerSocketId).emit("dm:message:mediaOnceConsumed", { messageId });
      io.to(userRoom(myUserId!)).emit("dm:message:mediaOnceConsumed", { messageId });
    }
  );

  // DM'de video mesaji - foto ile AYNI desen (client "chat-media" bucket'ina
  // kendisi yukler), ek olarak sesli mesaj gibi bir sure (durationMs) tasir.
  socket.on(
    "dm:sendVideo",
    async (
      {
        toUserId,
        mediaUrl,
        durationMs,
        caption,
        viewOnce,
      }: { toUserId: string; mediaUrl: string; durationMs?: number; caption?: string; viewOnce?: boolean },
      ack
    ) => {
      if (!requireAuth(ack) || !isNonEmptyString(toUserId, 200) || !isNonEmptyString(mediaUrl, 2000)) {
        return ack?.({ ok: false });
      }
      if (durationMs !== undefined && !isFiniteNumber(durationMs, 0, 24 * 60 * 60 * 1000)) return ack?.({ ok: false });
      if (caption !== undefined && !isOptionalString(caption, 1000)) return ack?.({ ok: false });
      if (viewOnce !== undefined && typeof viewOnce !== "boolean") return ack?.({ ok: false });
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendVideoMessage(myDb!, toUserId, mediaUrl, durationMs, caption?.trim() || undefined, viewOnce);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "blocked" ? "Bu kullaniciya mesaj gonderemezsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      const peerSocketId = getSocketIdForUser(toUserId);
      if (peerSocketId) io.to(peerSocketId).emit("dm:message", { fromUserId: myUserId, message: result.message });
      mirrorOwnDm(toUserId, result.message);
      notifyIfOffline(myDb!, toUserId, Boolean(peerSocketId), myName, "🎥 Video gönderdi", "dm").catch(() => {});
    }
  );

  // DM'de konum paylasimi - dosya yok, sadece iki koordinat. RoomScreen'in
  // CANLI oda haritasindaki (room:location, bkz. rooms.ts) ile
  // KARISTIRILMASIN: bu kalici, TEK SEFERLIK bir mesaj.
  socket.on(
    "dm:sendLocation",
    async ({ toUserId, latitude, longitude }: { toUserId: string; latitude: number; longitude: number }, ack) => {
      if (
        !requireAuth(ack) ||
        !isNonEmptyString(toUserId, 200) ||
        !isFiniteNumber(latitude, -90, 90) ||
        !isFiniteNumber(longitude, -180, 180)
      ) {
        return ack?.({ ok: false });
      }
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendLocationMessage(myDb!, toUserId, latitude, longitude);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "blocked" ? "Bu kullaniciya mesaj gonderemezsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      const peerSocketId = getSocketIdForUser(toUserId);
      if (peerSocketId) io.to(peerSocketId).emit("dm:message", { fromUserId: myUserId, message: result.message });
      mirrorOwnDm(toUserId, result.message);
      notifyIfOffline(myDb!, toUserId, Boolean(peerSocketId), myName, "📍 Konum gönderdi", "dm").catch(() => {});
    }
  );

  // DM'de genel dosya (pdf/zip/vb.) - client "chat-media" bucket'ina kendisi
  // yukler (foto ile AYNI desen), buraya sadece ortaya cikan public URL +
  // dosya bilgisi gelir.
  socket.on(
    "dm:sendFile",
    async (
      {
        toUserId,
        mediaUrl,
        fileName,
        fileSize,
        mimeType,
        caption,
      }: { toUserId: string; mediaUrl: string; fileName: string; fileSize?: number; mimeType?: string; caption?: string },
      ack
    ) => {
      if (
        !requireAuth(ack) ||
        !isNonEmptyString(toUserId, 200) ||
        !isNonEmptyString(mediaUrl, 2000) ||
        !isNonEmptyString(fileName, 255)
      ) {
        return ack?.({ ok: false });
      }
      if (fileSize !== undefined && !isFiniteNumber(fileSize, 0, 500 * 1024 * 1024)) return ack?.({ ok: false });
      if (mimeType !== undefined && !isOptionalString(mimeType, 150)) return ack?.({ ok: false });
      if (caption !== undefined && !isOptionalString(caption, 1000)) return ack?.({ ok: false });
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendFileMessage(myDb!, toUserId, mediaUrl, fileName, fileSize, mimeType, caption?.trim() || undefined);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "blocked" ? "Bu kullaniciya mesaj gonderemezsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      const peerSocketId = getSocketIdForUser(toUserId);
      if (peerSocketId) io.to(peerSocketId).emit("dm:message", { fromUserId: myUserId, message: result.message });
      mirrorOwnDm(toUserId, result.message);
      notifyIfOffline(myDb!, toUserId, Boolean(peerSocketId), myName, `📎 ${fileName}`, "dm").catch(() => {});
    }
  );

  // DM'de bir arkadasin kisi kartini paylasma ("Kişi" ek menusu) -
  // send_dm_contact RPC paylasilan kullanicinin anlik isim/kullanici
  // adi/avatar'ini profiles'tan okuyup satira kopyalar.
  socket.on(
    "dm:sendContact",
    async ({ toUserId, sharedUserId }: { toUserId: string; sharedUserId: string }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(toUserId, 200) || !isNonEmptyString(sharedUserId, 200)) {
        return ack?.({ ok: false });
      }
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendContactMessage(myDb!, toUserId, sharedUserId);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "blocked" ? "Bu kullaniciya mesaj gonderemezsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      const peerSocketId = getSocketIdForUser(toUserId);
      if (peerSocketId) io.to(peerSocketId).emit("dm:message", { fromUserId: myUserId, message: result.message });
      mirrorOwnDm(toUserId, result.message);
      notifyIfOffline(myDb!, toUserId, Boolean(peerSocketId), myName, "👤 Kişi paylaştı", "dm").catch(() => {});
    }
  );

  // DM'de anket olusturma ("Anket" ek menusu) - en az 2, en fazla 10 secenek.
  socket.on(
    "dm:sendPoll",
    async (
      { toUserId, question, options, optionImages }: { toUserId: string; question: string; options: string[]; optionImages?: (string | null)[] },
      ack
    ) => {
      if (
        !requireAuth(ack) ||
        !isNonEmptyString(toUserId, 200) ||
        !isNonEmptyString(question, 300) ||
        !Array.isArray(options) ||
        options.length < 2 ||
        options.length > 10 ||
        !options.every((o) => isNonEmptyString(o, 100))
      ) {
        return ack?.({ ok: false });
      }
      if (
        optionImages !== undefined &&
        (!Array.isArray(optionImages) ||
          optionImages.length !== options.length ||
          !optionImages.every((u) => u === null || isNonEmptyString(u, 2000)))
      ) {
        return ack?.({ ok: false });
      }
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendPollMessage(myDb!, toUserId, question, options, optionImages);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "blocked" ? "Bu kullaniciya mesaj gonderemezsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      const peerSocketId = getSocketIdForUser(toUserId);
      if (peerSocketId) io.to(peerSocketId).emit("dm:message", { fromUserId: myUserId, message: result.message });
      mirrorOwnDm(toUserId, result.message);
      notifyIfOffline(myDb!, toUserId, Boolean(peerSocketId), myName, "📊 Anket gönderdi", "dm").catch(() => {});
    }
  );

  // Ankette oy verme/degistirme - DM SADECE iki kisi oldugu icin guncel oy
  // sayilarini hem cagirana (ack) hem KARSI TARAFA (online ise, "dm:pollVote")
  // GERCEK ZAMANLI iletir.
  socket.on(
    "dm:votePoll",
    async ({ withUserId, messageId, optionIndex }: { withUserId: string; messageId: string; optionIndex: number }, ack) => {
      if (
        !requireAuth(ack) ||
        !isNonEmptyString(withUserId, 200) ||
        !isNonEmptyString(messageId, 100) ||
        !isFiniteNumber(optionIndex, 0, 9)
      ) {
        return ack?.({ ok: false });
      }
      const result = await voteDmPoll(myDb!, messageId, optionIndex);
      if (!result.ok) return ack?.({ ok: false });
      ack?.({ ok: true, votes: result.votes });
      const peerSocketId = getSocketIdForUser(withUserId);
      if (peerSocketId) io.to(peerSocketId).emit("dm:pollVote", { messageId, votes: result.votes, voterUserId: myUserId });
      socket.to(userRoom(myUserId!)).emit("dm:pollVote", { messageId, votes: result.votes, voterUserId: myUserId, withUserId });
    }
  );

  // DM'de muzik paylasma ("Müzik" ek menusu) - client "chat-media" bucket'ina
  // kendisi yukler (dosya ile AYNI desen), buraya sadece ortaya cikan public
  // URL + dosya bilgisi gelir.
  socket.on(
    "dm:sendMusic",
    async (
      {
        toUserId,
        mediaUrl,
        fileName,
        fileSize,
        mimeType,
        caption,
      }: { toUserId: string; mediaUrl: string; fileName: string; fileSize?: number; mimeType?: string; caption?: string },
      ack
    ) => {
      if (
        !requireAuth(ack) ||
        !isNonEmptyString(toUserId, 200) ||
        !isNonEmptyString(mediaUrl, 2000) ||
        !isNonEmptyString(fileName, 255)
      ) {
        return ack?.({ ok: false });
      }
      if (fileSize !== undefined && !isFiniteNumber(fileSize, 0, 500 * 1024 * 1024)) return ack?.({ ok: false });
      if (mimeType !== undefined && !isOptionalString(mimeType, 150)) return ack?.({ ok: false });
      if (caption !== undefined && !isOptionalString(caption, 1000)) return ack?.({ ok: false });
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendMusicMessage(myDb!, toUserId, mediaUrl, fileName, fileSize, mimeType, caption?.trim() || undefined);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "blocked" ? "Bu kullaniciya mesaj gonderemezsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      const peerSocketId = getSocketIdForUser(toUserId);
      if (peerSocketId) io.to(peerSocketId).emit("dm:message", { fromUserId: myUserId, message: result.message });
      mirrorOwnDm(toUserId, result.message);
      notifyIfOffline(myDb!, toUserId, Boolean(peerSocketId), myName, `🎵 ${fileName}`, "dm").catch(() => {});
    }
  );

  // DM'de cikartma (sticker) gonderme - "Etiket" ek menusu. Cikartma HER
  // istemcide AYNI bundle edilmis dosya oldugu icin (bkz. mobile/src/data/
  // stickerPacks.ts) burada bir dosya yuklemesi/mediaUrl YOK, sadece sabit
  // paketteki cikartmayi tanimlayan stickerId tasinir.
  socket.on(
    "dm:sendSticker",
    async ({ toUserId, stickerId, mediaUrl }: { toUserId: string; stickerId?: string; mediaUrl?: string }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(toUserId, 200)) return ack?.({ ok: false });
      if (stickerId !== undefined && !isOptionalString(stickerId, 100)) return ack?.({ ok: false });
      if (mediaUrl !== undefined && !isOptionalString(mediaUrl, 2000)) return ack?.({ ok: false });
      if (!stickerId && !mediaUrl) return ack?.({ ok: false });
      if (!allow("dm:send", 30, 10_000)) return ack?.({ ok: false, error: "Cok hizli mesaj gonderiyorsun." });
      const result = await sendStickerMessage(myDb!, toUserId, stickerId, mediaUrl);
      if (!result.ok || !result.message) {
        return ack?.({ ok: false, error: result.error === "blocked" ? "Bu kullaniciya mesaj gonderemezsin." : "Mesaj gonderilemedi." });
      }
      ack?.({ ok: true, message: result.message });
      const peerSocketId = getSocketIdForUser(toUserId);
      if (peerSocketId) io.to(peerSocketId).emit("dm:message", { fromUserId: myUserId, message: result.message });
      mirrorOwnDm(toUserId, result.message);
      notifyIfOffline(myDb!, toUserId, Boolean(peerSocketId), myName, "🏷️ Çıkartma", "dm").catch(() => {});
    }
  );

  // DM'de bir mesaja verilen tepki - ONCE veritabanina yazilir (KALICI,
  // bkz. 0065_message_reactions.sql; dm:open ile geri gelir), sonra karsi
  // taraf cevrimiciyse anlik iletilir (emoji:null = tepki geri alindi).
  socket.on(
    "dm:react",
    async (
      { withUserId, messageId, emoji }: { withUserId: string; messageId: string; emoji: string | null },
      ack
    ) => {
      if (!requireAuth(ack) || !isNonEmptyString(withUserId, 200) || !isNonEmptyString(messageId, 100)) {
        return ack?.({ ok: false });
      }
      if (emoji !== null && !isNonEmptyString(emoji, 8)) return ack?.({ ok: false });
      if (!allow("dm:react", 40, 10_000)) return ack?.({ ok: false });
      ack?.({ ok: true });
      await setDmReaction(myDb!, messageId, emoji).catch(() => false);
      const peerSocketId = getSocketIdForUser(withUserId);
      if (peerSocketId) io.to(peerSocketId).emit("dm:reaction", { fromUserId: myUserId, messageId, emoji });
      socket.to(userRoom(myUserId!)).emit("dm:reaction", { fromUserId: myUserId, messageId, emoji, withUserId });
    }
  );

  socket.on("dm:setExpiry", async ({ withUserId, ms }: { withUserId: string; ms: number | null }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(withUserId, 200)) return ack?.({ ok: false });
    if (ms !== null && !isFiniteNumber(ms, 1000, 365 * 24 * 60 * 60 * 1000)) return ack?.({ ok: false });
    await setExpiryMs(myDb!, withUserId, ms);
    ack?.({ ok: true });
    const peerSocketId = getSocketIdForUser(withUserId);
    if (peerSocketId) io.to(peerSocketId).emit("dm:expiry", { byUserId: myUserId, ms });
    socket.to(userRoom(myUserId!)).emit("dm:expiry", { byUserId: myUserId, ms, withUserId });
  });

  // Ayni hesabin DIGER acik cihazlari da benim gonderdigim mesaji gorsun
  // (gonderen cihaz haric - o zaten ack ile aliyor).
  function mirrorOwnDm(toUserId: string, message: unknown) {
    if (myUserId) socket.to(userRoom(myUserId)).emit("dm:message:self", { toUserId, message });
  }

  // Arama bitince (kapatildi/reddedildi/cevap verilmedi) DM sohbetine bir
  // kayit mesaji dusurur - SADECE saf 1'e 1 aramalarda cagrilir (bkz.
  // asagidaki call:decline/call:cancel/call:end, grup aramalarinda
  // atlanir). O anki olayi tetikleyen taraf (arayan ya da aranan,
  // hangisiyse) KENDI db client'iyla ("me" = auth.uid()) yazdigi icin peer'e
  // "dm:message", kendi acik DMScreen'ine (varsa) "dm:message:self" ile
  // iletilir - ikisi de DMScreen.tsx'te dinleniyor.
  async function logCallMessage(toUserId: string, isVideo: boolean, status: "completed" | "missed", durationMs?: number) {
    const result = await sendCallMessage(myDb!, toUserId, isVideo, status, durationMs);
    if (!result.ok || !result.message) return;
    const peerSocketId = getSocketIdForUser(toUserId);
    if (peerSocketId) io.to(peerSocketId).emit("dm:message", { fromUserId: myUserId, message: result.message });
    mirrorOwnDm(toUserId, result.message);
    socket.emit("dm:message:self", { toUserId, message: result.message });
  }

  // Acilmayan arama sonsuza kadar calmasin: davet edilen kisi
  // CALL_RING_TIMEOUT_MS icinde kabul/red etmediyse sunucu onu aramadan
  // cikarir. Aranan tarafa "call:cancelled" (zil susar), arayan tarafa
  // "call:declined" + reason "timeout" ("Cevap vermedi") gider; saf 1'e 1
  // aramada sohbete "Cevapsiz arama" kaydi duser.
  function scheduleRingTimeout(callId: string, toUserId: string) {
    setTimeout(() => {
      try {
        const call = getCall(callId);
        if (!call || !call.members.has(toUserId) || call.accepted.has(toUserId)) return;
        const targetSocketId = call.members.get(toUserId);
        const acceptedSocketIds = Array.from(call.members.entries())
          .filter(([uid]) => call.accepted.has(uid))
          .map(([, sid]) => sid);
        const wasOneToOne = call.members.size === 2;
        const isVideo = call.isVideo;
        // "ended": arama tamamen bitti mi (grup aramasinda digerleri hala
        // calarken/icerideyken bitmez) - istemci ekrani buna gore kapatir.
        const ended = removeMember(callId, toUserId)?.callDeleted ?? true;
        if (targetSocketId) io.to(targetSocketId).emit("call:cancelled", { callId, reason: "timeout" });
        for (const sid of acceptedSocketIds) io.to(sid).emit("call:declined", { callId, userId: toUserId, reason: "timeout", ended });
        if (wasOneToOne && myDb && myUserId) logCallMessage(toUserId, isVideo, "missed").catch(() => {});
      } catch (err) {
        console.warn("Arama zaman asimi islenemedi:", (err as Error).message);
      }
    }, CALL_RING_TIMEOUT_MS);
  }

  // ---- DM sesli/goruntulu arama sinyallesmesi (1'e 1 VE grup) ----
  // Sunucu burada GERCEK ses/goruntu akisini HIC TASIMAZ - sadece
  // istemcilerin birbirini "calma" asamasinda bulmasini ve ardindan
  // WebRTC'nin kendi SDP teklif/cevap + ICE aday mesajlarini DOGRU kisiye
  // ILETMEYI saglar (bkz. calls.ts basindaki "mesh" aciklamasi). Asil medya,
  // kabul edildikten sonra CIHAZLAR ARASINDA DOGRUDAN (peer-to-peer) akar.
  // Ayarlar > Gizlilik > "Kimler Arayabilir" (profiles.call_restriction,
  // bkz. migration 0062): "none" kimse arayamaz, "friends" sadece
  // arkadaslar. Engellemis/engellenmis biri de arayamaz.
  async function canCallUser(toUserId: string): Promise<boolean> {
    const status = await getFriendStatus(myDb!, toUserId);
    if (status === "blocked") return false;
    const { data } = await myDb!.from("profiles").select("call_restriction").eq("id", toUserId).maybeSingle();
    const restriction = (data?.call_restriction as string | undefined) || "everyone";
    if (restriction === "none") return false;
    if (restriction === "friends") return status === "friends";
    return true;
  }

  socket.on(
    "call:invite",
    async ({ toUserId, isVideo, retry }: { toUserId: string; isVideo: boolean; retry?: boolean }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(toUserId, 200) || !isBoolean(isVideo)) return ack?.({ ok: false });
      if (toUserId === myUserId) return ack?.({ ok: false, error: "Kendini arayamazsin." });
      if (isUserBusy(myUserId!)) return ack?.({ ok: false, error: "Zaten bir aramadasin.", code: "self_busy" });
      if (!(await canCallUser(toUserId))) return ack?.({ ok: false, error: "Bu kullanıcı aramaları kabul etmiyor.", code: "call_restricted" });
      const peerSocketId = getSocketIdForUser(toUserId);
      if (!peerSocketId) {
        // Karsi taraf su an baglanmamis (uygulama kapali/arka planda) - GERCEK
        // zamanli calma yapamayiz ama en azindan kacirdigi aramadan push
        // bildirimiyle haberdar olsun (bkz. notifications.ts, DM/arkadaslik
        // istegiyle AYNI mekanizma - Expo Push API).
        // Arayan, kisi cevrim ici olana kadar daveti araliklarla yeniden
        // dener (ekranda "Araniyor..."). Bildirim sadece ILK denemede gider.
        if (retry !== true) {
          notifyIfOffline(
            myDb!,
            toUserId,
            false,
            myName,
            `${myName} seni ${isVideo ? "görüntülü" : "sesli"} aradı`,
            "calls"
          ).catch(() => {});
        }
        return ack?.({ ok: false, error: "Kullanici su an cevrimdisi.", code: "offline" });
      }
      if (isUserBusy(toUserId)) return ack?.({ ok: false, error: "Kullanici su an baska bir aramada.", code: "busy" });
      if (!allow("call:invite", 10, 30_000)) return ack?.({ ok: false, error: "Cok fazla arama denemesi, biraz bekle.", code: "rate" });
      const callerProfile = await getPublicProfile(myDb!, myUserId!);
      const call = startCall(myUserId!, socket.id, toUserId, peerSocketId, isVideo);
      ack?.({ ok: true, callId: call.callId });
      scheduleRingTimeout(call.callId, toUserId);
      io.to(peerSocketId).emit("call:incoming", {
        callId: call.callId,
        fromUserId: myUserId,
        fromName: callerProfile?.name || myName,
        fromAvatarUrl: callerProfile?.avatarUrl ?? null,
        fromHandle: callerProfile?.handle ?? null,
        isVideo,
        existingMembers: [],
      });
    }
  );

  // Aranan kisi sure boyunca hic cevrim ici olmadi (arama ona hic ulasmadi):
  // sohbete "Cevapsiz arama" kaydi duser.
  socket.on("call:unreached", ({ toUserId, isVideo }: { toUserId: string; isVideo: boolean }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(toUserId, 200) || !isBoolean(isVideo)) return ack?.({ ok: false });
    if (toUserId === myUserId || !allow("call:unreached", 5, 60_000)) return ack?.({ ok: false });
    ack?.({ ok: true });
    logCallMessage(toUserId, isVideo, "missed").catch(() => {});
  });

  // "Arama Ekle" - zaten aramada (kabul etmis) biri yeni bir kisiyi ayni
  // aramaya davet eder. Yeni kisiye, aramada ZATEN KABUL ETMIS olan herkesin
  // profili (existingMembers) de gonderilir - kabul ederse mesh baglantisini
  // bu listedeki HERKESLE kuracak (bkz. call:accept altindaki ack).
  socket.on(
    "call:group-add",
    async ({ callId, toUserId }: { callId: string; toUserId: string }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(callId, 100) || !isNonEmptyString(toUserId, 200)) {
        return ack?.({ ok: false });
      }
      const call = getCall(callId);
      if (!call || !call.accepted.has(myUserId!)) return ack?.({ ok: false, error: "Bu aramada degilsin." });
      if (call.members.has(toUserId)) return ack?.({ ok: false, error: "Bu kisi zaten aramada." });
      if (toUserId === myUserId) return ack?.({ ok: false });
      if (!(await canCallUser(toUserId))) return ack?.({ ok: false, error: "Bu kullanıcı aramaları kabul etmiyor.", code: "call_restricted" });
      const peerSocketId = getSocketIdForUser(toUserId);
      if (!peerSocketId) {
        notifyIfOffline(myDb!, toUserId, false, myName, `${myName} seni bir aramaya ekledi`, "calls").catch(() => {});
        return ack?.({ ok: false, error: "Kullanici su an cevrimdisi.", code: "offline" });
      }
      if (isUserBusy(toUserId)) return ack?.({ ok: false, error: "Kullanici su an baska bir aramada.", code: "busy" });
      if (!allow("call:invite", 10, 30_000)) return ack?.({ ok: false, error: "Cok fazla arama denemesi, biraz bekle.", code: "rate" });
      const inviterProfile = await getPublicProfile(myDb!, myUserId!);
      addMember(callId, toUserId, peerSocketId);
      const existingProfiles = await profilesFor(myDb!, Array.from(call.accepted));
      ack?.({ ok: true });
      scheduleRingTimeout(callId, toUserId);
      io.to(peerSocketId).emit("call:incoming", {
        callId,
        fromUserId: myUserId,
        fromName: inviterProfile?.name || myName,
        fromAvatarUrl: inviterProfile?.avatarUrl ?? null,
        fromHandle: inviterProfile?.handle ?? null,
        isVideo: call.isVideo,
        existingMembers: Array.from(call.accepted).map((uid) => ({
          userId: uid,
          name: existingProfiles.get(uid)?.name || "Kullanici",
          avatarUrl: existingProfiles.get(uid)?.avatarUrl ?? null,
        })),
      });
    }
  );

  socket.on("call:accept", async ({ callId }: { callId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(callId, 100)) return ack?.({ ok: false });
    if (!allow("call:lifecycle", 20, 60_000)) return ack?.({ ok: false, error: "Cok fazla deneme, biraz bekle." });
    const call = getCall(callId);
    if (!call || !call.members.has(myUserId!)) return ack?.({ ok: false, error: "Bu arama artik gecerli degil." });
    // Bu hesap aramayi baska bir cihazinda zaten actiysa ikinci kez acilamaz.
    if (call.accepted.has(myUserId!)) return ack?.({ ok: false, error: "Bu arama baska bir cihazinda acildi." });
    const existingAcceptedIds = Array.from(call.accepted);
    acceptCall(callId, myUserId!, socket.id);
    // Diger cihazlarimda zil sussun.
    socket.to(userRoom(myUserId!)).emit("call:cancelled", { callId, reason: "answeredElsewhere" });
    const existingProfiles = await profilesFor(myDb!, existingAcceptedIds);
    ack?.({
      ok: true,
      isVideo: call.isVideo,
      existingMembers: existingAcceptedIds.map((uid) => ({
        userId: uid,
        name: existingProfiles.get(uid)?.name || "Kullanici",
        avatarUrl: existingProfiles.get(uid)?.avatarUrl ?? null,
      })),
    });
    const myProfile = await getPublicProfile(myDb!, myUserId!);
    for (const uid of existingAcceptedIds) {
      const sid = call.members.get(uid);
      if (sid) {
        io.to(sid).emit("call:peer-joined", {
          callId,
          userId: myUserId,
          name: myProfile?.name || myName,
          avatarUrl: myProfile?.avatarUrl ?? null,
        });
      }
    }
  });

  // Baglantisi kopup geri gelen kisi aramaya kaldigi yerden doner: uyeligi
  // yeni baglantiya tasinir (sinyaller artik ona gider) ve digerlerine
  // haber verilir ki ses/goruntu yolunu yeniden kursunlar.
  socket.on("call:rejoin", ({ callId }: { callId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(callId, 100)) return ack?.({ ok: false });
    if (!allow("call:lifecycle", 20, 60_000)) return ack?.({ ok: false });
    const call = getCall(callId);
    if (!call || !call.accepted.has(myUserId!)) return ack?.({ ok: false });
    call.members.set(myUserId!, socket.id);
    ack?.({ ok: true });
    for (const [uid, sid] of call.members) {
      if (uid !== myUserId && call.accepted.has(uid)) io.to(sid).emit("call:peer-rejoined", { callId, userId: myUserId });
    }
  });

  socket.on("call:decline", ({ callId }: { callId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(callId, 100)) return ack?.({ ok: false });
    if (!allow("call:lifecycle", 20, 60_000)) return ack?.({ ok: false });
    const call = getCall(callId);
    if (!call || !call.members.has(myUserId!) || call.accepted.has(myUserId!)) return ack?.({ ok: false });
    const inviterSocketIds = Array.from(call.members.entries())
      .filter(([uid]) => call.accepted.has(uid))
      .map(([, sid]) => sid);
    // Saf 1'e 1 (grup aramasi degil) - cevapsiz arama kaydi icin DM karsisi.
    const otherUserId =
      call.members.size === 2 ? Array.from(call.members.keys()).find((uid) => uid !== myUserId) : undefined;
    const isVideo = call.isVideo;
    const ended = removeMember(callId, myUserId!)?.callDeleted ?? true;
    ack?.({ ok: true });
    // Bir cihazimda reddettim: diger cihazlarimda da zil sussun.
    socket.to(userRoom(myUserId!)).emit("call:cancelled", { callId, reason: "declinedElsewhere" });
    for (const sid of inviterSocketIds) io.to(sid).emit("call:declined", { callId, userId: myUserId, ended });
    if (otherUserId) logCallMessage(otherUserId, isVideo, "missed").catch(() => {});
  });

  socket.on("call:cancel", ({ callId }: { callId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(callId, 100)) return ack?.({ ok: false });
    if (!allow("call:lifecycle", 20, 60_000)) return ack?.({ ok: false });
    const call = getCall(callId);
    if (!call || !call.accepted.has(myUserId!)) return ack?.({ ok: false });
    // Henuz cevap vermemis (accepted olmayan) herkesi aramadan cikar, geri
    // kalan (zaten kabul etmis) kisilere dokunma - "cancel" SADECE kendi
    // cevapsiz davetini geri cekmek icindir.
    const pendingIds = Array.from(call.members.keys()).filter((uid) => !call.accepted.has(uid));
    // Saf 1'e 1 (grup aramasi degil) - cevapsiz arama kaydi icin DM karsisi.
    const otherUserId = call.members.size === 2 && pendingIds.length === 1 ? pendingIds[0] : undefined;
    const isVideo = call.isVideo;
    for (const uid of pendingIds) {
      const sid = call.members.get(uid);
      removeMember(callId, uid);
      if (sid) io.to(sid).emit("call:cancelled", { callId });
    }
    ack?.({ ok: true });
    if (otherUserId) logCallMessage(otherUserId, isVideo, "missed").catch(() => {});
  });

  socket.on("call:end", ({ callId }: { callId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(callId, 100)) return ack?.({ ok: false });
    if (!allow("call:lifecycle", 20, 60_000)) return ack?.({ ok: false });
    const call = getCall(callId);
    if (!call || !call.members.has(myUserId!)) return ack?.({ ok: false });
    const remainingBefore = Array.from(call.members.entries()).filter(([uid]) => uid !== myUserId);
    // Saf 1'e 1 (grup aramasi degil) - arama kaydi icin DM karsisi + sure.
    const otherUserId = call.members.size === 2 && remainingBefore.length === 1 ? remainingBefore[0][0] : undefined;
    const isVideo = call.isVideo;
    const connectedAt = call.connectedAt;
    const result = removeMember(callId, myUserId!);
    ack?.({ ok: true });
    for (const [uid, sid] of remainingBefore) {
      io.to(sid).emit("call:peer-left", { callId, userId: myUserId });
      // Cikisin ardindan SADECE 1 kisi kaldiysa, o kisiye de "call:ended"
      // gonderip yalniz kalan bir arama ekraninda takili kalmasini onle.
      if (result?.lastRemainingUserId === uid) io.to(sid).emit("call:ended", { callId });
    }
    if (otherUserId) {
      if (connectedAt) logCallMessage(otherUserId, isVideo, "completed", Date.now() - connectedAt).catch(() => {});
      else logCallMessage(otherUserId, isVideo, "missed").catch(() => {});
    }
  });

  // WebRTC'nin kendi SDP teklif/cevap + ICE aday mesajlari - sunucu bunlarin
  // ICERIGINI hic ANLAMAZ/degistirmez, sadece callId + toUserId'nin
  // GERCEKTEN bu aramaya ait oldugunu dogrulayip oldugu gibi DOGRU kisiye
  // iletir (relay). Grup aramasinda ayni callId icinde birden fazla eslesme
  // (her katilimci cifti) oldugu icin hedef HER ZAMAN toUserId ile belirtilir.
  socket.on(
    "call:webrtc-offer",
    (
      { callId, toUserId, sdp, pubKey }: { callId: string; toUserId: string; sdp: unknown; pubKey?: string },
      ack
    ) => {
      if (!requireAuth(ack) || !isNonEmptyString(callId, 100) || !isNonEmptyString(toUserId, 200)) {
        return ack?.({ ok: false });
      }
      // Grup aramada her yeni katilim N-1 teklif gonderebildigi icin (mesh
      // fan-out) bu limit webrtc-ice'tan daha dusuk ama normal kullanimi asla
      // engellemeyecek kadar comert (bkz. calls.ts basindaki mesh aciklamasi).
      if (!allow("call:webrtc-sdp", 60, 10_000)) return ack?.({ ok: false });
      const call = getCall(callId);
      const targetSocketId = call?.members.get(toUserId);
      if (!call || !call.members.has(myUserId!) || !targetSocketId) return ack?.({ ok: false });
      ack?.({ ok: true });
      // pubKey: UCTAN UCA sifreleme icin gonderenin GECICI ECDH acik
      // anahtari (bkz. mobile/src/utils/callEncryption.ts) - bu sunucu
      // sadece opak bir metin olarak TASIR, hic cozumlemez/saklamaz; ortak
      // simetrik anahtar SADECE iki istemcinin kendi taraflarinda turetilir.
      io.to(targetSocketId).emit("call:webrtc-offer", { callId, fromUserId: myUserId, sdp, pubKey });
    }
  );

  socket.on(
    "call:webrtc-answer",
    (
      { callId, toUserId, sdp, pubKey }: { callId: string; toUserId: string; sdp: unknown; pubKey?: string },
      ack
    ) => {
      if (!requireAuth(ack) || !isNonEmptyString(callId, 100) || !isNonEmptyString(toUserId, 200)) {
        return ack?.({ ok: false });
      }
      if (!allow("call:webrtc-sdp", 60, 10_000)) return ack?.({ ok: false });
      const call = getCall(callId);
      const targetSocketId = call?.members.get(toUserId);
      if (!call || !call.members.has(myUserId!) || !targetSocketId) return ack?.({ ok: false });
      ack?.({ ok: true });
      io.to(targetSocketId).emit("call:webrtc-answer", { callId, fromUserId: myUserId, sdp, pubKey });
    }
  );

  socket.on(
    "call:webrtc-ice",
    ({ callId, toUserId, candidate }: { callId: string; toUserId: string; candidate: unknown }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(callId, 100) || !isNonEmptyString(toUserId, 200)) {
        return ack?.({ ok: false });
      }
      // ICE adaylari normal kullanimda bile peer basina onlarca olabilir
      // (her network arayuzu/port icin ayri aday) - bu yuzden daha comert
      // ama yine de SINIRLI bir limit (bkz. yukaridaki webrtc-sdp aciklamasi).
      if (!allow("call:webrtc-ice", 300, 10_000)) return ack?.({ ok: false });
      const call = getCall(callId);
      const targetSocketId = call?.members.get(toUserId);
      if (!call || !call.members.has(myUserId!) || !targetSocketId) return ack?.({ ok: false });
      ack?.({ ok: true });
      io.to(targetSocketId).emit("call:webrtc-ice", { callId, fromUserId: myUserId, candidate });
    }
  );

  // Ekran paylasimi/kamera acik-kapali gibi "durum" bilgisi (medyanin
  // kendisi degil) - GERCEK video track'i zaten WebRTC ile dogrudan
  // (peer-to-peer) akiyor, bu sadece "su an gordugun goruntu KAMERA mi yoksa
  // EKRAN mi" gibi yardimci bir METADATA mesaji. Aramadaki HERKESE (sadece
  // tek bir toUserId'ye degil) yayinlanir - bkz. call:webrtc-* 'in aksine
  // burada hedef yok, cunku grup aramasinda herkesin bilmesi gerekir.
  socket.on(
    "call:state",
    (
      { callId, sharingScreen, micOn, cameraOn }: { callId: string; sharingScreen: boolean; micOn?: boolean; cameraOn?: boolean },
      ack
    ) => {
      if (!requireAuth(ack) || !isNonEmptyString(callId, 100) || !isBoolean(sharingScreen)) return ack?.({ ok: false });
      if (!allow("call:state", 20, 10_000)) return ack?.({ ok: false });
      const call = getCall(callId);
      if (!call || !call.members.has(myUserId!)) return ack?.({ ok: false });
      ack?.({ ok: true });
      for (const [uid, sid] of call.members) {
        if (uid !== myUserId) {
          io.to(sid).emit("call:state", {
            callId,
            userId: myUserId,
            sharingScreen,
            // Mikrofon/kamera acik mi - sadece gercek true/false ise iletilir.
            ...(isBoolean(micOn) ? { micOn } : {}),
            ...(isBoolean(cameraOn) ? { cameraOn } : {}),
          });
        }
      }
    }
  );

  socket.on(
    "room:create",
    async (
      { name, isPublic, source }: { name: string; isPublic?: boolean; source: MediaSource },
      ack
    ) => {
      if (!isValidMediaSource(source)) return ack?.({ ok: false, error: "Gecersiz medya kaynagi." });
      if (!isOptionalString(name, 60)) return ack?.({ ok: false, error: "Gecersiz isim." });
      if (isPublic !== undefined && !isBoolean(isPublic)) return ack?.({ ok: false, error: "Gecersiz istek." });
      if (!allow("room:create", 10, 60_000)) return ack?.({ ok: false, error: "Cok fazla oda acildi, biraz bekle." });
      const hostProfile = myUserId && myDb ? await getPublicProfile(myDb, myUserId) : null;
      // Ayarlar > Oda Ayarlari'ndaki baslangic degerleri. Ayri sorgu: sutun
      // (migration 0063) henuz yoksa oda yine eski varsayilanlarla acilsin.
      let roomDefaults: { privacy?: PrivacyLevel; playbackMode?: PlaybackMode; micOpenToAll?: boolean } | null = null;
      if (myUserId && myDb) {
        try {
          const raw = (await getMyPrivateSettings(myDb, myUserId)).room_defaults;
          if (raw && typeof raw === "object") {
            roomDefaults = {
              privacy: ["open", "nearby", "friends", "invite"].includes(raw.privacy as string) ? (raw.privacy as PrivacyLevel) : undefined,
              playbackMode: ["leader", "playOnly", "autoplay", "vote"].includes(raw.playbackMode as string)
                ? (raw.playbackMode as PlaybackMode)
                : undefined,
              // Baslangicta ACIK; yalnizca kullanici Oda Ayarlarinda kapattiysa kapali.
              micOpenToAll: raw.micOpenToAll !== false,
            };
          }
        } catch {
          roomDefaults = null;
        }
      }
      // Oda, icerik secilmeden var olamaz - odanin/kartin ismi de secilen
      // icerigin ismi (source.label) oluyor, ayri bir oda basligi girilmiyor.
      const room = createRoom(
        socket.id,
        roomDisplayName(name, "Host"),
        { isPublic, source },
        myUserId,
        myCountry,
        hostProfile?.avatarUrl ?? null,
        hostProfile?.defaultAutoTranslate ?? false,
        undefined,
        myCity,
        hostProfile?.handle ?? null,
        roomDefaults
      );
      voiceLeave();
      currentRoomCode = room.code;
      socket.join(room.code);
      ack?.({ ok: true, room: roomToPublicState(room) });
      broadcastRoomsList();
      // room:join'deki "katildi" mesaji ve diger video degisimlerindeki
      // "nowPlaying" karti ile AYNI - host yeni bir oda actiginda da sohbetin
      // basinda hem "katildi" hem "simdi X oynatiliyor" kartlari gorunsun diye
      // (eskiden room:create HICBIR sohbet mesaji GONDERMIYORDU).
      // source.label BOS olabilir (yukaridaki logRoomEvent uyarisiyla AYNI
      // sebep) - room.title HER ZAMAN dolu (createRoom icinde garantili).
      const createTitle = room.title;
      io.to(room.code).emit("room:chat", {
        system: true,
        kind: "joined",
        targetSocketId: socket.id,
        targetName: name || myName || "Host",
        targetAvatarUrl: hostProfile?.avatarUrl ?? null,
        text: `${name || myName || "Host"} odaya katildi.`,
        ts: Date.now(),
      });
      // Oda ILK acildiginda da ayar kartlari duser (gizlilik, oynatma modu,
      // sesli sohbet) - sonradan degistirilince cikanlarla AYNI kartlar;
      // boylece odaya giren, odanin hangi ayarlarla acildigini sohbette
      // gorur. settingInitial: kartta "... degistirdi" yazilmaz.
      // Kartlar kurulum suresi (ROOM_SETUP_MS) BITINCE duser: o surede kurucu
      // gizliligi/komutayi hizli kartlardan degistirir, sohbete her dokunusta
      // ayri kart dusmez; sure bitince SON haliyle bir kez yazilir. Sure
      // bitince oda Kesif'te de gorunur olur (bkz. rooms.ts inRoomSetup).
      const setupCode = room.code;
      setTimeout(() => {
      const room = getRoom(setupCode);
      if (!room) return;
      broadcastRoomsList();
      const initialSettings: Array<[string, string, string, string]> = [
        ["privacy", "Gizlilik", PRIVACY_LABEL[room.privacy], room.privacy],
        ["playbackMode", "Oynatma modu", PLAYBACK_MODE_LABEL[room.playbackMode], room.playbackMode],
        ["micOpenToAll", "Sesli Sohbet", room.micOpenToAll ? "Açık" : "Kapalı", room.micOpenToAll ? "open" : "closed"],
      ];
      for (const [settingKey, settingLabel, settingValue, settingRawValue] of initialSettings) {
        io.to(room.code).emit("room:chat", {
          system: true,
          kind: "settings",
          settingInitial: true,
          byName: name || myName || "Host",
          byAvatarUrl: hostProfile?.avatarUrl ?? null,
          settingLabel,
          settingValue,
          settingKey,
          settingRawValue,
          text: `${settingLabel}: ${settingValue}`,
          ts: Date.now(),
        });
      }
      }, ROOM_SETUP_MS + 50);
      io.to(room.code).emit("room:chat", {
        system: true,
        kind: "nowPlaying",
        ...nowPlayingMedia(room.playback.source),
        title: createTitle,
        byName: name || myName || "Host",
        byAvatarUrl: hostProfile?.avatarUrl ?? null,
        nowPlayingReason: "picked",
        text: `Simdi ${createTitle} oynatiliyor`,
        ts: Date.now(),
      });
      if (myDb && myUserId)
        // DIKKAT: source.label BOS olabilir (orn. ozel bir URL yapistirilip
        // baslik otomatik tespit edilemediginde) - room.title ise HER ZAMAN
        // dolu (createRoom icinde "source.label || hostName'in odasi" diye
        // garantileniyor). Bunun yerine source.label kullanilirsa media_label
        // null kalir ve get_user_room_history bu kaydi SESSIZCE atlar - "izledim
        // ama Gecmis'te gorunmuyor" hatasina yol acar.
        logRoomEvent(myDb, myUserId, room.code, "create", room.title, {
          participantCount: room.participants.size,
          coverUrl: source.coverUrl,
          type: source.type,
          url: source.url,
        }).catch(() => {});
    }
  );

  // Karta uzun basinca acilan oda onizleme ekrani icin - odaya KATILMADAN
  // (socket.join yok, oda katilimci sayisini etkilemez) mevcut katilimcilarin
  // gercek isim/handle/avatar/ulke bilgilerini tek sorguda getirir.
  socket.on("room:participants", async ({ code }: { code: string }, ack) => {
    if (!isNonEmptyString(code, 12)) return ack?.({ ok: false, error: "Oda bulunamadi." });
    const room = getRoom(code);
    // Odadan atilan kisi icin oda "yok" gibi davranir (bkz. Room.bannedUserIds).
    if (!room || isBannedFromRoom(room, myUserId)) return ack?.({ ok: false, error: "Oda bulunamadi." });

    const participants = Array.from(room.participants.values());
    const userIds = participants.map((p) => p.userId).filter((id): id is string => Boolean(id));
    const db = myDb || publicReadClient();
    const profiles = db ? await profilesFor(db, userIds) : new Map();

    ack?.({
      ok: true,
      participantCount: participants.length,
      participants: participants.map((p) => {
        const profile = p.userId ? profiles.get(p.userId) : undefined;
        return {
          userId: p.userId ?? null,
          name: profile?.name || p.name,
          handle: profile?.handle ?? null,
          avatarUrl: profile?.avatarUrl ?? null,
          country: profile?.country ?? null,
          isHost: p.isHost,
          isModerator: p.isModerator ?? false,
          muted: p.muted,
          camMuted: p.camMuted ?? false,
        };
      }),
    });
  });

  socket.on("room:join", async ({ code, name }: { code: string; name?: string }, ack) => {
    if (!isNonEmptyString(code, 12)) return ack?.({ ok: false, error: "Oda bulunamadi. Kodu kontrol et." });
    if (!isOptionalString(name, 60)) return ack?.({ ok: false, error: "Gecersiz isim." });
    if (!allow("room:join", 20, 60_000)) return ack?.({ ok: false, error: "Cok fazla deneme, biraz bekle." });

    const target = getRoom(code);
    if (!target) return ack?.({ ok: false, error: "Oda bulunamadi. Kodu kontrol et." });
    // Odadan atilan kisi (kod elinde olsa bile) tekrar giremez.
    if (isBannedFromRoom(target, myUserId)) return ack?.({ ok: false, error: "Bu odadan atildin, tekrar katilamazsin." });

    // GIZLILIK kontrolu: "invite" haric hepsi kod bilinse bile burada
    // engellenebilir - "invite" zaten Discover'da hic gorunmedigi icin
    // koda ulasmak basli basina davet sayilir.
    const hostId = hostUserIdOf(target);
    // DIKKAT: myUserId/hostId ikisi de null olabilir (giris yapmamis host'un
    // kendi odasi) - "host === ben" kontrolu SADECE gercek (dolu) bir id
    // eslesmesiyle gecerli olmali, iki null'u birbirine esit SAYMAMALI.
    const isHostIdentity = Boolean(myUserId) && myUserId === hostId;
    // Odadaki biri beni OZEL olarak davet ettiyse gizlilik kapisi bana
    // uygulanmaz (kullanici: "davetle herkes girebilsin") - arkadas olmasam
    // ya da uzakta olsam da girerim. Atilma yasagi yukarida zaten kontrol edildi.
    const isInvited = Boolean(myUserId) && Boolean(pendingInvites.get(myUserId!)?.has(target.code));
    if (isInvited) {
      // davetli: kapi kontrolu yok
    } else if (target.privacy === "friends" && !isHostIdentity) {
      if (!myUserId || !myDb) return ack?.({ ok: false, error: "Bu odaya katilmak icin giris yapmalisin." });
      // Discover'daki "Arkadas Cemberi" gorunurlugu artik SADECE host'un degil
      // odadaki HERHANGI bir katilimcinin arkadasiysa izin veriyor (bkz.
      // rooms.ts visibleToViewer) - bu kapi da AYNI kurala uymali, yoksa
      // "gorunuyor ama katilamiyorsun" gibi tutarsiz bir durum cikar.
      const myFriendIds = new Set((await listFriends(myDb, myUserId)).map((f) => f.userId));
      const hasFriendInRoom = Array.from(target.participants.values()).some((p) => p.userId && myFriendIds.has(p.userId));
      if (!hasFriendInRoom) return ack?.({ ok: false, error: "Bu oda sadece odadakilerin arkadaslarina acik." });
    } else if (target.privacy === "nearby" && !isHostIdentity) {
      // Discover'daki "Yakindakiler" kuraliyla AYNI: odadaki herhangi bir
      // katilimciya 150 km icinde olmalisin (konumun kapaliysa katilamazsin).
      if (!isRoomNearby(target, getSocketGps(socket.id))) {
        return ack?.({ ok: false, error: "Bu oda sadece yakinindaki (150 km) kullanicilara acik." });
      }
    }

    const joinProfile = myUserId && myDb ? await getPublicProfile(myDb, myUserId) : null;
    const joinAvatarUrl = joinProfile?.avatarUrl ?? null;
    const joinName = roomDisplayName(name, "Misafir");
    const room = joinRoom(code, socket.id, joinName, myUserId, joinAvatarUrl, joinProfile?.handle ?? null, myCountry, myCity);
    if (!room) {
      ack?.({ ok: false, error: "Oda bulunamadi. Kodu kontrol et." });
      return;
    }
    // "Son Zamanlarda" (bkz. recordTogether) - odada ZATEN bulunan diger
    // gercek kullanicilarla "simdi birlikteyiz" bilgisini karsilikli kaydet.
    if (myUserId) {
      for (const p of room.participants.values()) {
        if (p.socketId !== socket.id && p.userId && p.userId !== myUserId) {
          recordTogether(
            { userId: myUserId, name: myName, handle: joinProfile?.handle ?? null, avatarUrl: joinAvatarUrl },
            { userId: p.userId, name: p.name, handle: p.handle ?? null, avatarUrl: p.avatarUrl ?? null }
          );
        }
      }
    }
    // Ayni hesap bu odada BASKA bir cihazla zaten varsa odada iki ayri kisi
    // gibi gorunmesin: koltuk (liderlik/moderatorluk dahil) yeni cihaza
    // gecer, eski cihaz odadan cikarilir ve "baska cihazinda acildi" uyarisi
    // alir. Kisa bir baglanti kopmasindan sonra ayni cihazin geri donmesi de
    // ayni yoldan sessizce cozulur.
    let tookOverSeat = false;
    if (myUserId) {
      const mine = room.participants.get(socket.id);
      for (const old of Array.from(room.participants.values())) {
        if (!mine || old.socketId === socket.id || old.userId !== myUserId) continue;
        if (old.isHost) transferHost(room, old.socketId, socket.id);
        if (old.isModerator) mine.isModerator = true;
        mine.joinedAtMs = old.joinedAtMs;
        leaveRoom(room.code, old.socketId);
        io.sockets.sockets.get(old.socketId)?.leave(room.code);
        io.to(old.socketId).emit("room:replaced");
        const oldVoice = voiceRooms.get(room.code);
        if (oldVoice?.delete(old.socketId)) {
          if (oldVoice.size === 0) voiceRooms.delete(room.code);
          for (const other of oldVoice.keys()) io.to(other).emit("voice:peer-left", { socketId: old.socketId });
          emitRoomMics(room.code);
        }
        tookOverSeat = true;
      }
    }
    // Asil kurucu geri donduyse (cikmis ya da baglantisi dusmus, kuruculugu
    // kimseye kendi eliyle vermemis) kuruculuk ona geri doner.
    const founderRestored = restoreFounder(room, socket.id);
    voiceLeave();
    currentRoomCode = room.code;
    socket.join(room.code);
    ack?.({ ok: true, room: roomToPublicState(room) });
    broadcastRoom(room.code);
    broadcastRoomsList();
    if (!tookOverSeat) io.to(room.code).emit("room:chat", {
      system: true,
      kind: "joined",
      targetSocketId: socket.id,
      // Eskiden uygulamanin gonderdigi isim (cogu zaman bos) kullaniliyor ve
      // giris yapmis kisi icin bile "Misafir odaya katildi" yaziyordu.
      targetName: joinName,
      targetAvatarUrl: joinAvatarUrl,
      text: `${joinName} odaya katildi.`,
      ts: Date.now(),
    });
    if (founderRestored) io.to(room.code).emit("room:chat", {
      system: true,
      kind: "roomEvent",
      roomEvent: "hostTransferred",
      targetSocketId: socket.id,
      targetName: joinName,
      text: `${joinName} geri dondu, yeniden kurucu.`,
      ts: Date.now(),
    });
    if (myDb && myUserId)
      // room.title (yukaridaki "create" ile ayni sebep) - source.label BOS
      // olabilir, room.title HER ZAMAN dolu.
      logRoomEvent(myDb, myUserId, room.code, "join", room.title, {
        participantCount: room.participants.size,
        coverUrl: room.playback.source?.coverUrl,
        type: room.playback.source?.type,
        url: room.playback.source?.url,
      }).catch(() => {});
  });

  socket.on("room:leave", () => {
    handleLeave();
  });

  socket.on("disconnect", () => {
    setSocketGps(socket.id, null);
    // Odada TEK kisi varken baglanti bir an koparsa oda hemen kapanmasin:
    // SOLO_ROOM_GRACE_MS kadar bekle. Kisi bu surede geri gelirse (istemci
    // yeniden baglaninca "room:join" yollar; ayni hesap oldugu icin koltugu
    // devralir) oda, video ve sira aynen kalir. Gelmezse oda kapanir.
    const soloRoom = currentRoomCode && myUserId ? getRoom(currentRoomCode) : undefined;
    if (soloRoom && soloRoom.participants.size === 1 && soloRoom.participants.has(socket.id)) {
      const graceCode = soloRoom.code;
      voiceLeave();
      setTimeout(() => {
        if (getRoom(graceCode)?.participants.has(socket.id)) handleLeave();
      }, SOLO_ROOM_GRACE_MS).unref();
    } else {
      handleLeave();
    }
    if (myUserId) {
      // Aramayi SADECE bu cihaz tasiyorsa bitir. Ayni hesabin baska bir
      // cihazi aramadaysa (ya da zil hala baska cihazlarinda caliyorsa) bu
      // cihazin kapanmasi aramayi etkilemez.
      const myCall = getCallForUser(myUserId);
      const myCallSocket = myCall?.members.get(myUserId);
      const otherDevices = getSocketIdsForUser(myUserId).filter((sid) => sid !== socket.id);
      const callIsOnThisDevice = myCallSocket === socket.id || (myCallSocket === userRoom(myUserId) && otherDevices.length === 0);
      // Baglantisi kopan kisiyi aramadan cikarir ve digerlerine bildirir.
      const dropFromCall = (userId: string) => {
        const result = endCallForUser(userId);
        if (result) {
          for (const [uid, sid] of result.call.members) {
            io.to(sid).emit("call:peer-left", { callId: result.call.callId, userId: userId, reason: "disconnected" });
            if (result.lastRemainingUserId === uid) {
              io.to(sid).emit("call:ended", { callId: result.call.callId, reason: "disconnected" });
            }
          }
          // Baglanti kopunca da (uygulama kapandi/ag gitti) saf 1'e 1 aramalar
          // icin ayni arama kaydi - call:end ile AYNI mantik.
          if (result.call.members.size === 1 && result.lastRemainingUserId) {
            const otherUserId = result.lastRemainingUserId;
            const isVideo = result.call.isVideo;
            const connectedAt = result.call.connectedAt;
            if (connectedAt) logCallMessage(otherUserId, isVideo, "completed", Date.now() - connectedAt).catch(() => {});
            else logCallMessage(otherUserId, isVideo, "missed").catch(() => {});
          }
        }
      };
      if (callIsOnThisDevice && myCall) {
        // Aramayi KABUL ETMIS (gercekten konusan) biri kopunca hemen
        // cikarilmaz: geri gelmesi icin beklenir. Beklerken baska bir
        // baglantiyla geri geldiyse (call:rejoin) uyeligi yeni baglantiya
        // tasinmistir, o zaman dokunulmaz. Henuz calan (kabul etmemis) biri
        // kopunca beklenmez.
        if (myCall.accepted.has(myUserId) && myCallSocket === socket.id) {
          const droppedUserId = myUserId;
          const droppedCallId = myCall.callId;
          const droppedSocketId = socket.id;
          for (const [uid, sid] of myCall.members) {
            if (uid !== droppedUserId) io.to(sid).emit("call:peer-reconnecting", { callId: droppedCallId, userId: droppedUserId });
          }
          setTimeout(() => {
            const call = getCall(droppedCallId);
            if (call && call.members.get(droppedUserId) === droppedSocketId) dropFromCall(droppedUserId);
          }, CALL_RECONNECT_GRACE_MS).unref();
        } else {
          dropFromCall(myUserId);
        }
      }
    }
    removeOnlineBySocket(socket.id);
    // "Son gorulme" - kullanicinin BASKA acik baglantisi kalmadiysa su ani
    // kaydet (bkz. 0067_presence.sql touch_last_seen). Basarisiz olursa
    // (orn. migration uygulanmamis) sessizce gecilir.
    if (myUserId && myDb && !getSocketIdForUser(myUserId)) {
      Promise.resolve(myDb.rpc("touch_last_seen")).catch(() => {});
    }
    connectionMeta.delete(socket.id);
  });

  function handleLeave() {
    voiceLeave();
    if (!currentRoomCode) return;
    // leaveRoom() katilimciyi room.participants'tan SILER - ismi/avatarini
    // "ayrildi" karti icin SILINMEDEN ONCE alalim (bkz. room:create/room:join
    // "joined" karti - ayni desen).
    const leavingParticipant = getRoom(currentRoomCode)?.participants.get(socket.id);
    const { room, newHostId, roomDeleted } = leaveRoom(currentRoomCode, socket.id);
    const code = currentRoomCode;
    currentRoomCode = null;
    if (myDb && myUserId) logRoomEvent(myDb, myUserId, code, "leave").catch(() => {});
    if (roomDeleted || !room) {
      clearPollTimer(code);
      return;
    }
    if (leavingParticipant) {
      io.to(code).emit("room:chat", {
        system: true,
        kind: "left",
        targetSocketId: socket.id,
        targetName: leavingParticipant.name || "Misafir",
        targetAvatarUrl: leavingParticipant.avatarUrl ?? null,
        text: `${leavingParticipant.name || "Misafir"} odadan ayrildi.`,
        ts: Date.now(),
      });
    }
    if (newHostId) {
      const newHostName = room.participants.get(newHostId)?.name || "Misafir";
      io.to(code).emit("room:chat", {
        system: true,
        kind: "roomEvent",
        roomEvent: "hostTransferred",
        targetSocketId: newHostId,
        targetName: newHostName,
        text: `Kurucu ayrildi, ${newHostName} artik kurucu.`,
        ts: Date.now(),
      });
    }
    broadcastRoom(code);
    broadcastRoomsList();
  }

  socket.on(
    "playback:update",
    (update: { source?: MediaSource | null; isPlaying?: boolean; positionSeconds?: number; durationSeconds?: number; atMs?: number }) => {
      if (!currentRoomCode) return;
      if (!update || typeof update !== "object") return;
      if (!allow("playback:update", 150, 10_000)) return;
      if (update.source && !isValidMediaSource(update.source)) return;
      if (update.isPlaying !== undefined && !isBoolean(update.isPlaying)) return;
      if (update.positionSeconds !== undefined && !isFiniteNumber(update.positionSeconds, 0, 10_000_000)) return;
      if (update.durationSeconds !== undefined && !isFiniteNumber(update.durationSeconds, 0, 10_000_000)) return;
      const room = getRoom(currentRoomCode);
      if (!room) return;
      // Lider "siradaki" tusuyla videoyu bitirirse (source: null) oda
      // videosuz KALMAZ: video durur, "bitti" olur, secme ekrani acilir.
      if (update.source === null) {
        const canEnd = isHost(room, socket.id) || (room.playbackMode === "leader" && isModerator(room, socket.id));
        if (!canEnd || !room.playback.source) return;
        endCurrentVideo(room);
        startCountdownIfDue(room, currentRoomCode);
        broadcastRoom(currentRoomCode);
        return;
      }
      const applied = updatePlayback(room, socket.id, update);
      // Hassas senkron: istemci saniyeyi OLCTUGU ani (sunucu saatiyle)
      // bildirdiyse o an esas alinir; yoksa mesajin yolda gecirdigi sure
      // kadar herkes geride kalirdi. Yalnizca makul (son 2 sn icindeki,
      // gelecekte olmayan) degerler kabul edilir.
      if (applied && update.source === undefined && update.positionSeconds !== undefined && typeof update.atMs === "number" && Number.isFinite(update.atMs)) {
        const age = Date.now() - update.atMs;
        if (age >= 0 && age <= 2000) room.playback.updatedAtMs = update.atMs;
      }
      if (applied) {
        broadcastRoom(currentRoomCode);
        if (update.source !== undefined) broadcastRoomsList();
        // Rave'deki gibi: yeni bir medya secildiginde sohbet akisina
        // "Simdi X oynatiliyor" seklinde zengin (kalin basliklı) bir sistem
        // mesaji dusuyor - istemci "kind: nowPlaying" ile kalp butonu da ekliyor.
        if (update.source) {
          const title = update.source.label || update.source.type;
          const byName = room.participants.get(socket.id)?.name || myName;
          const byAvatarUrl = room.participants.get(socket.id)?.avatarUrl ?? null;
          io.to(currentRoomCode).emit("room:chat", {
            system: true,
            kind: "nowPlaying",
            ...nowPlayingMedia(update.source),
            title,
            byName,
            byAvatarUrl,
            nowPlayingReason: "picked",
            text: `Simdi ${title} oynatiliyor`,
            ts: Date.now(),
          });
        }
      }
    }
  );

  // Video Ayarlari sayfasindaki "Oynatma hizi" - video kalitesi/altyazi/
  // dublaj gibi KISISEL degil, SADECE lider degistirebilir ve HERKESE
  // broadcast edilir (bkz. rooms.ts setPlaybackRate aciklamasi).
  socket.on("playback:setRate", (data: { rate: number }, ack) => {
    if (!currentRoomCode) return ack?.({ ok: false, error: "Bir odada degilsin." });
    if (!isFiniteNumber(data?.rate, 0.25, 4)) return ack?.({ ok: false, error: "Gecersiz hiz." });
    const room = getRoom(currentRoomCode);
    if (!room) return ack?.({ ok: false, error: "Oda bulunamadi." });
    const applied = setPlaybackRate(room, socket.id, data.rate);
    if (!applied) return ack?.({ ok: false, error: "Sadece lider oynatma hizini degistirebilir." });
    ack?.({ ok: true });
    broadcastRoom(currentRoomCode);
  });

  // Rave'deki gibi, videonun ustundeki overlay'de kalbin SOLUNDAKI "onceki
  // video" ikonu - bu odada daha once oynatilmis bir onceki kaynaga doner
  // (bkz. rooms.ts goToPreviousVideo/videoHistory). Sadece host, ve gercekten
  // geri donulecek bir video varsa.
  socket.on("room:previousVideo", (_data, ack) => {
    if (!currentRoomCode) return ack?.({ ok: false, error: "Bir odada degilsin." });
    const room = getRoom(currentRoomCode);
    if (!room) return ack?.({ ok: false, error: "Oda bulunamadi." });
    const previous = goToPreviousVideo(room, socket.id);
    if (!previous) return ack?.({ ok: false, error: "Geri donulecek video yok." });
    ack?.({ ok: true });
    broadcastRoom(currentRoomCode);
    broadcastRoomsList();
    const title = previous.label || previous.type;
    io.to(currentRoomCode).emit("room:chat", {
      system: true,
      kind: "nowPlaying",
      ...nowPlayingMedia(previous),
      title,
      byName: room.participants.get(socket.id)?.name || myName,
      byAvatarUrl: room.participants.get(socket.id)?.avatarUrl ?? null,
      nowPlayingReason: "previous",
      text: `Simdi ${title} oynatiliyor`,
      ts: Date.now(),
    });
  });

  // "Liderin Secimi" DISINDAKI modlarda "sıradakine geç" artik bir COGUNLUK
  // OYU - bkz. rooms.ts voteSkipToNext. Yarisindan fazlasi birikince dogal
  // bitis ile AYNI ortak mantigi (advancePastCurrentVideo) isletir.
  socket.on("room:voteSkipNext", async (_data, ack) => {
    if (!currentRoomCode) return ack?.({ ok: false, error: "Bir odada degilsin." });
    const room = getRoom(currentRoomCode);
    if (!room) return ack?.({ ok: false, error: "Oda bulunamadi." });
    const result = voteSkipToNext(room, socket.id);
    if (!result) return ack?.({ ok: false, error: "Bu modda oylama yok." });
    ack?.({ ok: true, count: result.count, total: result.total });
    broadcastRoom(currentRoomCode);
    if (result.passed) await advancePastCurrentVideo(room, currentRoomCode);
  });

  // AYNI cogunluk oyu mantigi, ters yonde - bkz. rooms.ts voteGoToPrevious.
  socket.on("room:voteGoToPrevious", (_data, ack) => {
    if (!currentRoomCode) return ack?.({ ok: false, error: "Bir odada degilsin." });
    const room = getRoom(currentRoomCode);
    if (!room) return ack?.({ ok: false, error: "Oda bulunamadi." });
    const result = voteGoToPrevious(room, socket.id);
    if (!result) return ack?.({ ok: false, error: "Donulecek video yok." });
    ack?.({ ok: true, count: result.count, total: result.total });
    broadcastRoom(currentRoomCode);
    if (!result.passed) return;
    const previous = applyVotedGoToPrevious(room);
    if (!previous) return;
    broadcastRoom(currentRoomCode);
    broadcastRoomsList();
    const title = previous.label || previous.type;
    io.to(currentRoomCode).emit("room:chat", {
      system: true,
      kind: "nowPlaying",
      ...nowPlayingMedia(previous),
      title,
      nowPlayingReason: "previous",
      text: `Simdi ${title} oynatiliyor`,
      ts: Date.now(),
    });
  });

  // "Sadece Oynat" modunda HERKES video ekleyebilir - ama eklenen video
  // mevcut oynayani kesmez, siraya girer (bkz. rooms.ts enqueueSource).
  // Ayni video zaten oynuyorsa/sıradaysa sessizce yoksayilir (duplicate).
  socket.on("room:enqueueSource", ({ source }: { source: MediaSource }, ack) => {
    if (!currentRoomCode) return ack?.({ ok: false, error: "Bir odada degilsin." });
    if (!isValidMediaSource(source)) return ack?.({ ok: false, error: "Gecersiz medya kaynagi." });
    const room = getRoom(currentRoomCode);
    if (!room) return ack?.({ ok: false, error: "Oda bulunamadi." });
    if (!canEnqueueSource(room)) return ack?.({ ok: false, error: "Bu ozellik sadece 'Sadece Oynat' modunda kullanilabilir." });
    if (!allow("room:enqueueSource", 8, 10_000)) return ack?.({ ok: false, error: "tooFast" });
    const result = enqueueSource(room, source);
    if (result === "full") return ack?.({ ok: false, error: "queueFull" });
    ack?.({ ok: true, status: result });
    if (result === "duplicate") return;
    broadcastRoom(currentRoomCode);
    if (result === "now") broadcastRoomsList();
    const byName = room.participants.get(socket.id)?.name || myName;
    const byAvatarUrl = room.participants.get(socket.id)?.avatarUrl ?? null;
    const title = source.label || source.type;
    if (result === "now") {
      io.to(currentRoomCode).emit("room:chat", {
        system: true,
        kind: "nowPlaying",
        ...nowPlayingMedia(source),
        title,
        byName,
        byAvatarUrl,
        nowPlayingReason: "picked",
        text: `Simdi ${title} oynatiliyor`,
        ts: Date.now(),
      });
    } else {
      io.to(currentRoomCode).emit("room:chat", {
        system: true,
        text: `${byName} "${title}" videosunu siraya ekledi.`,
        ts: Date.now(),
      });
    }
  });

  // Ayarlar ekrani: GIZLILIK / PLAYBACK / sohbet otomatik ceviri / 18+ icerik - sadece host.
  socket.on(
    "room:settings",
    async (
      updates: {
        privacy?: PrivacyLevel;
        playbackMode?: PlaybackMode;
        autoTranslateChat?: boolean;
        isAdult?: boolean;
      },
      ack
    ) => {
      if (!currentRoomCode) return ack?.({ ok: false, error: "Bir odada degilsin." });
      if (updates.privacy && !isOneOf(updates.privacy, ["open", "nearby", "friends", "invite"] as const))
        return ack?.({ ok: false, error: "Gecersiz gizlilik degeri." });
      if (updates.playbackMode && !isOneOf(updates.playbackMode, ["leader", "playOnly", "autoplay", "vote"] as const))
        return ack?.({ ok: false, error: "Gecersiz playback degeri." });
      if (updates.autoTranslateChat !== undefined && !isBoolean(updates.autoTranslateChat))
        return ack?.({ ok: false, error: "Gecersiz istek." });
      if (updates.isAdult !== undefined && !isBoolean(updates.isAdult))
        return ack?.({ ok: false, error: "Gecersiz istek." });
      const room = getRoom(currentRoomCode);
      if (!room) return ack?.({ ok: false, error: "Oda bulunamadi." });
      // Konumu (GPS) bilinmeyen biri "Yakindakiler" odasi acamaz - client
      // bu hatayi "konumunu ac" uyarisina cevirir (bkz. RoomScreen changePrivacy).
      if (updates.privacy === "nearby" && !getSocketGps(socket.id))
        return ack?.({ ok: false, error: "locationRequired" });
      const applied = updateRoomSettings(room, socket.id, updates, myCountry, myCity);
      if (!applied) return ack?.({ ok: false, error: "Sadece lider ayarlari degistirebilir." });
      // Mod degisince oylama silinir (bkz. updateRoomSettings) - sayaci da dursun.
      if (updates.playbackMode && !room.poll) clearPollTimer(currentRoomCode);
      ack?.({ ok: true });
      broadcastRoom(currentRoomCode);
      broadcastRoomsList();
      // Rave'deki gibi: bir ayar degistiginde sohbet akisina ozel ikonlu
      // (disli) bir sistem mesaji dusuyor (bkz. RoomScreen.tsx "settings" render dali).
      // Kurulum suresinde sohbete kart DUSMEZ (bkz. room:create).
      if (inRoomSetup(room)) return;
      const byName = room.participants.get(socket.id)?.name || myName;
      const byAvatarUrl = room.participants.get(socket.id)?.avatarUrl ?? null;
      if (updates.privacy) {
        const value = PRIVACY_LABEL[updates.privacy];
        io.to(currentRoomCode).emit("room:chat", {
          system: true,
          kind: "settings",
          byName,
          byAvatarUrl,
          settingLabel: "Gizlilik",
          settingValue: value,
          settingKey: "privacy",
          settingRawValue: updates.privacy,
          text: `${byName} gizliligi "${value}" yapti.`,
          ts: Date.now(),
        });
      }
      if (updates.playbackMode) {
        const value = PLAYBACK_MODE_LABEL[updates.playbackMode];
        io.to(currentRoomCode).emit("room:chat", {
          system: true,
          kind: "settings",
          byName,
          byAvatarUrl,
          settingLabel: "Oynatma modu",
          settingValue: value,
          settingKey: "playbackMode",
          settingRawValue: updates.playbackMode,
          text: `${byName} oynatma modunu "${value}" yapti.`,
          ts: Date.now(),
        });
      }
      // "Sohbet cevirisi" ve "18+ icerik" kisiye ozel/tercih niteliginde
      // ayarlar - bu yuzden diger ikisinin (gizlilik, oynatma modu) aksine
      // herkese gorunen bir bildiri karti DUSMUYOR, sessizce uygulanir.
    }
  );

  // "Haydi Oylayalım" modunda normal medya secme ekranindan bir video/
  // platform SECER - bu secim o kisinin OYUDUR (bkz. rooms.ts proposeSource
  // aciklamasi). Aktif oylama yoksa 10sn'lik yenisini baslatir.
  // "Akis Durmaz" modunda da AYNI mekanizma calisir ama SURESIZ: video daha
  // oynarken toplanan oneriler/oylar, video DOGAL olarak bitince (bkz.
  // advancePastCurrentVideo) uygulanir - burada ne bir sayac baslatiyoruz,
  // ne de "herkes oy verdi" diye ERKEN sonuclandiriyoruz (o, SU AN OYNAYAN
  // videoyu YARIDA KESERDI - "vote" modunda poll zaten video bittikten SONRA
  // acildigi icin erken sonuclandirma orada guvenli).
  socket.on("room:proposeSource", ({ source }: { source: MediaSource }, ack) => {
    if (!currentRoomCode) return ack?.({ ok: false, error: "Bir odada degilsin." });
    if (!isValidMediaSource(source)) return ack?.({ ok: false, error: "Gecersiz medya kaynagi." });
    const room = getRoom(currentRoomCode);
    if (!room) return ack?.({ ok: false, error: "Oda bulunamadi." });
    // Oneri TUM modlarda yapilabilir: "Lider"de uyeler onerir, lider secer;
    // digerlerinde secim ayni zamanda oydur.
    // "Akis Durmaz"ta kesilecek bir akis yokken (henuz hic video oynamadiysa)
    // oy mekanizmasina gerek yok - istemci bu durumda zaten dogrudan
    // "playback:update" gonderir (bkz. RoomScreen.tsx selectSource), buraya
    // hic gelmemesi gerekir.
    if ((room.playbackMode === "autoplay" || room.playbackMode === "playOnly") && !room.playback.source)
      return ack?.({ ok: false, error: "Henuz oynayan video yok." });
    if (!allow("room:proposeSource", 8, 10_000)) return ack?.({ ok: false, error: "tooFast" });
    const code = currentRoomCode;
    // "Oda Oylasin"da video OYNARKEN de oneri/oy toplanir ama oylama SURESIZ
    // acilir - videoyu KESMEZ; video bitince 10 sn'lik geri sayim baslar
    // (bkz. advancePastCurrentVideo). Video bitmisse/yoksa oylama dogrudan
    // 10 sn'lik sureyle acilir. "Akis Durmaz"da oylama hep suresizdir.
    let timed = false;
    if (isTimedVoteMode(room)) {
      timed = videoIsOver(room, code);
    }
    const wasActive = Boolean(room.poll);
    const proposerName = room.participants.get(socket.id)?.name || myName;
    const poll = proposeSource(room, source, proposerName, socket.id, timed, canVoteInRoom(room, socket.id));
    if (!poll) return ack?.({ ok: false, error: "pollFull" });
    if (!wasActive && timed) {
      // DIKKAT: "code" sabiti kullaniliyor - currentRoomCode degil. Oneren
      // kisi 10 sn dolmadan odadan cikarsa currentRoomCode null oluyor ve
      // oylama hic sonuclanmiyordu.
      pollTimers.set(code, setTimeout(() => resolvePollAndBroadcast(code), POLL_DURATION_MS));
    }
    ack?.({ ok: true });
    startCountdownIfDue(room, code);
    // Odadaki HERKES zaten secim/oy kullandiysa suresi dolmasini beklemeden
    // hemen sonuclandir - SADECE "vote" modunda (poll orada video bittikten
    // SONRA acilir, "autoplay"da ise video OYNARKEN acik olabilir).
    if (isTimedVoteMode(room) && room.poll && room.poll.deadlineMs != null && room.poll.votes.size >= eligibleVoterCount(room)) {
      resolvePollAndBroadcast(currentRoomCode);
    } else if (
      room.playbackMode === "autoplay" &&
      room.poll &&
      room.playback.source &&
      room.endedUrl === room.playback.source.url
    ) {
      // Video bitmis, secme ekrani acik: secilen video beklemeden HEMEN oynar.
      clearPollTimer(code);
      resolveUntimedPollOnEnd(room, code);
    } else {
      broadcastRoom(currentRoomCode);
    }
  });

  // Video dogal olarak bittiginde (sadece host'un oynaticisindan gelir) -
  // "Atla" oyuyla atlanmasiyla (bkz. "room:voteSkipAdult") AYNI ortak
  // mantigi (bkz. advancePastCurrentVideo) isletir.
  socket.on("playback:ended", async (payload?: { url?: unknown }) => {
    if (!currentRoomCode) return;
    const room = getRoom(currentRoomCode);
    if (!room) return;
    const endedSource = room.playback.source;
    if (!endedSource) return;
    if (!isHost(room, socket.id)) {
      // Prime gibi platformlarda videonun suresini sunucu bilemez; lider o
      // platforma giris yapmamissa/videosu takildiysa bitis haberi hic
      // gelmezdi. Bu yuzden BU kaynaklarda bolum kimin telefonunda biterse
      // o da haber verebilir - ayni video icin olmali ve video en az 1 dk
      // oynamis olmali (yanlislikla/kotu niyetle erken bitirilmesin).
      if (endedSource.type !== "external") return;
      if (!payload || payload.url !== endedSource.url) return;
      if (currentPlaybackPosition(room.playback) < 60) return;
    }
    // Ayni video icin ikinci (baska telefondan gelen) haber yok sayilir.
    if (autoEndedUrl.get(currentRoomCode) === endedSource.url) return;
    // Sunucu bu videoyu az once KENDI saatiyle bitirdiyse liderin gec gelen
    // "bitti" sinyali SIRADAKI videoyu da atlamasin.
    if (Date.now() - (lastAutoEndAt.get(currentRoomCode) ?? 0) < AUTO_END_DEDUPE_MS) return;
    lastAutoEndAt.set(currentRoomCode, Date.now());
    // Bu video "bitti" olarak isaretlenir: sunucu saati ayni videoyu ikinci
    // kez bitirmesin, "Oda Oylasin"da da bundan sonra oneri kabul edilsin.
    if (room.playback.source?.url) autoEndedUrl.set(currentRoomCode, room.playback.source.url);
    room.endedUrl = room.playback.source?.url ?? null;
    await advancePastCurrentVideo(room, currentRoomCode, true);
  });

  // "+18 icerik" isaretli bir odada, kendi tercihinde "Yetiskin Icerigini
  // Gizle" acik olan bir katilimci videoyu KENDI ekraninda bulanik gorur
  // (bkz. RoomScreen.tsx) ve "Atla" diyebilir - bu bir OY'dur. Odadaki TUM
  // katilimcilarin (sadece gizleyenler degil) yarisindan FAZLASI oy verince
  // video GERCEKTEN atlanir - dogal bitis ile AYNI mantik islenir (bkz.
  // advancePastCurrentVideo). "Liderin Secimi" modunda bu ozellik hic
  // calismaz - sadece lider karar verebilir.
  socket.on("room:voteSkipAdult", async (_data, ack) => {
    if (!currentRoomCode) return ack?.({ ok: false, error: "Bir odada degilsin." });
    const room = getRoom(currentRoomCode);
    if (!room) return ack?.({ ok: false, error: "Oda bulunamadi." });
    // Sadece GERCEKTEN "Yetiskin Icerigini Gizle" tercihi acik olanlar oy
    // verebilir - istemci zaten bu durumda olmayanlara butonu gostermiyor,
    // ama sunucu tarafinda da dogrulamadan gecmiyoruz.
    if (!myHideAdultContent) return ack?.({ ok: false, error: "Bu ozellik senin icin gecerli degil." });
    const result = voteSkipAdultContent(room, socket.id);
    if (!result) return ack?.({ ok: false, error: "Bu ozellik bu modda/odada kullanilamaz." });
    ack?.({ ok: true, count: result.count, total: result.total });
    broadcastRoom(currentRoomCode);
    if (result.skipped) await advancePastCurrentVideo(room, currentRoomCode);
  });

  socket.on("room:vote", ({ proposalId }: { proposalId: string }, ack) => {
    if (!currentRoomCode) return ack?.({ ok: false, error: "Bir odada degilsin." });
    if (!isNonEmptyString(proposalId, 100)) return ack?.({ ok: false, error: "Gecersiz oy." });
    const room = getRoom(currentRoomCode);
    if (!room) return ack?.({ ok: false, error: "Oda bulunamadi." });
    // "Lider" modunda secme ekranindan sadece lider secer (dogrudan oynatir).
    // "Kurucu" modunda yalnizca kurucu ve liderler oy verir.
    if (!canVoteInRoom(room, socket.id)) return ack?.({ ok: false, error: "Sadece kurucu ve lider secebilir." });
    const applied = castVote(room, socket.id, proposalId);
    if (!applied) return ack?.({ ok: false, error: "Aktif bir oylama yok." });
    ack?.({ ok: true });
    startCountdownIfDue(room, currentRoomCode);
    // Odadaki HERKES oy kullandiysa suresi dolmasini beklemeden hemen
    // sonuclandir - SADECE "vote" modunda ("autoplay"da oylama video oynarken
    // acik durur, video bitince sonuclanir; erken sonuclanip videoyu kesmesin).
    if (isTimedVoteMode(room) && room.poll && room.poll.deadlineMs != null && room.poll.votes.size >= eligibleVoterCount(room)) {
      resolvePollAndBroadcast(currentRoomCode);
    } else {
      broadcastRoom(currentRoomCode);
    }
  });

  /** Bir kullanicinin videosu yukleniyorsa (yavas internet), diger herkese
   * haber verilir - istemciler bunu goruce kendi videosunu GECICI olarak
   * durdurup, tamponlanan kisi yetisince otomatik devam edebilir. */
  socket.on("playback:buffering", ({ isBuffering }: { isBuffering: boolean }) => {
    if (!currentRoomCode) return;
    if (!isBoolean(isBuffering)) return;
    if (!allow("playback:buffering", 30, 10_000)) return;
    const room = getRoom(currentRoomCode);
    if (!room) return;
    setBuffering(room, socket.id, isBuffering);
    broadcastRoom(currentRoomCode);
  });

  // Oda haritasi ("Haritayi Goster") icin GERCEK GPS konumu - sadece
  // katilimci Ayarlar'daki "Konumu Gizle"yi KAPATIP paylasmayi SECTIYSE
  // client bunu hic gondermez (bkz. mobile RoomScreen.tsx showMap).
  // Hicbir yerde kalici saklanmaz, sadece oda hafizasinda tutulur.
  socket.on("room:location", ({ lat, lng }: { lat: number | null; lng: number | null }) => {
    if (!currentRoomCode) return;
    const room = getRoom(currentRoomCode);
    if (!room) return;
    if (lat === null && lng === null) {
      setParticipantLocation(room, socket.id, null);
    } else {
      if (!isFiniteNumber(lat, -90, 90) || !isFiniteNumber(lng, -180, 180)) return;
      setParticipantLocation(room, socket.id, { lat, lng });
    }
    broadcastRoom(currentRoomCode);
  });

  // Oda icinden bir arkadasini BU odaya davet et - Discover'in en ustundeki
  // "Davetliler" bolumunu besler (bkz. rooms.ts listPublicRooms). Odanin
  // GERCEK gizlilik tipinden BAGIMSIZ calisir (acik bir odaya da davet
  // gonderilebilir), sadece GERCEK arkadaslar arasinda.
  socket.on("room:invite", async ({ toUserId }: { toUserId: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(toUserId, 200)) return ack?.({ ok: false });
    if (!currentRoomCode) return ack?.({ ok: false, error: "Bir odada degilsin." });
    const room = getRoom(currentRoomCode);
    if (!room) return ack?.({ ok: false, error: "Oda bulunamadi." });
    if (toUserId === myUserId) return ack?.({ ok: false });
    // Odadan atilmis birini SADECE lider/moderator tekrar davet edebilir -
    // o zaman yasagi da kalkar (asagida, davet gercekten kaydedilirken).
    const inviteeBanned = isBannedFromRoom(room, toUserId);
    const inviter = room.participants.get(socket.id);
    if (inviteeBanned && !(inviter?.isHost || inviter?.isModerator)) {
      return ack?.({ ok: false, error: "Bu kisi odadan atildi, sadece lider ya da moderator tekrar davet edebilir." });
    }
    // Kimin davet edebilecegini davet edilen kisinin Ayarlar'daki "Davetleri
    // Kisitla" tercihi belirler (profiles.invite_restriction, bkz.
    // 0013_invite_restriction.sql): "everyone" herkes, "friends" sadece
    // arkadaslari, "none" hic kimse. Engelleme (iki yonde de) her zaman engel.
    const status = await getFriendStatus(myDb!, toUserId);
    if (status === "blocked") return ack?.({ ok: false, error: "Bu kisiyi davet edemezsin." });
    const { data: target } = await myDb!.from("profiles").select("invite_restriction").eq("id", toUserId).maybeSingle();
    const restriction = (target?.invite_restriction as string | undefined) || "everyone";
    if (restriction === "none") return ack?.({ ok: false, error: "Bu kisi davet almiyor." });
    if (restriction === "friends" && status !== "friends") {
      return ack?.({ ok: false, error: "Bu kisi sadece arkadaslarindan davet aliyor." });
    }
    // Ayni kisiye dakikada en fazla 3 davet; farkli kisilere sinir yok.
    if (!allow(`room:invite:${toUserId}`, 3, 60_000)) return ack?.({ ok: false, error: "Bu kisiye cok fazla davet gonderdin, biraz bekle." });

    let invites = pendingInvites.get(toUserId);
    if (!invites) {
      invites = new Map();
      pendingInvites.set(toUserId, invites);
    }
    if (inviteeBanned) room.bannedUserIds.delete(toUserId);
    invites.set(currentRoomCode, { invitedAtMs: Date.now(), fromName: myName, fromUserId: myUserId! });
    ack?.({ ok: true });

    const peerSocketId = getSocketIdForUser(toUserId);
    if (peerSocketId) broadcastRoomsListTo(peerSocketId);
    notifyIfOffline(myDb!, toUserId, Boolean(peerSocketId), myName, `${myName} seni bir odaya davet etti`, "roomInvites").catch(() => {});
  });

  /** Video uzerinde ucusan emoji reaksiyonlari - sunucu hicbir state tutmaz,
   * sadece odadaki DIGER herkese anlik olarak iletir (kimin gonderdigi bilgisiyle). */
  socket.on("reaction:send", ({ emoji }: { emoji: string }) => {
    if (!currentRoomCode || !emoji || typeof emoji !== "string" || emoji.length > 8) return;
    if (!allow("reaction:send", 40, 10_000)) return;
    const room = getRoom(currentRoomCode);
    const participant = room?.participants.get(socket.id);
    socket.to(currentRoomCode).emit("room:reaction", {
      emoji,
      from: participant?.name || "?",
      ts: Date.now(),
    });
  });

  /** Birisi mesaj kutusuna yaziyor - sunucu HICBIR STATE tutmaz, sadece
   * odadaki DIGER herkese anlik olarak iletir (bkz. RoomScreen.tsx
   * notifyTyping/handleTyping) - "yaziyor..." bildirimi KALICI bir sohbet
   * mesaji DEGIL, sadece canli/gecici bir gostergedir. */
  socket.on("chat:typing", ({ isTyping }: { isTyping: boolean }) => {
    if (!currentRoomCode || !isBoolean(isTyping)) return;
    if (!allow("chat:typing", 40, 10_000)) return;
    const room = getRoom(currentRoomCode);
    const name = room?.participants.get(socket.id)?.name || myName;
    socket.to(currentRoomCode).emit("room:typing", { socketId: socket.id, name, isTyping });
  });

  socket.on("chat:send", ({ text, replyTo }: { text: string; replyTo?: DMReply | null }, ack) => {
    if (!currentRoomCode || !isNonEmptyString(text, 1000)) return ack?.({ ok: false });
    const room = getRoom(currentRoomCode);
    const participant = room?.participants.get(socket.id);
    // "Chati Kapat" (bkz. room:setChatBanned) - susturulan kisi sohbeti
    // OKUYABILIR, sadece mesaj GONDEREMEZ; mesaj hic yayinlanmaz.
    if (participant?.chatBanned) return ack?.({ ok: false, error: "Lider/moderator sohbete yazmani kapatti." });
    if (!allow("chat:send", 20, 10_000)) return ack?.({ ok: false });
    const validReplyTo =
      replyTo && isNonEmptyString(replyTo.text, 1000) && isNonEmptyString(replyTo.fromName, 200) ? replyTo : null;
    const messageId = randomUUID();
    const trimmedText = text.trim().slice(0, 1000);
    emitRoomUserChat(currentRoomCode, {
      id: messageId,
      system: false,
      from: participant?.name || "?",
      fromSocketId: socket.id,
      fromAvatarUrl: participant?.avatarUrl ?? null,
      text: trimmedText,
      replyTo: validReplyTo,
      ts: Date.now(),
    });

    // "Chat Mesajlarini Otomatik Cevir" acikken - mesaj GECIKMEDEN (cevirisiz)
    // gonderildi, ceviriler arka planda hazirlanip ayri bir event'le
    // (room:chatTranslation) mesaja SONRADAN eklenir (bkz. message:react ile
    // ayni "id ile sonradan guncelle" deseni). Odadaki her FARKLI dil icin
    // TEK istek atilir, gonderenin kendi dili disinda.
    // Ceviri artik KISISEL: yalnizca "Sohbeti otomatik cevir"i KENDISI
    // icin acmis katilimcilarin dillerine cevrilir ve yalnizca onlara
    // gonderilir (kullanici: "herkesin kendi icin acabilecegi bir bolum").
    const wantTranslation = room
      ? Array.from(room.participants.keys()).filter((sid) => sid !== socket.id && connectionMeta.get(sid)?.autoTranslate)
      : [];
    if (wantTranslation.length > 0) {
      const fromLang = connectionMeta.get(socket.id)?.language ?? "tr";
      const targetLangs = new Set(
        wantTranslation
          .map((sid) => connectionMeta.get(sid)?.language)
          .filter((lang): lang is string => Boolean(lang))
      );
      translateToLanguages(trimmedText, fromLang, targetLangs)
        .then((translations) => {
          if (Object.keys(translations).length === 0) return;
          for (const sid of wantTranslation) io.to(sid).emit("room:chatTranslation", { messageId, translations });
        })
        .catch(() => {});
    }
    ack?.({ ok: true });
  });

  // Oda sohbetinde kendi mesajini duzenleme / silme. Oda mesajlari kalici
  // olmadigi icin yetki, sikayet kaniti icin tutulan kayittan (bkz.
  // rememberRoomMessage) kontrol edilir: yalnizca mesaji yazan kisi.
  // Duzenleme ozel mesaj ve gruptaki gibi ilk 15 dakikayla sinirlidir.
  function ownRoomMessage(messageId: unknown): RoomMessageRecord | null {
    if (!currentRoomCode || !isNonEmptyString(messageId, 100)) return null;
    const record = recentRoomMessages.get(currentRoomCode)?.get(messageId as string);
    if (!record || record.deleted) return null;
    const mine = record.socketId === socket.id || (!!myUserId && record.userId === myUserId);
    return mine ? record : null;
  }
  socket.on("chat:edit", ({ messageId, text }: { messageId: string; text: string }, ack) => {
    const record = ownRoomMessage(messageId);
    if (!record || !record.editable || !isNonEmptyString(text, 1000)) return ack?.({ ok: false });
    if (Date.now() - record.ts > 15 * 60 * 1000) return ack?.({ ok: false, error: "too_late" });
    if (!allow("chat:send", 20, 10_000)) return ack?.({ ok: false });
    const trimmed = text.trim().slice(0, 1000);
    if (!trimmed) return ack?.({ ok: false });
    record.text = trimmed;
    io.to(currentRoomCode!).emit("room:chatEdited", { messageId, text: trimmed, editedAt: Date.now() });
    ack?.({ ok: true });
  });
  socket.on("chat:delete", ({ messageId }: { messageId: string }, ack) => {
    const record = ownRoomMessage(messageId);
    if (!record) return ack?.({ ok: false });
    // Kayit silinmez (sikayet kaniti), yalnizca silindi diye isaretlenir.
    record.deleted = true;
    getRoom(currentRoomCode!)?.messageReactions.delete(messageId);
    io.to(currentRoomCode!).emit("room:chatDeleted", { messageId });
    ack?.({ ok: true });
  });

  // Oda sohbetinde GERCEK fotograf gonderme - oda mesajlari hic kalici
  // olmadigi icin (bkz. rooms.ts) burada DB yok, sadece client'in "chat-media"
  // bucket'ina yukledigi public URL'i digerlerine anlik olarak iletiyoruz.
  // "+18 icerik" isareti artik kullanicinin kendi beyanina DEGIL, fotografin
  // kendisinden nsfwjs ile OTOMATIK tespitine dayaniyor (bkz. nsfwDetector.ts)
  // - bu yuzden mesaj, indirip siniflandirma bitene kadar KUCUK bir gecikmeyle
  // gonderiliyor. Ack, fotograf(lar) SEÇIliyken ayni anda yazi da gonderilmis
  // olursa (bkz. RoomScreen.tsx sendPendingImagesAndText) istemcinin "once
  // fotograf, SONRA yazi" sirasini garanti edebilmesi icin var - yazi, bu
  // ack gelmeden gonderilmiyor.
  socket.on("chat:sendImage", async ({ mediaUrl, viewOnce }: { mediaUrl: string; viewOnce?: boolean }, ack) => {
    if (!currentRoomCode || !isNonEmptyString(mediaUrl, 2000)) return ack?.();
    if (viewOnce !== undefined && typeof viewOnce !== "boolean") return ack?.();
    const code = currentRoomCode;
    const participant = getRoom(code)?.participants.get(socket.id);
    if (participant?.chatBanned) return ack?.({ ok: false, error: "Lider/moderator sohbete yazmani kapatti." });
    if (!allow("chat:send", 20, 10_000)) return ack?.();
    const fromName = participant?.name || "?";
    const fromAvatarUrl = participant?.avatarUrl ?? null;
    let isAdult = false;
    try {
      const buffer = await safeFetchBuffer(mediaUrl, MAX_CHAT_IMAGE_BYTES, 10_000);
      if (buffer) isAdult = await isImageAdult(buffer);
    } catch (err) {
      console.error("fotograf indirilemedi, +18 tespiti atlaniyor:", err);
    }
    if (!getRoom(code)) return ack?.(); // siniflandirma surerken oda kapanmis olabilir
    emitRoomUserChat(code, {
      id: randomUUID(),
      system: false,
      from: fromName,
      fromSocketId: socket.id,
      fromAvatarUrl,
      text: "📷 Fotoğraf",
      mediaUrl,
      isAdult,
      // Tek seferlik fotograf: uygulama icerigi sohbette gostermez, bir kez
      // acilinca kapatir (oda mesajlari saklanmadigi icin takip cihazda).
      viewOnce: viewOnce || undefined,
      ts: Date.now(),
    });
    ack?.();
  });

  // Asagidaki chat:sendVideo/sendLocation/sendFile/sendMusic/sendContact/
  // sendPoll/votePoll/sendSticker - grup sohbetindeki (group.ts) AYNI
  // ozelliklerin oda (Room) karsiligi. Kullanici: "Mesaj gönderdiğimiz
  // altbar grup mesajındakinin birebir aynısı olsun" - ama chat:send/
  // chat:sendImage ile AYNI desende: oda mesajlari HICBIR YERDE kalici
  // SAKLANMIYOR (DB yok), sadece su an odada olanlara anlik yayinlaniyor
  // (bkz. yukarisi "Mesaj kalici degil" yorumu). Bu yuzden grup.ts'teki
  // gibi ayri bir DB/RPC katmani yerine, dogrudan burada (metin/fotograf
  // ile AYNI basitlikte) broadcast ediliyor.

  // Oda sohbetinde video mesaji - foto ile AYNI desen (nsfw taramasi
  // sadece fotografta var, grup/DM'deki videoda da olmadigi icin burada da
  // atlaniyor).
  socket.on(
    "chat:sendVideo",
    ({ mediaUrl, durationMs, caption, viewOnce }: { mediaUrl: string; durationMs?: number; caption?: string; viewOnce?: boolean }, ack) => {
      if (!currentRoomCode || !isNonEmptyString(mediaUrl, 2000)) return ack?.({ ok: false });
      if (viewOnce !== undefined && typeof viewOnce !== "boolean") return ack?.({ ok: false });
      if (durationMs !== undefined && !isFiniteNumber(durationMs, 0, 24 * 60 * 60 * 1000)) return ack?.({ ok: false });
      if (caption !== undefined && !isOptionalString(caption, 1000)) return ack?.({ ok: false });
      const participant = getRoom(currentRoomCode)?.participants.get(socket.id);
      if (participant?.chatBanned) return ack?.({ ok: false, error: "Lider/moderator sohbete yazmani kapatti." });
      if (!allow("chat:send", 20, 10_000)) return ack?.({ ok: false });
      emitRoomUserChat(currentRoomCode, {
        id: randomUUID(),
        system: false,
        from: participant?.name || "?",
        fromSocketId: socket.id,
        fromAvatarUrl: participant?.avatarUrl ?? null,
        text: caption || "🎥 Video",
        kind: "video",
        mediaUrl,
        durationMs,
        viewOnce: viewOnce || undefined,
        ts: Date.now(),
      });
      ack?.({ ok: true });
    }
  );

  // Oda sohbetinde sesli mesaj - video ile AYNI desen (kalici degil).
  socket.on("chat:sendVoice", ({ mediaUrl, durationMs, viewOnce }: { mediaUrl: string; durationMs?: number; viewOnce?: boolean }, ack) => {
    if (!currentRoomCode || !isNonEmptyString(mediaUrl, 2000)) return ack?.({ ok: false });
    if (viewOnce !== undefined && typeof viewOnce !== "boolean") return ack?.({ ok: false });
    if (durationMs !== undefined && !isFiniteNumber(durationMs, 0, 60 * 60 * 1000)) return ack?.({ ok: false });
    const participant = getRoom(currentRoomCode)?.participants.get(socket.id);
    if (participant?.chatBanned) return ack?.({ ok: false, error: "Lider/moderator sohbete yazmani kapatti." });
    if (!allow("chat:send", 20, 10_000)) return ack?.({ ok: false });
    emitRoomUserChat(currentRoomCode, {
      id: randomUUID(),
      system: false,
      from: participant?.name || "?",
      fromSocketId: socket.id,
      fromAvatarUrl: participant?.avatarUrl ?? null,
      text: "🎤 Sesli mesaj",
      kind: "voice",
      mediaUrl,
      durationMs,
      // Bir kez dinlenir (ozel mesaj ve gruptaki gibi); "dinlendi" bilgisi
      // oda mesajlari saklanmadigi icin her dinleyenin kendi cihazinda tutulur.
      viewOnce: viewOnce || undefined,
      ts: Date.now(),
    });
    ack?.({ ok: true });
  });

  // Oda sohbetinde konum paylasimi - dosya yok, sadece iki koordinat.
  socket.on(
    "chat:sendLocation",
    ({ latitude, longitude }: { latitude: number; longitude: number }, ack) => {
      if (!currentRoomCode || !isFiniteNumber(latitude, -90, 90) || !isFiniteNumber(longitude, -180, 180)) {
        return ack?.({ ok: false });
      }
      const participant = getRoom(currentRoomCode)?.participants.get(socket.id);
      if (participant?.chatBanned) return ack?.({ ok: false, error: "Lider/moderator sohbete yazmani kapatti." });
      if (!allow("chat:send", 20, 10_000)) return ack?.({ ok: false });
      emitRoomUserChat(currentRoomCode, {
        id: randomUUID(),
        system: false,
        from: participant?.name || "?",
        fromSocketId: socket.id,
        fromAvatarUrl: participant?.avatarUrl ?? null,
        text: "📍 Konum",
        kind: "location",
        latitude,
        longitude,
        ts: Date.now(),
      });
      ack?.({ ok: true });
    }
  );

  // Oda sohbetinde genel dosya - client "chat-media" bucket'ina kendisi yukler.
  socket.on(
    "chat:sendFile",
    (
      { mediaUrl, fileName, fileSize, mimeType }: { mediaUrl: string; fileName: string; fileSize?: number; mimeType?: string },
      ack
    ) => {
      if (!currentRoomCode || !isNonEmptyString(mediaUrl, 2000) || !isNonEmptyString(fileName, 255)) return ack?.({ ok: false });
      if (fileSize !== undefined && !isFiniteNumber(fileSize, 0, 500 * 1024 * 1024)) return ack?.({ ok: false });
      if (mimeType !== undefined && !isOptionalString(mimeType, 150)) return ack?.({ ok: false });
      const participant = getRoom(currentRoomCode)?.participants.get(socket.id);
      if (participant?.chatBanned) return ack?.({ ok: false, error: "Lider/moderator sohbete yazmani kapatti." });
      if (!allow("chat:send", 20, 10_000)) return ack?.({ ok: false });
      emitRoomUserChat(currentRoomCode, {
        id: randomUUID(),
        system: false,
        from: participant?.name || "?",
        fromSocketId: socket.id,
        fromAvatarUrl: participant?.avatarUrl ?? null,
        text: `📎 ${fileName}`,
        kind: "file",
        mediaUrl,
        fileName,
        fileSize,
        mimeType,
        ts: Date.now(),
      });
      ack?.({ ok: true });
    }
  );

  // Oda sohbetinde muzik paylasma - dosya ile AYNI desen, sadece kind='music'.
  socket.on(
    "chat:sendMusic",
    (
      { mediaUrl, fileName, fileSize, mimeType }: { mediaUrl: string; fileName: string; fileSize?: number; mimeType?: string },
      ack
    ) => {
      if (!currentRoomCode || !isNonEmptyString(mediaUrl, 2000) || !isNonEmptyString(fileName, 255)) return ack?.({ ok: false });
      if (fileSize !== undefined && !isFiniteNumber(fileSize, 0, 500 * 1024 * 1024)) return ack?.({ ok: false });
      if (mimeType !== undefined && !isOptionalString(mimeType, 150)) return ack?.({ ok: false });
      const participant = getRoom(currentRoomCode)?.participants.get(socket.id);
      if (participant?.chatBanned) return ack?.({ ok: false, error: "Lider/moderator sohbete yazmani kapatti." });
      if (!allow("chat:send", 20, 10_000)) return ack?.({ ok: false });
      emitRoomUserChat(currentRoomCode, {
        id: randomUUID(),
        system: false,
        from: participant?.name || "?",
        fromSocketId: socket.id,
        fromAvatarUrl: participant?.avatarUrl ?? null,
        text: `🎵 ${fileName}`,
        kind: "music",
        mediaUrl,
        fileName,
        fileSize,
        mimeType,
        ts: Date.now(),
      });
      ack?.({ ok: true });
    }
  );

  // Oda sohbetinde bir kullanicinin kisi kartini paylasma - gercek profil
  // sorgusu gerektigi icin (grup.ts sendGroupContact ile AYNI kaynak
  // fonksiyonu, getPublicProfile) giris yapmis olmak sart.
  socket.on("chat:sendContact", async ({ sharedUserId }: { sharedUserId: string }, ack) => {
    if (!currentRoomCode || !isNonEmptyString(sharedUserId, 200)) return ack?.({ ok: false });
    if (!myDb || !myUserId) return ack?.({ ok: false, error: "Giriş yapmalısın." });
    const participant = getRoom(currentRoomCode)?.participants.get(socket.id);
    if (participant?.chatBanned) return ack?.({ ok: false, error: "Lider/moderator sohbete yazmani kapatti." });
    if (!allow("chat:send", 20, 10_000)) return ack?.({ ok: false });
    const profile = await getPublicProfile(myDb, sharedUserId);
    if (!profile) return ack?.({ ok: false });
    emitRoomUserChat(currentRoomCode, {
      id: randomUUID(),
      system: false,
      from: participant?.name || "?",
      fromSocketId: socket.id,
      fromAvatarUrl: participant?.avatarUrl ?? null,
      text: "👤 Kişi paylaştı",
      kind: "contact",
      sharedUserId,
      sharedUserName: profile.name,
      sharedUserHandle: profile.handle ?? null,
      sharedUserAvatarUrl: profile.avatarUrl ?? null,
      ts: Date.now(),
    });
    ack?.({ ok: true });
  });

  // Oda sohbetinde anket olusturma - en az 2, en fazla 10 secenek.
  socket.on(
    "chat:sendPoll",
    (
      { question, options, optionImages }: { question: string; options: string[]; optionImages?: (string | null)[] },
      ack
    ) => {
      if (
        !currentRoomCode ||
        !isNonEmptyString(question, 300) ||
        !Array.isArray(options) ||
        options.length < 2 ||
        options.length > 10 ||
        !options.every((o) => isNonEmptyString(o, 100))
      ) {
        return ack?.({ ok: false });
      }
      if (
        optionImages !== undefined &&
        (!Array.isArray(optionImages) ||
          optionImages.length !== options.length ||
          !optionImages.every((u) => u === null || isNonEmptyString(u, 2000)))
      ) {
        return ack?.({ ok: false });
      }
      const participant = getRoom(currentRoomCode)?.participants.get(socket.id);
      if (participant?.chatBanned) return ack?.({ ok: false, error: "Lider/moderator sohbete yazmani kapatti." });
      if (!allow("chat:send", 20, 10_000)) return ack?.({ ok: false });
      emitRoomUserChat(currentRoomCode, {
        id: randomUUID(),
        system: false,
        from: participant?.name || "?",
        fromSocketId: socket.id,
        fromAvatarUrl: participant?.avatarUrl ?? null,
        text: "📊 Anket",
        kind: "poll",
        pollQuestion: question,
        pollOptions: options,
        pollOptionImages: optionImages,
        pollVotes: new Array(options.length).fill(0),
        ts: Date.now(),
      });
      ack?.({ ok: true });
    }
  );

  // Ankette oy verme/degistirme - messageReactions ile AYNI "oda hafizasinda,
  // kalici degil" deseni (bkz. rooms.ts messagePollVotes). "optionsCount"
  // client'tan geliyor cunku sunucu anket mesajinin kendisini SAKLAMIYOR,
  // kac secenegi oldugunu baska turlu bilemez.
  socket.on(
    "chat:votePoll",
    ({ messageId, optionIndex, optionsCount }: { messageId: string; optionIndex: number; optionsCount: number }, ack) => {
      if (
        !currentRoomCode ||
        !isNonEmptyString(messageId, 100) ||
        !isFiniteNumber(optionIndex, 0, 9) ||
        !isFiniteNumber(optionsCount, 2, 10)
      ) {
        return ack?.({ ok: false });
      }
      const room = getRoom(currentRoomCode);
      if (!room) return ack?.({ ok: false });
      let votesForMessage = room.messagePollVotes.get(messageId);
      if (!votesForMessage) {
        votesForMessage = new Map();
        room.messagePollVotes.set(messageId, votesForMessage);
      }
      votesForMessage.set(socket.id, optionIndex);
      const counts = new Array(optionsCount).fill(0);
      for (const idx of votesForMessage.values()) if (idx < optionsCount) counts[idx] += 1;
      io.to(currentRoomCode).emit("room:pollVote", { messageId, votes: counts });
      ack?.({ ok: true });
    }
  );

  // Oda sohbetinde cikartma/gif (bundle edilmis VEYA kullanicinin kendi
  // yukledigi - gif'ler stickerId "gif-" ile baslayan sticker'lar olarak
  // gonderilir, bkz. mobile/src/components/GifMessageBubble.tsx).
  socket.on("chat:sendSticker", ({ stickerId, mediaUrl }: { stickerId?: string; mediaUrl?: string }, ack) => {
    if (!currentRoomCode) return ack?.({ ok: false });
    if (stickerId !== undefined && !isOptionalString(stickerId, 100)) return ack?.({ ok: false });
    if (mediaUrl !== undefined && !isOptionalString(mediaUrl, 2000)) return ack?.({ ok: false });
    if (!stickerId && !mediaUrl) return ack?.({ ok: false });
    const participant = getRoom(currentRoomCode)?.participants.get(socket.id);
    if (participant?.chatBanned) return ack?.({ ok: false, error: "Lider/moderator sohbete yazmani kapatti." });
    if (!allow("chat:send", 20, 10_000)) return ack?.({ ok: false });
    emitRoomUserChat(currentRoomCode, {
      id: randomUUID(),
      system: false,
      from: participant?.name || "?",
      fromSocketId: socket.id,
      fromAvatarUrl: participant?.avatarUrl ?? null,
      text: "🏷️ Çıkartma",
      kind: "sticker",
      stickerId: stickerId ?? null,
      mediaUrl: mediaUrl ?? null,
      ts: Date.now(),
    });
    ack?.({ ok: true });
  });

  // Oda sohbetinde bir mesaja (cift-tiklayarak VEYA bir tepki kartina
  // dokunarak) gonderilen tepki - DM'deki message:react ile ayni mantik,
  // ama hicbir yerde kalici olarak saklanmiyor (oda hafizadan silinince bu
  // tepkiler de gider). Herkes AYNI mesaja en fazla MAX_REACTIONS_PER_USER
  // FARKLI emojiyle tepki verebilir - ayni emoji ile ikinci tepki onu geri
  // kaldirir (toggle), sinir doluyken yeni bir emoji denemesi yok sayilir.
  socket.on("message:react", ({ messageId, emoji }: { messageId: string; emoji: string }) => {
    if (!currentRoomCode || !isNonEmptyString(messageId, 100) || !isNonEmptyString(emoji, 8)) return;
    if (!allow("message:react", 40, 10_000)) return;
    const room = getRoom(currentRoomCode);
    if (!room) return;
    const reactor = room.participants.get(socket.id);
    const fromName = reactor?.name || "?";
    let forMessage = room.messageReactions.get(messageId);
    if (!forMessage) {
      forMessage = new Map();
      room.messageReactions.set(messageId, forMessage);
    }
    const mine = forMessage.get(socket.id) || [];
    const existingIndex = mine.findIndex((r) => r.emoji === emoji);
    if (existingIndex >= 0) {
      mine.splice(existingIndex, 1);
    } else if (mine.length < MAX_REACTIONS_PER_USER) {
      mine.push({ emoji, fromName, fromAvatarUrl: reactor?.avatarUrl ?? null });
    } else {
      return;
    }
    if (mine.length > 0) forMessage.set(socket.id, mine);
    else forMessage.delete(socket.id);
    const reactions = Array.from(forMessage.entries()).flatMap(([fromSocketId, list]) =>
      list.map((r) => ({ fromSocketId, emoji: r.emoji, fromName: r.fromName, fromAvatarUrl: r.fromAvatarUrl ?? null }))
    );
    io.to(currentRoomCode).emit("room:messageReaction", { messageId, reactions });
  });

  // Mesaja basili tutunca acilan "Bildir" - henuz bir moderasyon paneli
  // olmadigi icin KALICI bir yere YAZILMIYOR, ama sunucu loguna gercekten
  // dusuyor (oda kodu/mesaj id/bildiren) - ileride bir panel eklenince
  // buradan baslanabilir, simdilik "bildirildi" geri bildirimi gercek bir
  // sunucu olayina dayaniyor, sadece client tarafinda gosterilen bos bir
  // alert DEGIL.
  socket.on(
    "message:report",
    async ({ messageId, category, reason }: { messageId: string; category?: string; reason?: string }, ack) => {
      if (!currentRoomCode || !isNonEmptyString(messageId, 100)) return ack?.({ ok: false });
      if (!isOptionalString(category, 40) || !isOptionalString(reason, 500)) return ack?.({ ok: false });
      if (!allow("message:report", 10, 60_000)) return ack?.({ ok: false });
      const room = getRoom(currentRoomCode);
      if (!room) return ack?.({ ok: false });
      const record = recentRoomMessages.get(currentRoomCode)?.get(messageId) ?? null;
      const reporterName = room.participants.get(socket.id)?.name || "?";
      console.warn(
        `[message:report] oda=${currentRoomCode} mesajId=${messageId} bildiren=${reporterName} (${myUserId || "misafir"})`
      );
      // Hesabi olmayan (misafir) biri sikayet kaydi olusturamaz - sadece kayda gecer.
      if (!myDb || !myUserId) return ack?.({ ok: true });
      const cat: ReportCategory = REPORT_CATEGORIES.includes(category as ReportCategory) ? (category as ReportCategory) : "other";
      const ok = await submitReportV2(myDb, {
        targetUserId: record?.userId ?? null,
        category: cat,
        details: (reason || "").trim(),
        contextType: "room_message",
        contextId: currentRoomCode,
        evidence: {
          verified: false,
          source: "server-room-buffer",
          roomCode: currentRoomCode,
          roomTitle: room.title,
          messageId,
          fromName: record?.fromName ?? null,
          text: record?.text ?? null,
          mediaUrl: record?.mediaUrl ?? null,
          sentAt: record ? new Date(record.ts).toISOString() : null,
        },
      });
      ack?.({ ok });
    }
  );

  socket.on("host:kick", ({ targetSocketId }: { targetSocketId: string }, ack) => {
    if (!currentRoomCode || !isNonEmptyString(targetSocketId, 100)) return ack?.({ ok: false });
    const room = getRoom(currentRoomCode);
    if (!room) return ack?.({ ok: false });
    // Katilimci kickParticipant() ile odadan silinmeden ONCE isimlerini al -
    // silindikten sonra room.participants'ta artik bulunamaz.
    const targetName = room.participants.get(targetSocketId)?.name || "Misafir";
    const byName = room.participants.get(socket.id)?.name || myName;
    const targetUserId = room.participants.get(targetSocketId)?.userId ?? null;
    const ok = kickParticipant(room, socket.id, targetSocketId);
    if (ok) {
      io.sockets.sockets.get(targetSocketId)?.leave(currentRoomCode);
      io.to(targetSocketId).emit("room:kicked");
      broadcastRoom(currentRoomCode);
      // Atilan kisi artik bu odayi goremez (bkz. Room.bannedUserIds): eski
      // daveti silinir, oda listeleri (ayni hesabin tum cihazlari dahil)
      // hemen yenilenir.
      // Sesli sohbetten de hemen dusur - yoksa atilan kisi konusmaya/
      // dinlemeye devam ederdi.
      const kickedVoice = voiceRooms.get(currentRoomCode);
      if (kickedVoice?.delete(targetSocketId)) {
        if (kickedVoice.size === 0) voiceRooms.delete(currentRoomCode);
        for (const other of kickedVoice.keys()) io.to(other).emit("voice:peer-left", { socketId: targetSocketId });
        emitRoomMics(currentRoomCode);
      }
      if (targetUserId) pendingInvites.get(targetUserId)?.delete(currentRoomCode);
      void broadcastRoomsList();
      // Rave'deki gibi: odadan atma sohbet akisinda ozel ikonlu bir sistem
      // mesaji olarak gorunur (bkz. RoomScreen.tsx "kicked" render dali).
      io.to(currentRoomCode).emit("room:chat", {
        system: true,
        kind: "kicked",
        targetName,
        byName,
        text: `${targetName}, ${byName} tarafindan atildi.`,
        ts: Date.now(),
      });
    }
    ack?.({ ok });
  });

  // Odanin duzenini degistiren olaylar (liderlik devri, moderatorluk,
  // sohbet yasagi, susturma) sohbet akisina "atildi" kartiyla AYNI gorunumde
  // bir bilgilendirme olarak duser (bkz. RoomScreen.tsx "roomEvent" dali).
  // Metin istemcide, kullanicinin dilinde kurulur; "text" eski surumler icin.
  function emitRoomEvent(code: string, roomEvent: string, targetSocketId: string, fallback: (name: string) => string) {
    const target = getRoom(code)?.participants.get(targetSocketId);
    if (!target) return;
    const targetName = target.name || "Misafir";
    io.to(code).emit("room:chat", {
      system: true,
      kind: "roomEvent",
      roomEvent,
      targetSocketId,
      targetName,
      text: fallback(targetName),
      ts: Date.now(),
    });
  }

  socket.on("host:transfer", ({ targetSocketId }: { targetSocketId: string }, ack) => {
    if (!currentRoomCode || !isNonEmptyString(targetSocketId, 100)) return ack?.({ ok: false });
    const room = getRoom(currentRoomCode);
    if (!room) return ack?.({ ok: false });
    const ok = transferHost(room, socket.id, targetSocketId);
    if (ok) {
      broadcastRoom(currentRoomCode);
      emitRoomEvent(currentRoomCode, "hostTransferred", targetSocketId, (n) => `${n} artik kurucu.`);
    }
    ack?.({ ok });
  });

  // Moderatorluk ver/geri al - lider HER ZAMAN, bir moderator ise SADECE
  // baska bir moderator/lider OLMAYAN birine moderatorluk VEREBILIR;
  // moderatorlugu geri almak SADECE liderin elinde (bkz. rooms.ts
  // setModerator/canModerate - en fazla MAX_MODERATORS kisi ayni anda
  // moderator olabilir).
  socket.on("host:setModerator", ({ targetSocketId, value }: { targetSocketId: string; value: boolean }, ack) => {
    if (!currentRoomCode || !isNonEmptyString(targetSocketId, 100) || !isBoolean(value)) return ack?.({ ok: false });
    const room = getRoom(currentRoomCode);
    if (!room) return ack?.({ ok: false });
    const ok = setModerator(room, socket.id, targetSocketId, value);
    if (ok) {
      broadcastRoom(currentRoomCode);
      emitRoomEvent(currentRoomCode, value ? "modGranted" : "modRevoked", targetSocketId, (n) => (value ? `${n} artik lider.` : `${n} artik lider degil.`));
    }
    ack?.({ ok });
  });

  // Kullanici raporlama (roadmap AŞAMA 11 - Moderasyon). Su an sadece kayit
  // altina aliyor; goruntuleme/aksiyon almak icin ayri bir admin arayuzu
  // gerekir (bu asamanin kapsami disinda).
  socket.on(
    "report:submit",
    async (
      {
        targetUserId,
        reason,
        category,
        contextType,
        contextId,
      }: { targetUserId?: string; targetMessageId?: string; reason?: string; category?: string; contextType?: string; contextId?: string },
      ack
    ) => {
      if (!requireAuth(ack)) return;
      if (!isOptionalString(targetUserId, 200) || !isOptionalString(reason, 500)) return ack?.({ ok: false });
      if (!isOptionalString(category, 40) || !isOptionalString(contextType, 40) || !isOptionalString(contextId, 200)) return ack?.({ ok: false });
      const cat: ReportCategory = REPORT_CATEGORIES.includes(category as ReportCategory) ? (category as ReportCategory) : "other";
      const details = (reason || "").trim();
      // Eski surum: sebep zorunluydu. Yeni surum: kategori yeterli.
      if (!category && !details) return ack?.({ ok: false });
      if (!allow("report:submit", 10, 60_000)) return ack?.({ ok: false, error: "Cok fazla rapor, biraz bekle." });
      const ok = await submitReportV2(myDb!, {
        targetUserId: targetUserId || null,
        category: cat,
        details,
        contextType: contextType || null,
        contextId: contextId || null,
        evidence: null,
      });
      ack?.({ ok });
    }
  );


  // Ayarlar ekranindaki "Hesabi Sil" - GERCEK ve GERI ALINAMAZ bir silme.
  // delete_own_account() RPC'si (bkz. migration 0012) sadece caginin KENDI
  // auth.uid()'sini silebiliyor, ON DELETE CASCADE sayesinde profil/DM/
  // arkadaslik/galeri gibi butun bagimli veriler de otomatik siliniyor.
  socket.on("account:delete", async (_data, ack) => {
    if (!requireAuth(ack)) return;
    if (!allow("account:delete", 3, 60_000)) return ack?.({ ok: false, error: "Cok fazla deneme, biraz bekle." });
    // Once kullanicinin YUKLEDIGI dosyalar (profil fotografi, kapak,
    // galeri, gonderi ve sohbet medyasi) silinir - yoksa hesap gitse de
    // dosyalar sunucuda kalirdi. Bir dosya silinemezse bile hesap silinir.
    await purgeUserStorage(myDb!, myUserId!).catch(() => {});
    const { error } = await myDb!.rpc("delete_own_account");
    ack?.({ ok: !error, error: error?.message });
  });

  // Push bildirim token kaydi (roadmap AŞAMA 9). Gercek teslimat icin
  // mobil tarafin expo-notifications ile gercek bir cihaz/token elde
  // etmesi gerekir - bu sadece sunucu tarafi altyapisi.
  socket.on(
    "push:registerToken",
    async ({ token, platform }: { token: string; platform: PushPlatform }, ack) => {
      if (!requireAuth(ack) || !isNonEmptyString(token, 300) || !isOneOf(platform, ["ios", "android", "web"])) {
        return ack?.({ ok: false });
      }
      await registerPushToken(myDb!, myUserId!, token, platform);
      ack?.({ ok: true });
    }
  );

  // "Tum Cihazlardan Cikis" - bu hesabin BUTUN telefonlardaki push
  // token'larini siler (oturumlari Supabase kapatir, bkz. ProfileScreen.tsx
  // signOut scope "global"); yoksa cikis yapilan telefonlara bildirim
  // gelmeye devam ederdi.
  socket.on("push:unregisterAll", async (_data, ack) => {
    if (!requireAuth(ack)) return;
    await myDb!.from("push_tokens").delete().eq("user_id", myUserId);
    ack?.({ ok: true });
  });

  // "Verilerimi Indir" (KVKK/GDPR) - kullanicinin KENDI verilerini tek bir
  // JSON olarak dondurur. Sorgular kullanicinin kendi oturumuyla (RLS)
  // yapilir, yani baskasinin verisi buraya giremez. Her tablo en fazla
  // 5000 satir (cok buyuk hesaplarda cevap sismesin diye).
  socket.on("account:exportData", async (_data, ack) => {
    if (!requireAuth(ack)) return;
    if (!allow("account:exportData", 3, 10 * 60_000)) return ack?.({ ok: false, error: "Çok fazla deneme, biraz bekle." });
    const db = myDb!;
    const uid = myUserId!;
    const LIMIT = 5000;
    async function rows(table: string, column: string, orderBy?: string): Promise<unknown[]> {
      let q = db.from(table).select("*").eq(column, uid).limit(LIMIT);
      if (orderBy) q = q.order(orderBy, { ascending: true });
      const { data } = await q;
      return data || [];
    }
    try {
      const [profile, posts, postVotes, gallery, dmMessages, groupMessages, groupMemberships, roomEvents, roomLikes, blocks, friendsA, friendsB, requestsOut, requestsIn] =
        await Promise.all([
          // Ozel sutunlar (il, bildirim tercihleri, oda varsayilanlari) tablodan
          // dogrudan okunamadigi icin (0069) ayrica eklenir. "*" izin hatasi
          // verirse herkese acik sutunlarla devam edilir.
          (async () => {
            let { data: row } = await db.from("profiles").select("*").eq("id", uid).maybeSingle();
            if (!row) row = (await db.from("profiles").select(EXPORT_PROFILE_COLUMNS).eq("id", uid).maybeSingle()).data as any;
            const priv = await getMyPrivateSettings(db, uid).catch(() => null);
            return row || priv ? { ...(row || {}), ...(priv || {}) } : null;
          })(),
          rows("posts", "user_id", "created_at"),
          rows("post_poll_votes", "user_id"),
          rows("gallery_photos", "user_id"),
          rows("dm_messages", "from_user", "created_at"),
          rows("group_messages", "from_user", "created_at"),
          rows("group_members", "user_id"),
          rows("room_events", "user_id", "created_at"),
          rows("room_event_likes", "user_id"),
          rows("blocks", "blocker"),
          rows("friendships", "user_a"),
          rows("friendships", "user_b"),
          rows("friend_requests", "from_user"),
          rows("friend_requests", "to_user"),
        ]);
      ack?.({
        ok: true,
        data: {
          exportedAt: new Date().toISOString(),
          app: "LUNA",
          account: { userId: uid },
          profile,
          posts,
          postPollVotes: postVotes,
          galleryPhotos: gallery,
          sentDirectMessages: dmMessages,
          sentGroupMessages: groupMessages,
          groupMemberships,
          roomHistory: roomEvents,
          likedRoomHistory: roomLikes,
          blockedUsers: blocks,
          friendships: [...friendsA, ...friendsB],
          friendRequests: { sent: requestsOut, received: requestsIn },
        },
      });
    } catch {
      ack?.({ ok: false, error: "Veriler hazırlanamadı, tekrar dene." });
    }
  });

  socket.on("push:unregisterToken", async ({ token }: { token: string }, ack) => {
    if (!requireAuth(ack) || !isNonEmptyString(token, 300)) return ack?.({ ok: false });
    await unregisterPushToken(myDb!, token);
    ack?.({ ok: true });
  });

  // Host kendi mikrofonunu actiginda/kapattiginda (bkz. RoomScreen.tsx -
  // isHost && voice.connected/voice.muted'i izleyen useEffect) odanin
  // mikrofon politikasini gunceller: host'un mikrofonu ACIKKEN (Ses: Acik)
  // HERKES mikrofon acabilir, KAPALIYKEN (Ses: Kapali, ya da hic baglanmamisken)
  // SADECE host acabilir. Ayri bir "ayar" degil, dogrudan host'un canli
  // mikrofon durumunun yansimasi.
  // silent: lider yalnizca KENDI mikrofonunu acip kapattiginda gelir - oda
  // ayari yine degisir ama sohbete bilgilendirme karti DUSMEZ. Kart yalnizca
  // Ayarlar'dan "Sesli Sohbet" acilip kapatilinca gosterilir.
  socket.on("voice:hostMicOpen", ({ open, silent }: { open: boolean; silent?: boolean }) => {
    if (!currentRoomCode || !isBoolean(open)) return;
    const room = getRoom(currentRoomCode);
    if (!room) return;
    const changed = setHostMicOpen(room, socket.id, open);
    if (!changed) return;
    broadcastRoom(currentRoomCode);
    // Kilitlenince ZATEN sesli sohbette mikrofonu acik olan (host haric)
    // herkesin mikrofonu kapatilir (bkz. voiceForceMute). Acilinca kimse
    // otomatik acilmaz - herkes kendi mikrofonunu kendisi acar.
    if (!open) {
      for (const sid of room.participants.keys()) {
        // Kurucunun ve liderlerin mikrofonu KAPANMAZ (kullanici).
        if (sid !== room.hostSocketId && !isModerator(room, sid)) voiceForceMute(currentRoomCode, sid);
      }
    }
    // Gizlilik/oynatma modu ile AYNI sekilde: Ayarlar panelindeki "Ses"
    // (mikrofon kilidi) degisince de sohbet akisina bildiri karti dusuyor
    // (bkz. RoomScreen.tsx "settings" render dali).
    if (silent === true) return;
    const byName = room.participants.get(socket.id)?.name || myName;
    const byAvatarUrl = room.participants.get(socket.id)?.avatarUrl ?? null;
    const micValue = open ? "Açık" : "Kapalı";
    io.to(currentRoomCode).emit("room:chat", {
      system: true,
      kind: "settings",
      byName,
      byAvatarUrl,
      settingLabel: "Sesli Sohbet",
      settingValue: micValue,
      settingKey: "micOpenToAll",
      settingRawValue: open ? "open" : "closed",
      text: `${byName} sesli sohbeti "${micValue}" yapti.`,
      ts: Date.now(),
    });
  });

  // Host, Katilimcilar panelindeki mikrofon ikonuyla BELIRLI bir katilimciyi
  // zorla susturur/geri acar - oda "Ses" kilidinden (micOpenToAll) BAGIMSIZ.
  // Host kendini bu yoldan susturamaz (bkz. rooms.ts setParticipantMuted).
  socket.on("room:muteParticipant", ({ targetSocketId, muted }: { targetSocketId: string; muted: boolean }, ack) => {
    if (!currentRoomCode) return ack?.({ ok: false, error: "Bir odada degilsin." });
    if (!isNonEmptyString(targetSocketId, 100) || !isBoolean(muted)) return ack?.({ ok: false, error: "Gecersiz istek." });
    const room = getRoom(currentRoomCode);
    if (!room) return ack?.({ ok: false, error: "Oda bulunamadi." });
    const applied = setParticipantMuted(room, socket.id, targetSocketId, muted);
    if (!applied) return ack?.({ ok: false, error: "Bu islemi sadece lider/moderator yapabilir." });
    ack?.({ ok: true });
    broadcastRoom(currentRoomCode);
    // Susturulan kisi sesli sohbete bagliysa mikrofonu ANINDA kapatilir;
    // geri acilinca kisi mikrofonu kendisi acar ("voice:micState" kontrolu).
    if (muted) voiceForceMute(currentRoomCode, targetSocketId);
    emitRoomEvent(currentRoomCode, muted ? "muted" : "unmuted", targetSocketId, (n) => (muted ? `${n} susturuldu.` : `${n} artik konusabiliyor.`));
  });

  // Kamera ikonu (bkz. rooms.ts Participant.camMuted) - LUNA'da gercek bir
  // kamera yayini YOK, bu yuzden "izin" (micOpenToAll gibi) kavrami burada
  // gecerli degil: kisi KENDI satirini her zaman serbestce degistirebilir,
  // baskasininkini ise SADECE lider/moderator (setParticipantCamMuted
  // icindeki canModerate kontrolu).
  socket.on("room:setCamMuted", ({ targetSocketId, camMuted }: { targetSocketId: string; camMuted: boolean }, ack) => {
    if (!currentRoomCode) return ack?.({ ok: false, error: "Bir odada degilsin." });
    if (!isNonEmptyString(targetSocketId, 100) || !isBoolean(camMuted)) return ack?.({ ok: false, error: "Gecersiz istek." });
    const room = getRoom(currentRoomCode);
    if (!room) return ack?.({ ok: false, error: "Oda bulunamadi." });
    const applied = setParticipantCamMuted(room, socket.id, targetSocketId, camMuted);
    if (!applied) return ack?.({ ok: false, error: "Bu islemi sadece lider/moderator yapabilir." });
    ack?.({ ok: true });
    broadcastRoom(currentRoomCode);
  });

  // "Chati Kapat/Ac" - room:muteParticipant ile AYNI yetki kurali
  // (canModerate), ama sesi degil SOHBETE YAZMAYI kapatir.
  socket.on("room:setChatBanned", ({ targetSocketId, banned }: { targetSocketId: string; banned: boolean }, ack) => {
    if (!currentRoomCode) return ack?.({ ok: false, error: "Bir odada degilsin." });
    if (!isNonEmptyString(targetSocketId, 100) || !isBoolean(banned)) return ack?.({ ok: false, error: "Gecersiz istek." });
    const room = getRoom(currentRoomCode);
    if (!room) return ack?.({ ok: false, error: "Oda bulunamadi." });
    const applied = setChatBanned(room, socket.id, targetSocketId, banned);
    if (!applied) return ack?.({ ok: false, error: "Bu islemi sadece lider/moderator yapabilir." });
    ack?.({ ok: true });
    broadcastRoom(currentRoomCode);
    emitRoomEvent(currentRoomCode, banned ? "chatBanned" : "chatUnbanned", targetSocketId, (n) => (banned ? `${n} sohbete yazamiyor.` : `${n} yeniden yazabiliyor.`));
  });

  // ---- Oda ici sesli sohbet (kendi WebRTC sistemimiz, DM aramalariyla ayni) ----

  // Bu socket'in konusma izni: host her zaman; digerleri sadece sesli
  // sohbet herkese aciksa (micOpenToAll) VE host onu ayrica susturmadiysa.
  function voiceCanPublish(code: string, sid: string): boolean {
    const room = getRoom(code);
    if (!room) return false;
    if (isHost(room, sid)) return true;
    // Oda mikrofon izni kapaliyken de kurucu ve liderler konusabilir.
    const p = room.participants.get(sid);
    return (room.micOpenToAll || Boolean(p?.isModerator)) && !p?.muted;
  }

  // Bir kisinin mikrofonunu sunucu tarafinda kapatir: kisiye haber verir ve
  // digerlerine "mikrofonu kapali" yayinlar.
  function voiceForceMute(code: string, sid: string) {
    const members = voiceRooms.get(code);
    const m = members?.get(sid);
    if (!members || !m) return;
    io.to(sid).emit("voice:forceMute");
    if (!m.micOn) return;
    m.micOn = false;
    for (const other of members.keys()) {
      if (other !== sid) io.to(other).emit("voice:micState", { socketId: sid, on: false });
    }
    emitRoomMics(code);
  }

  function voiceLeave() {
    if (!myVoiceRoom) return;
    const code = myVoiceRoom;
    myVoiceRoom = null;
    const members = voiceRooms.get(code);
    if (!members) return;
    // Zaten cikarilmissak (orn. odadan atilinca) tekrar haber vermeye gerek yok.
    if (!members.delete(socket.id)) return;
    if (members.size === 0) voiceRooms.delete(code);
    for (const other of members.keys()) io.to(other).emit("voice:peer-left", { socketId: socket.id });
    emitRoomMics(code);
  }

  socket.on("voice:join", (data: { micOn?: boolean } | undefined, ack) => {
    if (!currentRoomCode) return ack?.({ ok: false, error: "Once bir odaya katil." });
    const code = currentRoomCode;
    if (!getRoom(code)?.participants.has(socket.id)) return ack?.({ ok: false, error: "Oda bulunamadi." });
    voiceLeave();
    const canPublish = voiceCanPublish(code, socket.id);
    const micOn = canPublish && data?.micOn === true;
    let members = voiceRooms.get(code);
    if (!members) {
      members = new Map();
      voiceRooms.set(code, members);
    }
    const peers = Array.from(members.entries()).map(([sid, m]) => ({ socketId: sid, micOn: m.micOn }));
    members.set(socket.id, { micOn });
    myVoiceRoom = code;
    ack?.({ ok: true, peers, canPublish });
    // Mevcut uyeler YENI gelene teklif (offer) gonderir (bkz. useVoiceChat.ts).
    for (const p of peers) {
      io.to(p.socketId).emit("voice:peer-joined", { socketId: socket.id });
      io.to(p.socketId).emit("voice:micState", { socketId: socket.id, on: micOn });
    }
    emitRoomMics(code);
  });

  // Odaya yeni giren (ya da sesli sohbete girmemis) biri o an kimin
  // mikrofonunun acik oldugunu sorar.
  socket.on("voice:roomMics:get", (ack) => {
    if (typeof ack !== "function") return;
    ack({ ok: true, mics: currentRoomCode ? roomMicsOf(currentRoomCode) : {} });
  });

  // Konusan kisi kendi ses seviyesini (0-1) bildirir; odadaki herkese
  // iletilir ki sesli sohbete girmemis olanlar da kimin konustugunu gorsun.
  // 0 = sustu. Sik gelirse (150 ms'den once) yoksayilir, 0 haric.
  socket.on("voice:level", (data: { level?: number } | undefined) => {
    if (!myVoiceRoom || typeof data?.level !== "number" || !Number.isFinite(data.level)) return;
    const me = voiceRooms.get(myVoiceRoom)?.get(socket.id);
    if (!me) return;
    const level = me.micOn ? Math.max(0, Math.min(1, data.level)) : 0;
    const now = Date.now();
    if (level === (me.level ?? 0)) return;
    if (level > 0 && now - (me.levelAtMs ?? 0) < 150) return;
    me.level = level;
    me.levelAtMs = now;
    io.to(myVoiceRoom).emit("voice:level", { socketId: socket.id, level });
  });

  socket.on("voice:leave", () => {
    voiceLeave();
  });

  // SDP/ICE mesajini SADECE ayni odanin sesli sohbetindeki birine iletir.
  socket.on("voice:signal", (data: { toSocketId?: string; kind?: string; data?: unknown } | undefined) => {
    if (!myVoiceRoom || !data || !isNonEmptyString(data.toSocketId, 100)) return;
    if (data.kind !== "offer" && data.kind !== "answer" && data.kind !== "ice") return;
    if (data.toSocketId === socket.id || !voiceRooms.get(myVoiceRoom)?.has(data.toSocketId)) return;
    if (JSON.stringify(data.data ?? null).length > 20000) return;
    io.to(data.toSocketId).emit("voice:signal", { fromSocketId: socket.id, kind: data.kind, data: data.data });
  });

  // Mikrofon ac/kapat - acmak icin konusma izni gerekir.
  socket.on("voice:micState", (data: { on?: boolean } | undefined, ack) => {
    if (!myVoiceRoom || !isBoolean(data?.on)) return ack?.({ ok: false });
    const members = voiceRooms.get(myVoiceRoom);
    const me = members?.get(socket.id);
    if (!members || !me) return ack?.({ ok: false });
    if (data!.on && !voiceCanPublish(myVoiceRoom, socket.id)) {
      return ack?.({ ok: false, error: "Su an konusma iznin yok." });
    }
    ack?.({ ok: true });
    if (me.micOn === data!.on) return;
    me.micOn = data!.on!;
    if (!me.micOn) me.level = 0;
    for (const other of members.keys()) {
      if (other !== socket.id) io.to(other).emit("voice:micState", { socketId: socket.id, on: me.micOn });
    }
    emitRoomMics(myVoiceRoom);
  });
});

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
server.listen(PORT, () => {
  console.log(`rave-clone server dinliyor: http://localhost:${PORT}`);
  if (!isSupabaseConfigured()) {
    console.warn("UYARI: SUPABASE_URL / SUPABASE_ANON_KEY tanimli degil - arkadaslik/DM ozellikleri calismayacak.");
  }
  warmUpNsfwModel();
});

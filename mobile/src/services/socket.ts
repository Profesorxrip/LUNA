import { refreshIceServers } from "../utils/webrtc";
import { translateAckArgs } from "../utils/serverErrors";
import { io, Socket } from "socket.io-client";
import { currentDevServerUrl, pickServerUrl } from "../utils/devServerUrl";

// Gercek cihazdan test ederken mobile/.env dosyasina
// EXPO_PUBLIC_SERVER_URL=http://<sunucu-cihazinin-LAN-IP'si>:3000 yaz -
// "localhost" telefonun KENDI icini gosterir, sunucuyu calistiran
// cihazi degil. .env yoksa/tanimli degilse localhost'a duser.
// Gelistirmede ev agi adresi degismisse Expo'nun guncel adresine gore
// kendiliginden duzeltilir (bkz. utils/devServerUrl.ts).
export const SERVER_URL = pickServerUrl(
  process.env.EXPO_PUBLIC_SERVER_URL || "http://localhost:3000",
  __DEV__ ? currentDevServerUrl() : null,
  __DEV__
);

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(SERVER_URL, { transports: ["websocket"] });
    // Sunucu cevaplarindaki hata yazilari kullanicinin diline cevrilir
    // (bkz. utils/serverErrors.ts). Tek yerden: her emit'in cevabi buradan gecer.
    const created = socket;
    const rawEmit = created.emit.bind(created);
    (created as any).emit = (event: string, ...args: any[]) => {
      const last = args[args.length - 1];
      if (typeof last === "function") {
        args[args.length - 1] = (...res: unknown[]) => {
          translateAckArgs(res);
          return last(...res);
        };
      }
      return rawEmit(event, ...args);
    };
    // Her baglantida aramalar icin guncel aktarma sunucusu listesini al.
    const connected = socket;
    connected.on("connect", () => refreshIceServers(connected));
  }
  return socket;
}

export interface Participant {
  socketId: string;
  name: string;
  isHost: boolean;
  muted: boolean;
  userId?: string | null;
  avatarUrl?: string | null;
  handle?: string | null;
  // Sunucu baglanirken IP'den (ya da kayitli profilden) belirliyor - bkz.
  // server/src/geoip.ts. RoomParticipantDetail'deki (RoomPreviewScreen.tsx)
  // AYNI alan, ama buraya (canli oda - ParticipantsModal.tsx) hic
  // eklenmemisti, bu yuzden sunucu gonderiyor olsa bile hic gosterilmiyordu.
  country?: string | null;
  // Oda haritasi icin - sadece "Konumu Gizle" kapali olup paylasmayi
  // SECEN katilimcilarda dolu (bkz. RoomMapSheet.tsx).
  location?: { lat: number; lng: number } | null;
  // Odaya giris ani (sunucu saati) - "+" kutusundaki "son gireni at"
  // kisayolu en son gireni bununla bulur (bkz. RoomScreen.tsx kickLastJoined).
  joinedAtMs?: number;
  // Lider bu katilimciya moderatorluk verdi mi (bkz. ProfileOptionsSheet.tsx,
  // server/src/rooms.ts canModerate) - moderatorler liderin yetkilerinin
  // AYNISINI kullanabilir, ama SADECE baska bir moderator/lider OLMAYAN
  // birine karsi.
  isModerator?: boolean;
  // Lider/moderator bu katilimcinin sohbete YAZMASINI kapatti mi (bkz.
  // RoomScreen.tsx chat:send ack, ProfileOptionsSheet.tsx "Chati Kapat/Ac").
  chatBanned?: boolean;
  // Kamera ikonu SADECE GORSEL bir durum (bkz. server/src/rooms.ts
  // Participant.camMuted) - LUNA'da gercek bir kamera yayini yok. Lider/
  // moderator ya da kisinin KENDISI (acmak icin izin GEREKMEZ, mikrofondan
  // farkli olarak) "room:setCamMuted" ile degistirir.
  camMuted?: boolean;
}

/** Oynatilan medyanin turu - bkz. sunucu tarafi rooms.ts:
 * - youtube: url = video ID, tam senkron.
 * - hls/mp4: url = dogrudan stream linki, tam senkron (native HLS oynatici).
 * - external: Netflix/Prime/Disney+/HBO Max gibi DRM'li platformlar - sadece
 *   harici acilir, OTOMATIK SENKRON YOK (platform kullanim sartlari geregi). */
export type SourceType = "youtube" | "hls" | "mp4" | "external";

export interface MediaSource {
  type: SourceType;
  url: string;
  label?: string;
  coverUrl?: string; // orn. Netflix/harici icerikte host'un yapistirdigi kapak gorseli linki
  // YouTube oEmbed'den gelen kanal adi (bkz. utils/youtube.ts) - video
  // altindaki kompakt "su an oynatiliyor" barinda baslik altinda gosterilir
  // (bkz. NowPlayingBar.tsx). Diger kaynak turlerinde dolmaz.
  channelName?: string;
  // Videonun suresi (saniye) - SADECE gosterim icin (oylama kartindaki sure
  // etiketi); bilinmiyorsa dolmaz ve etiket gosterilmez.
  durationSeconds?: number;
}

export interface PlaybackState {
  source: MediaSource | null;
  isPlaying: boolean;
  positionSeconds: number;
  updatedAtMs: number;
  durationSeconds?: number | null;
  // Video kalitesi/altyazi/dublaj gibi KISISEL degil - oda genelinde TEK bir
  // ortak hiz, sadece lider degistirebilir (bkz. VideoSettingsSheet.tsx).
  playbackRate: number;
}

export interface BufferingState {
  anyoneBuffering: boolean;
  names: string[];
}

// Ayarlar ekranindaki GIZLILIK/PLAYBACK secenekleri - bkz. server/src/rooms.ts
// ayni isimli tiplerin aciklamalari (ayni anlama geliyorlar).
export type PrivacyLevel = "open" | "nearby" | "friends" | "invite";
export type PlaybackMode = "leader" | "playOnly" | "autoplay" | "vote";

export interface PollProposal {
  id: string;
  source: MediaSource;
  proposedByName: string;
}

export interface Poll {
  proposals: PollProposal[];
  votes: Record<string, string>; // voterSocketId -> proposalId
  deadlineMs: number | null; // null = suresiz (video oynarken toplanan oneriler)
}

export interface RoomState {
  // Mesaj gonderilirken sunucunun saati (bkz. utils/playbackSync.ts ClockOffset).
  serverNowMs?: number;
  // Oda kurulum suresinin bitecegi an (sunucu saati) - bkz. server rooms.ts ROOM_SETUP_MS.
  setupEndsAtMs?: number;
  code: string;
  title: string;
  isPublic: boolean;
  privacy: PrivacyLevel;
  playbackMode: PlaybackMode;
  autoTranslateChat: boolean;
  // Host odayi "18+ icerik" olarak isaretledi mi - Ayarlar ekranindaki
  // "Yetiskin Icerigini Gizle" acik olan kullanicilarin Discover'inda bu
  // oda hic gorunmez (bkz. server/src/rooms.ts visibleToViewer).
  isAdult: boolean;
  poll: Poll | null;
  hostSocketId: string;
  participants: Participant[];
  playback: PlaybackState;
  buffering: BufferingState;
  // Bu odada "onceki video" ikonuyla donulebilecek bir kayit var mi (bkz.
  // server/src/rooms.ts videoHistory) - "Liderin Secimi" disinda butonu
  // HERKES gorur, ama bu false'ken yine de soluk/dokunulamaz kalir.
  hasPreviousVideo: boolean;
  // "Liderin Secimi" DISINDAKI modlarda "sıradakine geç"/"onceki video"
  // butonlarina su ana kadar verilen oy sayisi (bkz. rooms.ts
  // voteSkipToNext/voteGoToPrevious) - katilimcilarin yarisindan fazlasi
  // ayni yonde birikince sunucu eylemi gercekten uygular.
  nextVideoVoteCount: number;
  previousVideoVoteCount: number;
  // Su an oynayan videoyu kalbe basarak "begenen" katilimci sayisi (bkz.
  // server/src/rooms.ts likeVideo/unlikeVideo) - video degisince sifirlanir.
  likeCount: number;
  // "Sadece Oynat" modunda beklemede olan videolar (bkz. server/src/rooms.ts
  // enqueueSource/advanceQueue) - diger modlarda hep bos dizi gelir.
  videoQueue: MediaSource[];
  // Secme ekranindaki platform onerileri (oynayan videonun ilgili videolari).
  suggestions?: MediaSource[];
  // Oynayan video dogal olarak bitti (yeniden oynatilinca false olur).
  videoEnded?: boolean;
  // true ise sesli sohbette HERKES mikrofonunu acabilir; false ise SADECE
  // host acabilir (bkz. server/src/rooms.ts micOpenToAll).
  micOpenToAll: boolean;
  // "+18 icerik" icin su ana kadar toplanan "Atla" oy sayisi (bkz.
  // RoomScreen.tsx adultBlurActive, server/src/rooms.ts voteSkipAdultContent).
  adultSkipVoteCount: number;
}

export interface ChatMessage {
  // Mesaj sonradan duzenlendiyse (bkz. chat:edit) duzenlenme zamani.
  editedAt?: number;
  // Sadece "chat:send" ile gonderilen gercek kullanici mesajlarinda var -
  // sistem mesajlarinin (kicked/joined/vb.) id'si yok, cift-tik tepki
  // alamazlar. Mesaj kalici degil ama id oda hafizadayken tepkileri
  // eslestirmek icin yeterli.
  id?: string;
  system: boolean;
  from?: string;
  fromSocketId?: string;
  /** Gonderenin hesabi (baglanti yenilenince socket.id degisir, bu degismez). */
  fromUserId?: string | null;
  fromAvatarUrl?: string | null;
  text: string;
  // Gercek fotograf mesaji - verilmisse "text" sadece yedek ozet ("📷 Fotograf").
  mediaUrl?: string;
  // Tek seferlik fotograf/video: sohbette icerik gosterilmez, bir kez acilir.
  viewOnce?: boolean;
  // YALNIZCA cihazda: gonderilmekte olan fotograf (sunucudan gelmez).
  // Fotograf "gonder"e basilir basilmaz sohbete duser; yukleme bitince
  // sunucudan gelen gercek mesaj bunun yerini alir.
  localId?: string;
  uploadState?: "uploading" | "failed";
  isAdult?: boolean;
  // "Chat Mesajlarini Otomatik Cevir" acikken SONRADAN ("room:chatTranslation"
  // ile) dolar - dil kodu -> cevrilmis metin (bkz. RoomScreen.tsx ChatBubbleRow).
  translations?: Record<string, string>;
  ts: number;
  replyTo?: DMReply | null;
  // Bu mesaja cift-tiklayarak tepki veren katilimcilar (bkz. "message:react" /
  // "room:messageReaction") - oda hafizadan silinince bu da gider, kalici degil.
  reactions?: { emoji: string; fromSocketId: string; fromName: string; fromAvatarUrl?: string | null }[];
  /** "text" her zaman duz bir yedek ozet tasir (bildirim/erisilebilirlik icin) -
   * "kind" verilmisse istemci asagidaki alanlarla Rave'deki gibi zengin
   * (ikonlu, kalin isimli) bir sistem mesaji ciziyor. */
  // Kullanici: "Mesaj gönderdiğimiz altbar grup mesajındakinin birebir
  // aynısı olsun" - grup/DM mesajlarindaki (GroupMessage) AYNI "kind"
  // degerleri ve alan isimleri (video/location/file/contact/poll/music/
  // sticker) buraya da eklendi (bkz. server/src/index.ts yeni chat:send*
  // olaylari) - SADECE "voice" (sesli mesaj) KASITLI OLARAK YOK, kullanici
  // odada bu ozellik istemedi.
  kind?: "nowPlaying" | "kicked" | "settings" | "roomEvent" | "joined" | "left" | "video" | "voice" | "location" | "file" | "contact" | "poll" | "music" | "sticker";
  durationMs?: number; // video / sesli mesaj
  latitude?: number; // location
  longitude?: number; // location
  fileName?: string; // file, music
  fileSize?: number; // file, music
  mimeType?: string; // file, music
  sharedUserId?: string; // contact
  sharedUserName?: string; // contact
  sharedUserHandle?: string | null; // contact
  sharedUserAvatarUrl?: string | null; // contact
  pollQuestion?: string; // poll
  pollOptions?: string[]; // poll
  pollOptionImages?: (string | null)[]; // poll
  pollVotes?: number[]; // poll
  myPollVote?: number | null; // poll - sadece client tarafinda tutulur
  stickerId?: string | null; // sticker (gif de "gif-" onekiyle sticker sayilir)
  title?: string; // nowPlaying
  // nowPlaying - kartin ait oldugu video (karttaki kalp bunu begenir)
  npUrl?: string;
  npType?: string;
  npCoverUrl?: string | null;
  // nowPlaying - buyuk ikon/aciklama secimi icin (bkz. RoomScreen.tsx
  // NOW_PLAYING_META) - "picked"/"previous" kisiye ozel (byName dolu),
  // "vote"/"queue"/"autoplay" sistem kaynakli (byName yok).
  nowPlayingReason?: "picked" | "previous" | "vote" | "queue" | "autoplay";
  targetName?: string; // kicked, joined, left, roomEvent
  // roomEvent - odanin duzenini degistiren olay (bkz. server emitRoomEvent)
  roomEvent?: "hostTransferred" | "modGranted" | "modRevoked" | "chatBanned" | "chatUnbanned" | "muted" | "unmuted";
  targetAvatarUrl?: string | null; // joined, left
  // joined/left - bu kart BENIMLE mi ilgili (kendi katilma/ayrilma anim) -
  // oyleyse RoomScreen.tsx karti saga, ChatBubbleRow'daki kendi mesaj
  // balonlarimla AYNI hizaya yaslar.
  targetSocketId?: string;
  byName?: string; // kicked, settings, nowPlaying
  byAvatarUrl?: string | null; // settings, nowPlaying
  settingLabel?: string; // settings - orn. "Gizlilik"
  // settings - oda ILK acildiginda dusen kart (kimse degistirmedi, oda bu
  // ayarla acildi): kartta "... degistirdi" yazilmaz.
  settingInitial?: boolean;
  settingValue?: string; // settings - orn. "Açık"
  // settings - buyuk ikonu secebilmek icin ham anahtar/deger (settingLabel/
  // settingValue zaten kullanicIya gosterilen Turkce metinler, ikon eslemesi
  // icin guvenilir degiller). Sohbet cevirisi/18+ icerik gibi kisiye ozel
  // ayarlar icin bildiri kartı dusmedigi icin bu ikisi burada yer almiyor.
  settingKey?: "privacy" | "playbackMode" | "micOpenToAll";
  settingRawValue?: string;
}

export interface ReactionEvent {
  emoji: string;
  from: string;
  ts: number;
}

export interface PublicRoomSummary {
  code: string;
  title: string;
  participantCount: number;
  source: MediaSource | null;
  isPublic: boolean;
  privacy: PrivacyLevel;
  isPlaying: boolean;
  positionSeconds: number;
  durationSeconds: number | null;
  isAdult: boolean;
  participants: { name: string; userId: string | null }[];
  // Oda onizleme ekraninda "Açıldı: 14:32" gibi gosterilir (bkz.
  // RoomPreviewScreen.tsx, server/src/rooms.ts mapRoomSummary).
  createdAtMs: number;
}

// Discover/"rooms:list" artik tek bir liste degil, 4 ayri bolum doner -
// bkz. server/src/rooms.ts listPublicRooms.
export interface DiscoverSections {
  invited: PublicRoomSummary[];
  friends: PublicRoomSummary[];
  nearby: PublicRoomSummary[];
  open: PublicRoomSummary[];
}

// Profil ekranindaki "Geçmiş"/"Beğenilenler" sekmeleri VE platform secme
// ekranindaki ayni isimli izgaralar icin ortak satir tipi (bkz. "user:
// roomHistory"/"user:likedHistory"). mediaUrl/mediaType doluysa bu video
// AYNI kaynakla yeniden acilabilir (bkz. MediaPickerSheet).
export interface HistoryItem {
  eventId: string;
  roomCode: string;
  mediaLabel: string;
  mediaCoverUrl: string | null;
  mediaType: string | null;
  mediaUrl: string | null;
  participantCount: number;
  createdAt: number;
  visibility?: "public" | "private" | "friends";
}

export interface RoomParticipantDetail {
  userId: string | null;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  country: string | null;
  isHost: boolean;
  // Odanin icindeki Uyeler listesindeki gibi "LIDER" etiketi icin.
  isModerator?: boolean;
  // Sesli sohbetteki GERCEK susturma durumu (bkz. server/src/index.ts
  // room:participants, room:muteParticipant) - RoomPreviewScreen.tsx'teki
  // mikrofon ikonu bunu yansitir.
  muted: boolean;
  // Kamera ikonu icin SADECE GORSEL durum (bkz. Participant.camMuted yorumu
  // yukarida) - RoomPreviewScreen.tsx'teki kamera ikonu bunu yansitir.
  camMuted: boolean;
  // Asagidaki 4 alan SUNUCUDAN GELMEZ (su an her zaman undefined/false) -
  // sunucu bu ekrana sadece TEK SEFERLIK bir anlik goruntu gonderiyor
  // (room:participants), sesli sohbetin o anki canli konusma durumu
  // ise HICBIR ZAMAN sunucuda tutulmuyor (bkz. ParticipantsModal.tsx
  // micOnBySocket/speakingSocketIds - sadece odaya FIILEN katilmis bir
  // cihazda bilinir). Yine de RoomPreviewScreen.tsx'teki ikon GORSELI
  // (kirmizi/gri/beyaz + dalgalanma) bu alanlara gore ciziliyor, boylece
  // ileride bu ekran da canli veriye baglanirsa SADECE veri kaynagi
  // degisir, ikon mantigi degismez.
  micOn?: boolean;
  micSpeaking?: boolean;
  camOn?: boolean;
  camSpeaking?: boolean;
}

export type FriendStatus = "none" | "outgoing" | "incoming" | "friends" | "blocked";

export interface FriendUser {
  userId: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
}

// Arkadaslar ekrani "Son Zamanlarda" sekmesi - arkadas olsun olmasin, son
// zamanlarda ayni odaya birlikte girdigimiz kisiler (bkz. server/src/
// index.ts recordTogether), en son birlikte olunan zamana gore sirali.
export interface RecentRoommate {
  userId: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  lastTogetherMs: number;
}

export interface DMReply {
  text: string;
  fromName: string;
  // Alinti kutusunda uygun ikonu/kucuk resmi gosterebilmek icin - bkz.
  // 0036_dm_reply_rich.sql. Sadece DM'de dolu gelir (RoomScreen.tsx'teki
  // ChatMessage.replyTo - AYNI tip - bunlari hic göndermez, dolayisiyla
  // oda sohbetinde hep undefined/null kalip düz metne geri doner).
  kind?: DMMessage["kind"] | null;
  mediaUrl?: string | null;
  // server/src/dm.ts DMReply'deki AYNI alanlar - bkz. orada.
  viewOnce?: boolean;
  stickerId?: string | null;
}

export interface DMMessage {
  id: string;
  // YALNIZCA cihazda: gonderilmekte olan fotograf (id "local-..." ile).
  // Yukleme bitince sunucudan gelen gercek mesaj bunun yerini alir.
  uploadState?: "uploading" | "failed";
  fromUserId: string;
  // Mesaj duzenlendiyse zamani.
  editedAt?: number | null;
  fromName: string;
  text: string;
  mediaUrl?: string;
  isAdult?: boolean;
  replyTo: DMReply | null;
  createdAt: number;
  expiresAt: number | null;
  // Bu mesaja cift-tiklayarak verilen tepki - sunucuda SAKLANMAZ, sadece
  // konusma acikken anlik olarak karsi tarafa iletilir (bkz. "dm:react" /
  // "dm:reaction"). Sunucuda KALICI (bkz. 0065_message_reactions.sql) -
  // konusma yeniden acilinca gecmisle birlikte geri gelir.
  myReaction?: string | null;
  peerReaction?: string | null;
  // "photo" (eski kayitlarda da gecerli varsayim), "voice", "location",
  // "file" - bkz. 0033_dm_message_kinds.sql. Eksikse ("text" varsayilani
  // disinda) mediaUrl varligina bakilarak "photo" kabul edilir (bkz.
  // DMScreen.tsx render dallanmasi) - eski, bu alani hic tasimayan
  // kayitlarla geriye uyumluluk icin.
  kind?: "text" | "photo" | "voice" | "location" | "file" | "video" | "call" | "contact" | "poll" | "music" | "sticker";
  durationMs?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  fileName?: string | null;
  fileSize?: number | null;
  mimeType?: string | null;
  // Sadece kind==="contact" oldugunda dolu - bkz. 0041_dm_contact_messages.sql.
  sharedUserId?: string | null;
  sharedUserName?: string | null;
  sharedUserHandle?: string | null;
  sharedUserAvatarUrl?: string | null;
  // Sadece kind==="poll" oldugunda dolu - bkz. 0042_dm_polls.sql. pollVotes[i]
  // = i. secenegin oy sayisi, myPollVote = kendi secimim (henuz oy
  // vermemişsem null) - "dm:pollVote" ile GERCEK ZAMANLI guncellenir.
  pollQuestion?: string | null;
  pollOptions?: string[] | null;
  pollOptionImages?: (string | null)[] | null;
  pollVotes?: number[] | null;
  myPollVote?: number | null;
  // Sadece kind==="sticker" oldugunda dolu - bkz. 0045_dm_sticker_messages.sql.
  // YA stickerId (bundle edilmis hazir paket) YA DA mediaUrl (kullanicinin
  // "Çıkartma oluştur" ile kendi yukledigi - bkz. 0046_dm_custom_stickers.sql)
  // dolu olur.
  stickerId?: string | null;
  // Sadece kind==="call" oldugunda dolu - bkz. 0035_dm_call_messages.sql.
  callIsVideo?: boolean | null;
  callStatus?: "completed" | "missed" | null;
  // Basili tutma menusu (Sil/Sabitle/Ilet) - bkz. 0037_dm_message_actions.sql.
  deletedForEveryone?: boolean;
  isForwarded?: boolean;
  // Tek-gorunumluk sesli mesaj - bkz. 0038_dm_voice_view_once.sql.
  // viewOnceConsumed true olunca mediaUrl sunucuda zaten null'dur.
  viewOnce?: boolean;
  viewOnceConsumed?: boolean;
}

// Bir sohbet icinde sabitlenmis TEK bir mesaj - ayni sohbette BIRDEN FAZLA
// olabilir (bkz. DMScreen.tsx pinnedMessages state'i). DIKKAT: FriendsScreen/
// dm:setPinned'deki "sohbeti sabitle"den TAMAMEN FARKLI bir kavram.
export interface DMPinnedMessage {
  message: DMMessage;
  pinnedBy: string;
  pinnedAt: number;
}

export interface GroupReply {
  text: string;
  fromName: string;
  kind?: Exclude<GroupMessage["kind"], "system"> | null;
  mediaUrl?: string | null;
  // server/src/group.ts GroupReply'deki AYNI alanlar - bkz. orada.
  viewOnce?: boolean;
  stickerId?: string | null;
}

// Grup sohbeti - DMMessage ile BIREBIR AYNI alanlar (bkz. server/src/
// group.ts GroupMessage) - "Hepsi birebir kişi mesajındaki gibi çalışsın"
// istegiyle grup, metin/foto/sesli/video/konum/dosya/muzik/kisi/anket/
// cikartma + yanitlama/sabitleme/silme ozelliklerinin TUMUNE ulasti. Alan
// isimleri DMMessage ile AYNI tutuldu ki bir grup mesaji DM'e iletilirken
// (bkz. GroupChatScreen.tsx forwardToUsers / "group:forwardToDm") dogrudan
// eslessin.
export interface GroupMessage {
  id: string;
  // YALNIZCA cihazda: gonderilmekte olan fotograf (id "local-..." ile).
  // Yukleme bitince sunucudan gelen gercek mesaj bunun yerini alir.
  uploadState?: "uploading" | "failed";
  groupId: string;
  fromUserId: string;
  // Mesaj duzenlendiyse zamani.
  editedAt?: number | null;
  fromName: string;
  text: string;
  createdAt: number;
  replyTo: GroupReply | null;
  // Grupta "myReaction/peerReaction" yerine (N kisi oldugu icin)
  // { kullaniciId: emoji } haritasi. Sunucuda KALICI (bkz.
  // 0065_message_reactions.sql) - SADECE gecmis yuklenirken dolar, ekran
  // bunu kendi reactionsByMessage state'ine aktarir (anlik degisiklikler
  // "group:reaction" olayiyla gelir).
  reactions?: Record<string, string>;
  kind?: "text" | "photo" | "voice" | "location" | "file" | "video" | "contact" | "poll" | "music" | "sticker" | "system";
  // kind "system" = bilgilendirme mesaji ("X gruptan ayrıldı" vb. - bkz.
  // 0066_group_system_messages.sql). Ekran metni bu alanlardan kendi
  // dilinde kurar (GroupChatScreen.tsx systemMessageText), "text" yedektir.
  systemEvent?: string | null;
  systemTargetId?: string | null;
  systemTargetName?: string | null;
  systemValue?: string | null;
  mediaUrl?: string | null;
  isAdult?: boolean;
  durationMs?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  fileName?: string | null;
  fileSize?: number | null;
  mimeType?: string | null;
  sharedUserId?: string | null;
  sharedUserName?: string | null;
  sharedUserHandle?: string | null;
  sharedUserAvatarUrl?: string | null;
  pollQuestion?: string | null;
  pollOptions?: string[] | null;
  pollOptionImages?: (string | null)[] | null;
  pollVotes?: number[] | null;
  myPollVote?: number | null;
  stickerId?: string | null;
  deletedForEveryone?: boolean;
  isForwarded?: boolean;
  viewOnce?: boolean;
  viewOnceConsumed?: boolean;
}

// Bir grupta sabitlenmis TEK bir mesaj - DMPinnedMessage ile AYNI desen,
// ayni grupta BIRDEN FAZLA olabilir.
export interface GroupPinnedMessage {
  message: GroupMessage;
  pinnedBy: string;
  pinnedAt: number;
}

export interface GroupMember {
  userId: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  isOnline: boolean;
  isAdmin: boolean;
}

export interface GroupDetail {
  id: string;
  name: string;
  avatarUrl: string | null;
  creatorId: string;
  members: GroupMember[];
}

// DMListScreen.tsx'teki DM konusma ozetiyle BIRLESTIRILMEK uzere.
export interface GroupConversationSummary {
  groupId: string;
  name: string;
  avatarUrl: string | null;
  lastMessage: GroupMessage | null;
  // Kisiye ozel liste durumu (bkz. migration 0073) - eski sunucuda gelmez.
  pinned?: boolean;
  muted?: boolean;
  unreadCount?: number;
}

import { customAlphabet } from "nanoid";

// Oda kodlari icin: karistirilmasi kolay 0/O, 1/I gibi karakterler cikarildi.
const generateRoomCode = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 6);

export interface Participant {
  socketId: string;
  name: string;
  isHost: boolean;
  // Host bu katilimciyi ZORLA susturdu mu (bkz. index.ts
  // "room:muteParticipant", setParticipantMuted) - oda "Ses" kilidi acik
  // olsa bile bu kisi mikrofonunu acamaz, SADECE host geri acabilir.
  muted: boolean;
  // Sadece gercek girisi yapmis (Supabase) kullanicilarda dolu - Discover
  // kartinda "bu arkadasin" rozetini gosterebilmek icin.
  userId?: string | null;
  // Katilim anindaki profil sorgusuyla DOLDURULUP burada ONBELLEKLENIR -
  // oda durumu (room:state) her degistiginde tekrar DB'ye gitmeden senkron
  // yayinlanabilsin diye (bkz. index.ts room:create / room:join).
  avatarUrl?: string | null;
  // Katilim anindaki profil sorgusuyla doldurulur (bkz. avatarUrl) -
  // Katilimcilar panelinde isim altinda @handle gosterebilmek icin.
  handle?: string | null;
  // Baglanirken IP'den tespit edilen ulke (bkz. index.ts ensureCountry) -
  // Katilimcilar panelinde (ParticipantsModal.tsx) CountryFlag icin. Daha
  // once bu alan hic doldurulmuyordu (sadece room:participants - oda
  // onizlemesi - ayri bir DB sorgusuyla kendi country'sini gonderiyordu).
  country?: string | null;
  // Katilim anindaki (Konumu Gizle kapaliysa IP'den tespit edilen) il -
  // "Yakindakiler" gizliligi artik SADECE host'un degil, odadaki HERHANGI
  // bir katilimcinin iline/komsu iline bakiyor (bkz. visibleToViewer).
  city?: string | null;
  // Oda haritasinda ("Haritayi Goster") gosterilecek GERCEK GPS konumu -
  // SADECE katilimci kendi Ayarlar'indaki "Konumu Gizle"yi KAPATIP
  // paylasmayi secerse dolar (bkz. index.ts "room:location"), hicbir yerde
  // kalici saklanmaz, oda hafizadan silinince bu da gider.
  location?: { lat: number; lng: number } | null;
  // Discover'daki "Açık" bolumunde siralama icin - bir arkadasimin bu odaya
  // EN SON NE ZAMAN GIRDIGINI bulabilmek icin (bkz. mostRecentFriendJoinMs).
  joinedAtMs: number;
  // Lider (host) bu katilimciya moderatorluk verdi mi (bkz. index.ts
  // "host:setModerator", rooms.ts setModerator) - moderatorler liderin
  // "Odadan at"/"Mikrofonu Devre Disi Birak"/"Chati Kapat" yetkilerini
  // kullanabilir, ama SADECE baska bir moderator veya liderin kendisi
  // OLMAYAN birine karsi (bkz. canModerate). Liderligi devretmek/baskasini
  // moderator yapmak ise moderatorlere HICBIR ZAMAN acik degil. En fazla
  // MAX_MODERATORS kisi ayni anda moderator olabilir.
  isModerator?: boolean;
  // Lider/moderator bu katilimcinin sohbete YAZMASINI kapatti mi (bkz.
  // index.ts "room:setChatBanned", rooms.ts setChatBanned, "chat:send").
  // Susturulan kisi sohbeti OKUYABILIR, sadece mesaj GONDEREMEZ.
  chatBanned?: boolean;
  // LUNA'da gercek bir kamera/video akisi YOK (sadece sesli sohbet) - bu
  // yuzden bu alan hicbir goruntuyu acip kapatmaz, SADECE Katilimcilar
  // panelindeki/oda onizlemesindeki kamera ikonunun kirmizi/beyaz
  // gorunmesini belirleyen GORSEL bir durum bayragidir (bkz. index.ts
  // "room:setCamMuted", rooms.ts setParticipantCamMuted). Kisinin KENDISI
  // HER ZAMAN serbestce degistirebilir (mikrofondaki gibi acmak icin
  // izin gerekmez, cunku acilacak gercek bir yayin yok); baskasininkini
  // ise lider/moderator setParticipantMuted ile AYNI yetki kuraliyla
  // (canModerate) degistirebilir.
  camMuted?: boolean;
}

// Ayarlar ekranindaki "GIZLILIK" secenekleri:
// - open: herkese acik, Discover'da herkese gorunur (mevcut varsayilan).
// - nearby: odadaki HERHANGI bir katilimciya telefon GPS'ine gore en fazla
//   NEARBY_RADIUS_KM (150 km) uzakliktaki kullanicilara gorunur/katilabilir
//   (dunyanin her yerinde calisir). Konumu (GPS) kapali olan bu odalari ne
//   gorebilir ne acabilir (bkz. isRoomNearby, index.ts "discover:location").
// - friends: sadece host'un GERCEK arkadaslarina (friendships tablosu)
//   gorunur/katilabilir.
// - invite: Discover'da HIC gorunmez, sadece oda kodu/davet linkiyle
//   katilinabilir (kod zaten dogal davet mekanizmasi).
export type PrivacyLevel = "open" | "nearby" | "friends" | "invite";

// Ayarlar ekranindaki "PLAYBACK" secenekleri:
// - leader: sadece host video secebilir VE oynat/duraklat/sarabilir (varsayilan).
// - playOnly: video secimi hala sadece host'ta, ama HERKES oynat/duraklat/
//   sarabilir (transport kontrolu serbest).
// - autoplay ("Akis Durmaz"): playOnly ile ayni transport serbestligi, AYRICA
//   herkes video onerebilir/oy verebilir (vote ile AYNI oneri/oy mekanizmasi,
//   bkz. index.ts "room:proposeSource") - TEK FARKI SURESIZ olmasi: video
//   oynarken toplanan oylar video DOGAL bitince hemen uygulanir, bir sayac/
//   bekleme ekrani YOK. Kimse oneri vermemisse (ne poll ne kuyruk varsa)
//   YouTube kaynaklarda otomatik "ilgili video" onerisine duser (bkz.
//   index.ts advancePastCurrentVideo) - akis boylece HICBIR ZAMAN durmaz.
// - vote: video secimi lider'e ozel degil - HERKES aday onerebilir, oda oy
//   verir, en cok oyu alan (esitlikte ilk onerilen) otomatik uygulanir.
export type PlaybackMode = "leader" | "playOnly" | "autoplay" | "vote";

export interface PollProposal {
  id: string;
  source: MediaSource;
  proposedByName: string;
}

export interface Poll {
  proposals: PollProposal[];
  votes: Map<string, string>; // voterSocketId -> proposalId
  // null = SURESIZ: video hala oynuyor, oneriler/oylar toplaniyor. Video
  // bitince ("Oda Oylasin"da) 10 sn'lik geri sayim baslar (bkz. startPollCountdown).
  deadlineMs: number | null;
}

/** Oynatilan medyanin turu:
 * - youtube: url alaninda YouTube video ID'si tutulur, senkron tam calisir.
 * - hls/mp4: url alaninda dogrudan stream linki tutulur, senkron tam calisir.
 * - external: Netflix/Prime/Disney+/HBO Max gibi DRM'li platformlar - bunlar
 *   sadece harici olarak acilir (link/uygulama), OTOMATIK PLAY/PAUSE/SEEK
 *   SENKRONU YAPILMAZ (bu platformlarin kullanim sartlarini ihlal eder).
 *   Sohbet/sesli sohbet odada acik kalmaya devam eder. */
export type SourceType = "youtube" | "hls" | "mp4" | "external";

export interface MediaSource {
  type: SourceType;
  url: string;
  label?: string; // orn. "Netflix" - harici platformlarda gosterim icin
  coverUrl?: string; // host'un yapistirdigi kapak gorseli linki - Kesif kartinda gosterilir
  channelName?: string; // YouTube oEmbed'den gelen kanal adi (bkz. mobile/src/utils/youtube.ts)
  durationSeconds?: number; // sadece gosterim icin (oylama kartindaki sure etiketi)
}

export interface PlaybackState {
  source: MediaSource | null;
  isPlaying: boolean;
  positionSeconds: number; // en son bilinen konum
  updatedAtMs: number; // positionSeconds'in okundugu an (Date.now())
  // Video oynaticidan (YouTube/HLS) ogrenilir - external (DRM'li) kaynaklarda
  // hep null kalir, cunku o platformlarin gercek suresi bizde bilinmez.
  durationSeconds?: number | null;
  // Oynatma hizi (0.5x/1x/2x vb.) - video kalitesi/altyazi/dublaj gibi
  // KISISEL degil, odanin TEK bir ortak hizi olmali (aksi halde katilimcilar
  // birbirinden zamanla kayar) - bu yuzden SADECE lider degistirebilir (bkz.
  // setPlaybackRate) ve HERKESE broadcast edilir. Varsayilan 1 (normal hiz).
  playbackRate: number;
}

export interface Room {
  code: string;
  title: string;
  isPublic: boolean;
  privacy: PrivacyLevel;
  playbackMode: PlaybackMode;
  // "nearby" gizliligini kontrol edebilmek icin host'un (giris yapiliminda
  // IP'den tespit edilen) ulkesinin bir kopyasi - profiles tablosuna her
  // kontrolde gitmemek icin.
  hostCountry: string | null;
  // "Yakindakiler" artik ulke degil il (+ komsu il) bazinda eslesiyor (bkz.
  // turkeyProvinces.ts) - host "Konumu Gizle"yi actiysa hep null kalir,
  // bu durumda oda Yakindakiler ile HICBIR ZAMAN bulunamaz.
  hostCity: string | null;
  autoTranslateChat: boolean;
  poll: Poll | null;
  hostSocketId: string;
  // Odanin ASIL kurucusu (hesap). Kurucu odadan cikinca/dusunce kuruculuk
  // gecici olarak baskasina gecer; kurucu geri donunce kendiliginden ona
  // doner (bkz. restoreFounder). Kurucu kuruculugu KENDI eliyle devrederse
  // asil kurucu artik devralan kisidir (bkz. transferHost).
  founderUserId: string | null;
  participants: Map<string, Participant>;
  playback: PlaybackState;
  createdAtMs: number;
  bufferingSocketIds: Set<string>;
  // Odadan ATILAN kullanicilar (userId). Atilan kisi oda kapanana kadar bu
  // odaya tekrar GIREMEZ ve odayi Kesif'te/onizlemede GOREMEZ (bkz.
  // kickParticipant, isBannedFromRoom). Lider/moderator onu tekrar davet
  // ederse yasak kalkar (bkz. index.ts "room:invite"). Oda hafizada
  // yasadigi icin oda kapaninca liste de kendiliginden silinir.
  bannedUserIds: Set<string>;
  // Lider/moderatorun verdigi cezalar HESABA baglidir: kisi odadan cikip
  // tekrar girince (yeni socket) "sohbete yazma" ve "mikrofon" cezasi
  // kendiliginden silinmesin diye userId ile de tutulur (bkz. joinRoom).
  chatBannedUserIds: Set<string>;
  mutedUserIds: Set<string>;
  // Oda sohbetinde bir mesaja eklenen tepkiler - mesajlar gibi kalici degil,
  // sadece oda hafizadayken yasiyor (messageId -> socketId -> o kisinin
  // FARKLI emojilerle verdigi tepkiler, en fazla MAX_REACTIONS_PER_USER tane -
  // bkz. index.ts message:react).
  messageReactions: Map<string, Map<string, { emoji: string; fromName: string; fromAvatarUrl?: string | null }[]>>;
  // Sohbetteki anket mesajlarina verilen oylar - messageReactions ile AYNI
  // desen (kalici degil, oda hafizadan silinince gider): messageId ->
  // socketId -> secilen secenek indeksi (bkz. index.ts chat:sendPoll/
  // chat:votePoll).
  messagePollVotes: Map<string, Map<string, number>>;
  // Host odayi "18+ icerik" olarak isaretleyebilir - Ayarlar ekranindaki
  // "Yetiskin Icerigini Gizle" acik olan kullanicilarin Discover listesinde
  // bu oda hic gorunmez (bkz. visibleToViewer).
  isAdult: boolean;
  // Bu odada su ana kadar oynatilmis onceki kaynaklarin yigini (mevcut
  // oynayan HARIC) - "onceki videoya don" ozelligi icin (bkz. goToPreviousVideo).
  // Geriye donulunce TEKRAR bu yigina eklenmez (applyPlayback'in recordHistory=false
  // cagrisi), yoksa ileri-geri yapildikca ayni video sonsuza kadar birikirdi.
  videoHistory: MediaSource[];
  // SADECE "Sadece Oynat" modunda kullanilir - bu modda video SECIMI artik
  // host'a ozel degil, HERKES video ekleyebiliyor; ama eklenen video mevcut
  // oynayani KESMIYOR, siraya giriyor (bkz. enqueueSource). Video dogal
  // olarak bitince sıradaki otomatik oynatiliyor (bkz. advanceQueue).
  videoQueue: MediaSource[];
  // Secme ekraninda uye onerilerinin yaninda gosterilen PLATFORM onerileri
  // (oynayan YouTube videosunun ilgili videolari - bkz. index.ts
  // refreshSuggestions). suggestionsFor: hangi video icin cekildigi.
  suggestions: MediaSource[];
  suggestionsFor: string | null;
  // Dogal olarak BITEN videonun adresi (video degisince/yeniden oynatilinca
  // silinir) - istemciler "video bitti" durumunda secme ekranini acar.
  endedUrl: string | null;
  // Ayri bir ayar DEGIL - host'un KENDI mikrofonunun su an acik olup
  // olmadigini yansitir (bkz. index.ts "voice:hostMicOpen"). Host mikrofonunu
  // actiginda (Ses: Acik) HERKES mikrofon acabilir, host kapattiginda/sesli
  // sohbetten ayrildiginda (Ses: Kapali) SADECE host acabilir - bu hem
  // sesli sohbete katilirken hem mikrofonu acarken sunucuda kontrol edilir
  // (bkz. index.ts "voice:join" / "voice:micState" / voiceForceMute).
  micOpenToAll: boolean;
  // "+18 icerik" isaretli bir odada, kendi tercihinde "Yetiskin Icerigini
  // Gizle" acik olan katilimcilarin "Atla" dedigi (socketId) kumesi -
  // SADECE su an oynayan videoya ozel, video degisince sifirlanir (bkz.
  // applyPlayback). "Liderin Secimi" modunda hic kullanilmaz.
  adultSkipVotes: Set<string>;
  // "Liderin Secimi" DISINDAKI modlarda "sıradakine geç"/"onceki video"
  // butonlarina verilen oylar (socketId kumesi) - bir kisi ayni anda sadece
  // BIR yone oy verebilir (zit yone basarsa oyu oraya tasinir, bkz.
  // voteSkipToNext/voteGoToPrevious). Video degisince ikisi de sifirlanir.
  nextVideoVotes: Set<string>;
  previousVideoVotes: Set<string>;
  // Su an oynayan videoyu kalbe basarak "begenen" katilimcilarin (socketId)
  // kumesi - paylasimli begeni SAYACI icin (bkz. likeVideo/unlikeVideo).
  // SADECE su anki videoya ozel, video degisince sifirlanir (bkz. applyPlayback).
  videoLikes: Set<string>;
}

const rooms = new Map<string, Room>();

export function createRoom(
  hostSocketId: string,
  hostName: string,
  options: { isPublic?: boolean; source: MediaSource },
  hostUserId?: string | null,
  hostCountry?: string | null,
  hostAvatarUrl?: string | null,
  // Host'un Ayarlar ekranindaki "Chat mesajlarini otomatik cevir" tercihi -
  // yeni actigi HER odanin baslangic degeri bu oluyor (host yine de
  // RoomSettingsSheet'ten oda bazinda degistirebilir).
  defaultAutoTranslate?: boolean,
  // Host odayi acarken "18+ icerik" olarak isaretlemis mi - RoomSettingsSheet'ten
  // sonradan da degistirilebilir (bkz. updateRoomSettings).
  isAdult?: boolean,
  // Host'un (Konumu Gizle kapaliysa IP'den tespit edilen) ili - "Yakindakiler"
  // icin (bkz. hostCity aciklamasi).
  hostCity?: string | null,
  hostHandle?: string | null,
  // Host'un Ayarlar > Oda Ayarlari'nda sectigi baslangic degerleri (bkz.
  // profiles.room_defaults) - verilmeyen alan eski varsayilanda kalir.
  defaults?: { privacy?: PrivacyLevel; playbackMode?: PlaybackMode; micOpenToAll?: boolean } | null
): Room {
  let code = generateRoomCode();
  while (rooms.has(code)) code = generateRoomCode(); // cakisma ihtimaline karsi

  // Oda ayri bir isme sahip degil - secilen icerigin ismi (source.label)
  // dogrudan odanin/kartin ismi oluyor (bkz. updatePlayback'teki ayni kural).
  const room: Room = {
    code,
    title: options.source.label || `${hostName}'in odasi`,
    isPublic: defaults?.privacy ? defaults.privacy === "open" : options.isPublic ?? true,
    privacy: defaults?.privacy ?? "open",
    playbackMode: defaults?.playbackMode ?? "leader",
    hostCountry: hostCountry ?? null,
    hostCity: hostCity ?? null,
    autoTranslateChat: defaultAutoTranslate ?? false,
    poll: null,
    hostSocketId,
    founderUserId: hostUserId ?? null,
    participants: new Map([
      [
        hostSocketId,
        {
          socketId: hostSocketId,
          name: hostName,
          isHost: true,
          muted: false,
          userId: hostUserId ?? null,
          avatarUrl: hostAvatarUrl ?? null,
          handle: hostHandle ?? null,
          country: hostCountry ?? null,
          city: hostCity ?? null,
          joinedAtMs: Date.now(),
        },
      ],
    ]),
    playback: {
      source: options.source,
      isPlaying: options.source.type !== "external",
      positionSeconds: 0,
      updatedAtMs: Date.now(),
      playbackRate: 1,
    },
    createdAtMs: Date.now(),
    bufferingSocketIds: new Set(),
    bannedUserIds: new Set(),
    chatBannedUserIds: new Set(),
    mutedUserIds: new Set(),
    messageReactions: new Map(),
    messagePollVotes: new Map(),
    isAdult: isAdult ?? false,
    videoHistory: [],
    videoQueue: [],
    suggestions: [],
    suggestionsFor: null,
    endedUrl: null,
    // Baslangicta ACIK (kullanicinin karari); yalnizca acikca kapatildiysa kapali.
    micOpenToAll: defaults?.micOpenToAll !== false,
    adultSkipVotes: new Set(),
    nextVideoVotes: new Set(),
    previousVideoVotes: new Set(),
    videoLikes: new Set(),
  };
  rooms.set(code, room);
  return room;
}

export function hostUserIdOf(room: Room): string | null {
  return room.participants.get(room.hostSocketId)?.userId ?? null;
}

export interface GpsPoint {
  lat: number;
  lng: number;
}

// "Yakindakiler" yaricapi (km).
export const NEARBY_RADIUS_KM = 150;

// Her baglantinin (socket) telefon GPS konumu - SADECE "Yakindakiler"
// mesafe hesabi icin. Participant'a KONMUYOR cunku katilimci listesi oldugu
// gibi odadaki herkese gonderiliyor (bkz. roomToPublicState) - boylece kimse
// baskasinin konumunu goremez. Hicbir yerde kalici saklanmaz; baglanti
// kopunca silinir.
const socketGps = new Map<string, GpsPoint>();

export function setSocketGps(socketId: string, gps: GpsPoint | null) {
  if (gps) socketGps.set(socketId, gps);
  else socketGps.delete(socketId);
}

export function getSocketGps(socketId: string): GpsPoint | null {
  return socketGps.get(socketId) ?? null;
}

// Iki nokta arasi kus ucusu mesafe (km) - haversine.
function distanceKm(a: GpsPoint, b: GpsPoint): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Odadaki HERHANGI bir katilimci verilen konuma en fazla NEARBY_RADIUS_KM
 * uzakta mi? Konumu olmayan (null) taraf hicbir zaman "yakin" sayilmaz. */
export function isRoomNearby(room: Room, gps: GpsPoint | null): boolean {
  if (!gps) return false;
  for (const p of room.participants.values()) {
    const pGps = socketGps.get(p.socketId);
    if (pGps && distanceKm(gps, pGps) <= NEARBY_RADIUS_KM) return true;
  }
  return false;
}

export interface DiscoverViewer {
  userId: string | null;
  country: string | null;
  city?: string | null;
  // "Yakindakiler" icin bakanin telefon GPS konumu (bkz. getSocketGps) -
  // yoksa (konum kapali/izin yok) "Yakindakiler" odalarini HIC GOREMEZ.
  gps?: GpsPoint | null;
  friendIds: Set<string>;
  // Ayarlar ekranindaki "Yetiskin Icerigini Gizle" tercihi - aciksa 18+
  // isaretli odalar bu bakan icin Discover'da (kendi odasi haric) hic gorunmez.
  hideAdultContent?: boolean;
  // Bana birinin ozel olarak davet ettigi odalar (kod -> davet zamani) -
  // gizlilik tipinden BAGIMSIZ olarak Discover'in en ustundeki "Davetliler"
  // bolumune dusuyor (bkz. index.ts "room:invite", pendingInvites).
  invitedCodes?: Map<string, number>;
}

function visibleToViewer(room: Room, viewer: DiscoverViewer): boolean {
  if (isBannedFromRoom(room, viewer.userId)) return false; // atilan kisi odayi goremez
  const hostId = hostUserIdOf(room);
  if (viewer.userId && hostId === viewer.userId) return true; // kendi odan hep gorunur
  if (room.isAdult && viewer.hideAdultContent) return false;
  switch (room.privacy) {
    case "open":
      return true;
    case "invite":
      return false;
    case "nearby":
      // Sadece host'un degil, odadaki HERHANGI bir katilimciya 150 km
      // icindeysen gorursun.
      return isRoomNearby(room, viewer.gps ?? null);
    case "friends":
      // Sadece host'un degil, odadaki HERHANGI bir katilimcinin arkadasiysan
      // gorebilirsin - "arkadas cemberi" odadaki herkesin cemberi demek.
      return Array.from(room.participants.values()).some((p) => p.userId && viewer.friendIds.has(p.userId));
    default:
      return false;
  }
}

/** Bu kullanici bu odadan atildi mi (bkz. Room.bannedUserIds). */
export function isBannedFromRoom(room: Room, userId: string | null | undefined): boolean {
  return Boolean(userId) && room.bannedUserIds.has(userId as string);
}

function mapRoomSummary(r: Room) {
  return {
    code: r.code,
    title: r.title,
    participantCount: r.participants.size,
    source: r.playback.source,
    isPublic: r.privacy === "open",
    privacy: r.privacy,
    isPlaying: r.playback.isPlaying,
    positionSeconds: currentPlaybackPosition(r.playback),
    durationSeconds: r.playback.durationSeconds ?? null,
    isAdult: r.isAdult,
    // Oda onizleme ekraninda "Açıldı: 14:32" gibi gosterilir (bkz.
    // RoomPreviewScreen.tsx).
    createdAtMs: r.createdAtMs,
    // Discover kartinda katilimci avatar siramasi kaydirilarak
    // gorulebiliyor - makul bir ust sinira kadar hepsini gonderiyoruz.
    participants: Array.from(r.participants.values())
      .slice(0, 20)
      .map((p) => ({ name: p.name, userId: p.userId ?? null })),
  };
}

export interface DiscoverSections {
  invited: ReturnType<typeof mapRoomSummary>[];
  friends: ReturnType<typeof mapRoomSummary>[];
  nearby: ReturnType<typeof mapRoomSummary>[];
  open: ReturnType<typeof mapRoomSummary>[];
}

/** Kesif/ana ekran artik TEK bir liste degil, 4 ayri bolum donduruyor:
 *
 * 1. "invited" - biri beni bu odaya OZEL OLARAK davet etmisse, odanin
 *    GERCEK gizlilik tipinden BAGIMSIZ olarak burada (en son davet en
 *    ustte). Kendi odan ya da zaten "friends"/"nearby" ile normalde
 *    gorebilecegin bir oda olsa bile davetliysen SADECE burada gorunur
 *    (tekrar asagida de listelenmez). "Yetiskin icerigi gizle" aciksa
 *    18+ odalara gelen davetler de gizlenir.
 * 2. "friends" - gizliligi "Arkadas Cemberi" olan ve icinde (sadece host
 *    degil, ODADAKI HERHANGI bir katilimci) gercek arkadasin olan odalar,
 *    en yeni acilan en ustte (oda acilma zamanina gore).
 * 3. "nearby" - gizliligi "Yakindakiler" ve odadaki HERHANGI bir
 *    katilimciya (GPS'e gore) en fazla 150 km uzaktaki odalar, yine en yeni
 *    acilan en ustte.
 * 4. "open" - gizliligi "Acik" olan odalar. Once icinde en az bir
 *    ARKADASIM olan odalar (aralarinda: bir arkadasimin EN SON o odaya
 *    GIRDIGI ana gore, en yeni en ustte), sonra arkadassiz odalar
 *    (katilimci sayisina gore, en kalabalik en ustte).
 */
/** Oda acildiktan sonraki "kurulum" suresi: bu surede oda Kesif'te KIMSEYE
 * gorunmez (kurucu gizliligi ve komutayi rahatca secsin diye); kurucunun
 * ekraninda ust cubukta geri sayim ve sohbette hizli ayar kartlari cikar.
 * Davet edilen kisi ve oda kodunu bilen yine girebilir. */
export const ROOM_SETUP_MS = 10_000;
export function inRoomSetup(room: Room): boolean {
  return Date.now() < room.createdAtMs + ROOM_SETUP_MS;
}

export function listPublicRooms(viewer: DiscoverViewer): DiscoverSections {
  const invited: Room[] = [];
  const friends: Room[] = [];
  const nearby: Room[] = [];
  const open: Room[] = [];

  for (const room of rooms.values()) {
    if (isBannedFromRoom(room, viewer.userId)) continue;
    if (viewer.invitedCodes?.has(room.code)) {
      // "Yetiskin icerigi gizle" acikken 18+ bir odaya davet de gorunmez.
      if (room.isAdult && viewer.hideAdultContent) continue;
      invited.push(room);
      continue;
    }
    if (inRoomSetup(room)) continue;
    if (!visibleToViewer(room, viewer)) continue;
    if (room.privacy === "friends") friends.push(room);
    else if (room.privacy === "nearby") nearby.push(room);
    else open.push(room); // "open" ya da (kendi "invite" odan gibi nadir bir kenar durum) varsayilan
  }

  invited.sort((a, b) => (viewer.invitedCodes!.get(b.code) ?? 0) - (viewer.invitedCodes!.get(a.code) ?? 0));
  friends.sort((a, b) => b.createdAtMs - a.createdAtMs);
  nearby.sort((a, b) => b.createdAtMs - a.createdAtMs);
  open.sort((a, b) => {
    const aFriendMs = mostRecentFriendJoinMs(a, viewer.friendIds);
    const bFriendMs = mostRecentFriendJoinMs(b, viewer.friendIds);
    if (Boolean(aFriendMs) !== Boolean(bFriendMs)) return aFriendMs ? -1 : 1; // arkadasli oda hep once
    if (aFriendMs && bFriendMs) return bFriendMs - aFriendMs; // ikisi de arkadasli: en son giren once
    return b.participants.size - a.participants.size; // ikisi de arkadassiz: en kalabalik once
  });

  return {
    invited: invited.map(mapRoomSummary),
    friends: friends.map(mapRoomSummary),
    nearby: nearby.map(mapRoomSummary),
    open: open.map(mapRoomSummary),
  };
}

export function getRoom(code: string): Room | undefined {
  return rooms.get(code.toUpperCase());
}

export function joinRoom(
  code: string,
  socketId: string,
  name: string,
  userId?: string | null,
  avatarUrl?: string | null,
  handle?: string | null,
  country?: string | null,
  city?: string | null
): Room | null {
  const room = getRoom(code);
  if (!room) return null;
  room.participants.set(socketId, {
    socketId,
    name,
    isHost: false,
    muted: Boolean(userId) && room.mutedUserIds.has(userId as string),
    chatBanned: Boolean(userId) && room.chatBannedUserIds.has(userId as string),
    userId: userId ?? null,
    avatarUrl: avatarUrl ?? null,
    handle: handle ?? null,
    country: country ?? null,
    city: city ?? null,
    joinedAtMs: Date.now(),
  });
  return room;
}

/** Discover'daki "Acik" bolumunde siralama icin - bu odaya bir arkadasimin
 * EN SON ne zaman girdigini bulur (yoksa 0 doner, yani "arkadasi yok"). */
function mostRecentFriendJoinMs(room: Room, friendIds: Set<string>): number {
  let latest = 0;
  for (const p of room.participants.values()) {
    if (p.userId && friendIds.has(p.userId) && p.joinedAtMs > latest) latest = p.joinedAtMs;
  }
  return latest;
}

/** Katilimci odadan ayrilir. Ayrilan host ise, odadaki EN ESKI (Map ekleme
 * sirasindaki ilk) katilimciya liderlik otomatik devredilir - kimse kalmazsa
 * oda tamamen silinir. */
export function leaveRoom(code: string, socketId: string): { room: Room | null; newHostId: string | null; roomDeleted: boolean } {
  const room = getRoom(code);
  if (!room) return { room: null, newHostId: null, roomDeleted: false };

  const wasHost = room.hostSocketId === socketId;
  room.participants.delete(socketId);
  forgetBuffering(room, socketId);
  forgetVoter(room, socketId);

  if (room.participants.size === 0) {
    rooms.delete(room.code);
    return { room: null, newHostId: null, roomDeleted: true };
  }

  let newHostId: string | null = null;
  if (wasHost) {
    // Liderlik once bir moderatore gecer (lider onlara zaten guvenmis);
    // moderator yoksa odadaki en eski kisiye.
    const all = Array.from(room.participants.values());
    const next = all.find((p) => p.isModerator) ?? all[0];
    next.isHost = true;
    room.hostSocketId = next.socketId;
    newHostId = next.socketId;
  }
  return { room, newHostId, roomDeleted: false };
}

/** Odadan ayrilan/atilan kisinin verdigi oylari siler - yoksa gitmis birinin
 * oyu sayilmaya devam eder ve "herkes oy verdi" / "cogunluk saglandi"
 * kontrolleri yanlis tetiklenirdi. */
export function forgetVoter(room: Room, socketId: string) {
  room.poll?.votes.delete(socketId);
  room.nextVideoVotes.delete(socketId);
  room.previousVideoVotes.delete(socketId);
  room.adultSkipVotes.delete(socketId);
}

export function isHost(room: Room, socketId: string): boolean {
  return room.hostSocketId === socketId;
}

export function isModerator(room: Room, socketId: string): boolean {
  return Boolean(room.participants.get(socketId)?.isModerator);
}

export const MAX_MODERATORS = 2;

// Lider HER ZAMAN herkese karsi yetki kullanabilir. Moderator ise SADECE
// baska bir moderator VEYA liderin kendisi OLMAYAN birine karsi - iki
// moderator birbirini "yonetemez", moderatorler lidere de dokunamaz. Bunu
// kullanan: kickParticipant, setParticipantMuted. Liderligi devretmek
// (transferHost) ve moderatorluk vermek (setModerator) ise BUNU
// KULLANMIYOR - ikisi de dogrudan isHost kontrolu yapar, yani SADECE
// lider yapabilir, moderatorler yapamaz.
export function canModerate(room: Room, requesterId: string, targetId: string): boolean {
  if (requesterId === targetId) return false;
  const requester = room.participants.get(requesterId);
  const target = room.participants.get(targetId);
  if (!requester || !target) return false;
  if (requester.isHost) return true;
  if (requester.isModerator) return !target.isModerator && !target.isHost;
  return false;
}

// Moderatorluk VERMEK de GERI ALMAK da SADECE liderin elinde - moderatorler
// baska birini moderator YAPAMAZ (bilerek canModerate KULLANILMIYOR, dogrudan
// isHost kontrolu yapiliyor). En fazla MAX_MODERATORS kisi ayni anda
// moderator olabilir.
export function setModerator(room: Room, requesterId: string, targetId: string, value: boolean): boolean {
  const target = room.participants.get(targetId);
  if (!target) return false;
  if (value) {
    if (target.isModerator || target.isHost) return false;
    if (!isHost(room, requesterId)) return false;
    const currentCount = Array.from(room.participants.values()).filter((p) => p.isModerator).length;
    if (currentCount >= MAX_MODERATORS) return false;
    target.isModerator = true;
    return true;
  }
  if (!isHost(room, requesterId)) return false;
  if (!target.isModerator) return false;
  target.isModerator = false;
  return true;
}

// Liderligi devretmek SADECE liderin elinde - moderatorler bunu YAPAMAZ
// (bkz. canModerate - bu fonksiyon bilerek onu KULLANMIYOR, dogrudan
// isHost kontrolu yapiyor).
export function transferHost(room: Room, requesterId: string, targetId: string): boolean {
  if (!isHost(room, requesterId) || requesterId === targetId) return false;
  const currentHostId = room.hostSocketId;
  const current = room.participants.get(currentHostId);
  const target = room.participants.get(targetId);
  if (!current || !target) return false;
  current.isHost = false;
  target.isHost = true;
  room.hostSocketId = targetId;
  room.founderUserId = target.userId ?? null;
  return true;
}

/** Asil kurucu odaya geri dondugunde kuruculugu ona geri verir. Kuruculuk
 * degistiyse true doner. */
export function restoreFounder(room: Room, socketId: string): boolean {
  const me = room.participants.get(socketId);
  if (!me || !me.userId || room.founderUserId !== me.userId) return false;
  if (room.hostSocketId === socketId) return false;
  const current = room.participants.get(room.hostSocketId);
  if (current) current.isHost = false;
  me.isHost = true;
  me.isModerator = false;
  room.hostSocketId = socketId;
  return true;
}

export function kickParticipant(room: Room, requesterId: string, targetId: string): boolean {
  if (!canModerate(room, requesterId, targetId)) return false;
  forgetBuffering(room, targetId);
  forgetVoter(room, targetId);
  const targetUserId = room.participants.get(targetId)?.userId;
  const removed = room.participants.delete(targetId);
  if (removed && targetUserId) room.bannedUserIds.add(targetUserId);
  return removed;
}

/** Bir katilimci "tamponlaniyor" (buffering) bildirimini acip kapatir.
 * Herhangi biri tamponlaniyorsa TUM odanin videosu, o kisi yetisene kadar
 * "beklemede" sayilir - boylece yavas internetli biri geride kalmaz. */
const bufferingSince = new Map<string, number>();

// Ayni kisi "yukleniyor"u kapatip hemen yeniden acarak 10 sn'lik siniri
// sifirlayip odayi surekli bekletemesin diye: kisa aralarla (15 sn icinde)
// tekrar acilan bekletme ESKI baslangictan saymaya devam eder; sinir dolunca
// o kisi 30 sn boyunca odayi bekletemez (kendisi yetisince dogru saniyeye atlar).
const BUFFER_RESUME_WINDOW_MS = 15_000;
const BUFFER_COOLDOWN_MS = 30_000;
const bufferingReleased = new Map<string, { since: number; releasedAt: number }>();
const bufferingCooldownUntil = new Map<string, number>();

export function setBuffering(room: Room, socketId: string, isBuffering: boolean) {
  const now = Date.now();
  if (isBuffering) {
    if ((bufferingCooldownUntil.get(socketId) ?? 0) > now) return;
    if (!room.bufferingSocketIds.has(socketId)) {
      const prev = bufferingReleased.get(socketId);
      bufferingSince.set(socketId, prev && now - prev.releasedAt < BUFFER_RESUME_WINDOW_MS ? prev.since : now);
      bufferingReleased.delete(socketId);
    }
    room.bufferingSocketIds.add(socketId);
  } else {
    const since = bufferingSince.get(socketId);
    if (room.bufferingSocketIds.delete(socketId) && since !== undefined) bufferingReleased.set(socketId, { since, releasedAt: now });
    bufferingSince.delete(socketId);
  }
}

/** Odadan ayrilan/atilan kisinin bekletme kayitlarini temizler. */
function forgetBuffering(room: Room, socketId: string) {
  room.bufferingSocketIds.delete(socketId);
  bufferingSince.delete(socketId);
  bufferingReleased.delete(socketId);
  bufferingCooldownUntil.delete(socketId);
}

/** Tek bir kisinin yavas interneti odayi SONSUZA KADAR dondurmasin: "maxMs"ten
 * uzun suredir yukleniyor gorunenleri bekleme listesinden cikarir (oda devam
 * eder, o kisi yetisince otomatik dogru saniyeye atlar). Degisiklik olduysa
 * true doner. */
export function expireStaleBuffering(room: Room, maxMs: number, now = Date.now()): boolean {
  let changed = false;
  for (const id of Array.from(room.bufferingSocketIds)) {
    const since = bufferingSince.get(id);
    if (since === undefined) {
      bufferingSince.set(id, now);
    } else if (now - since >= maxMs) {
      room.bufferingSocketIds.delete(id);
      bufferingSince.delete(id);
      bufferingReleased.delete(id);
      bufferingCooldownUntil.set(id, now + BUFFER_COOLDOWN_MS);
      changed = true;
    }
  }
  return changed;
}

/** Video (bilinen suresine gore) su an bitmis olmali mi? Sunucunun kendi
 * saatiyle hesaplanir - boylece bitis ani liderin telefonuna bagli kalmaz. */
export function playbackShouldHaveEnded(room: Room, graceSeconds: number, now = Date.now()): boolean {
  const p = room.playback;
  if (!p.source || !p.isPlaying) return false;
  if (!p.durationSeconds || p.durationSeconds <= 0) return false;
  if (room.bufferingSocketIds.size > 0) return false;
  const expected = p.positionSeconds + ((now - p.updatedAtMs) / 1000) * (p.playbackRate || 1);
  return expected >= p.durationSeconds + graceSeconds;
}

export function allRooms(): Room[] {
  return Array.from(rooms.values());
}

export function bufferingState(room: Room) {
  const names = Array.from(room.bufferingSocketIds)
    .map((id) => room.participants.get(id)?.name)
    .filter((n): n is string => Boolean(n));
  return { anyoneBuffering: room.bufferingSocketIds.size > 0, names };
}

/** Oda haritasi icin - katilimci KENDI tercihiyle (Konumu Gizle kapaliysa)
 * GPS konumunu gonderdiginde burada tutulur (bkz. index.ts "room:location").
 * null gonderilirse (orn. haritayi kapatirken) konum temizlenir. */
export function setParticipantLocation(room: Room, socketId: string, location: { lat: number; lng: number } | null) {
  const participant = room.participants.get(socketId);
  if (participant) participant.location = location;
}

/** PLAYBACK ayarina gore video secme yetkisi hep host'ta kalir (vote modu
 * haric - orada secim room:proposeSource/room:vote akisindan gecer).
 * Oynat/duraklat/sarma yetkisi ise playOnly/autoplay modlarinda HERKESE
 * aciliyor. */
export function canSelectSource(room: Room, socketId: string): boolean {
  // "vote" modunda dogrudan kaynak degisimi KAPALI - host dahil herkes
  // room:proposeSource/room:vote akisindan gecmek zorunda.
  if (room.playbackMode === "vote") return false;
  // "Kurucu" (leader) modunda liderler (moderator) de video secer/yonetir.
  if (room.playbackMode === "leader" && isModerator(room, socketId)) return true;
  return isHost(room, socketId);
}

// Oynat/duraklat/sarma/ilerletme cubugu normalde sadece lidere ozel - "Sadece
// Oynat" ("playOnly") modunda ISTISNA: HERKES kullanabilir (bkz. mobile/src/
// screens/RoomScreen.tsx canControlTransport - istemci AYNI kurali
// uyguluyor, burasi onu sunucu tarafinda da zorunlu kiliyor).
// Moderatorler de her modda oynat/duraklat/sarma yapabilir (video SECEMEZ,
// hiz ve oda ayarlarini degistiremez - onlar liderde kalir).
export function canControlTransport(room: Room, socketId: string): boolean {
  return isHost(room, socketId) || room.playbackMode === "playOnly" || Boolean(room.participants.get(socketId)?.isModerator);
}

// Host kontrolu YAPMADAN dogrudan uygular - sadece bu dosya icindeki, zaten
// yetkiyi kendisi kontrol eden cagiranlar (oy sonucu uygulama gibi) icin.
// recordHistory=false SADECE goToPreviousVideo'nun kendisinden gelir - geriye
// donus videoHistory yigininin KENDISINI tuketiyor, tekrar oraya eklenmez.
function applyPlayback(room: Room, update: Partial<PlaybackState>, recordHistory = true) {
  // DIKKAT: "update.source" burada "!== undefined" ile kontrol ediliyor,
  // dogrudan truthy DEGIL - "Lider" modunda video dogrudan BITIRILINCE
  // (source: null, bkz. index.ts "playback:update") de eski video
  // gecmise (videoHistory) eklensin ve oylar/begeniler sifirlansin diye.
  if (
    recordHistory &&
    update.source !== undefined &&
    room.playback.source &&
    (!update.source || !sourcesMatch(room.playback.source, update.source))
  ) {
    room.videoHistory.push(room.playback.source);
  }
  // Yeni bir kaynak uygulanirken (video degisirken/bitirilirken) "Atla"
  // oylarini sifirliyoruz - bu oylar SADECE o an oynayan videoya ozel (bkz.
  // voteSkipAdultContent).
  if (update.source !== undefined) {
    room.adultSkipVotes.clear();
    room.nextVideoVotes.clear();
    room.previousVideoVotes.clear();
    room.videoLikes.clear();
    // Yeni video "normal" hizda baslasin - bir onceki videoda 2x izleniyor
    // olmasi yeni secilen videoyu da sessizce 2x baslatmasin diye.
    room.playback.playbackRate = 1;
    room.endedUrl = null;
    // Oynamaya baslayan video oneriler arasindaysa oradan duser (or. lider
    // secme ekranindan bir oneriyi oynatti) - digerleri kalir.
    if (update.source && room.poll) {
      const src = update.source;
      const gone = new Set(room.poll.proposals.filter((p) => sourcesMatch(p.source, src)).map((p) => p.id));
      if (gone.size > 0) {
        room.poll.proposals = room.poll.proposals.filter((p) => !gone.has(p.id));
        for (const [voter, id] of room.poll.votes) if (gone.has(id)) room.poll.votes.delete(voter);
      }
      if (room.poll.proposals.length === 0 && room.poll.deadlineMs == null) room.poll = null;
    }
  }
  // Sadece "sure" bilgisi geldiyse (konum/oynat durumu yok) zaman damgasini
  // YENILEMIYORUZ - yoksa beklenen konum birkac saniye GERIYE kayardi.
  const onlyDuration =
    update.durationSeconds !== undefined &&
    update.source === undefined &&
    update.isPlaying === undefined &&
    update.positionSeconds === undefined;
  room.playback = { ...room.playback, ...update, updatedAtMs: onlyDuration ? room.playback.updatedAtMs : Date.now() };
  if (update.source?.label) room.title = update.source.label;
  // Biten video yeniden oynatildiysa/geri sarildiysa artik "bitti" degil.
  if (room.endedUrl && update.source === undefined && (update.isPlaying === true || update.positionSeconds !== undefined)) {
    const d = room.playback.durationSeconds;
    if (!d || room.playback.positionSeconds < d - 3) room.endedUrl = null;
  }
}

export function updatePlayback(
  room: Room,
  requesterId: string,
  update: Partial<Pick<PlaybackState, "source" | "isPlaying" | "positionSeconds" | "durationSeconds">>
): boolean {
  // SADECE bu dort alan uygulanir - istemciden gelen nesnede baska bir alan
  // (orn. playbackRate) olsa bile oda durumuna SIZMAZ.
  const clean: Partial<Pick<PlaybackState, "source" | "isPlaying" | "positionSeconds" | "durationSeconds">> = {};
  if (update.source !== undefined) clean.source = update.source;
  if (update.isPlaying !== undefined) clean.isPlaying = update.isPlaying;
  if (update.positionSeconds !== undefined) clean.positionSeconds = update.positionSeconds;
  // Video suresini sadece lider bildirebilir: sunucu videoyu bu sureye gore
  // kendi bitiriyor, baskasi kisa bir sure yollayip videoyu bitiremesin.
  if (update.durationSeconds !== undefined && isHost(room, requesterId)) clean.durationSeconds = update.durationSeconds;
  if (Object.keys(clean).length === 0) return false;
  if (clean.source !== undefined) {
    if (!canSelectSource(room, requesterId)) return false;
  } else if (!canControlTransport(room, requesterId)) {
    return false;
  }
  applyPlayback(room, clean);
  return true;
}

// "Onceki video" - "Liderin Secimi" modunda sadece lidere ozel, DOGRUDAN
// (oylamasiz) bir eylem. Diger modlarda artik COGUNLUK oyuyla tetiklenir
// (bkz. voteGoToPrevious) - bu yuzden bu fonksiyon SADECE "leader" modunda
// bir sey yapar, digerlerinde (host olsa bile) null doner.
export function canGoToPreviousVideo(room: Room, requesterId: string): boolean {
  return room.videoHistory.length > 0 && room.playbackMode === "leader" && (isHost(room, requesterId) || isModerator(room, requesterId));
}

export function goToPreviousVideo(room: Room, requesterId: string): MediaSource | null {
  if (!canGoToPreviousVideo(room, requesterId)) return null;
  return applyGoToPreviousVideo(room);
}

// Yetki kontrolu YAPMADAN dogrudan uygular - goToPreviousVideo'nun kendisi
// (yetkiyi az once dogruladi) YA DA cogunluk oyu gecince voteGoToPrevious
// (index.ts "room:voteGoToPrevious") tarafindan cagrilir.
function applyGoToPreviousVideo(room: Room): MediaSource | null {
  if (room.videoHistory.length === 0) return null;
  const previous = room.videoHistory.pop()!;
  applyPlayback(
    room,
    { source: previous, isPlaying: previous.type !== "external", positionSeconds: 0, durationSeconds: null },
    false
  );
  return previous;
}

export interface SkipVoteResult {
  count: number;
  total: number;
  passed: boolean;
}

/** Su an oynayan videoyu "begen" - cogunluk oyu DEGIL, herkesin ayni anda
 * birikebilecegi basit bir sayac (bkz. roomToPublicState likeCount). Ayni
 * kisi tekrar basarsa (Set oldugu icin) sayi degismez - "unlikeVideo" ile
 * geri alinmasi gerekir (bkz. RoomScreen.tsx toggleLike). */
export function likeVideo(room: Room, likerSocketId: string): number {
  room.videoLikes.add(likerSocketId);
  return room.videoLikes.size;
}

export function unlikeVideo(room: Room, likerSocketId: string): number {
  room.videoLikes.delete(likerSocketId);
  return room.videoLikes.size;
}

/** "Sıradakine geç" - "Liderin Secimi" DISINDAKI modlarda bu artik bir OY:
 * odadaki katilimcilarin yarisindan FAZLASI ayni anda bu yonde birikince
 * "passed: true" doner - cagiran taraf (index.ts "room:voteSkipNext")
 * bunu dogal bitis ile AYNI sekilde isler (bkz. advancePastCurrentVideo).
 * Zit yone ("onceki video") daha once oy verilmisse o oy burada IPTAL olur
 * - ayni kisi ayni anda iki zit yone oy veremez. "Liderin Secimi" modunda
 * hic calismaz (null doner) - orada sadece lider dogrudan karar verir. */
export function voteSkipToNext(room: Room, voterSocketId: string): SkipVoteResult | null {
  if (room.playbackMode === "leader") return null;
  room.previousVideoVotes.delete(voterSocketId);
  room.nextVideoVotes.add(voterSocketId);
  const count = room.nextVideoVotes.size;
  const total = room.participants.size;
  // "Herkes" modunda tek kisinin istegi yeter (kullanici) - cogunluk beklenmez.
  return { count, total, passed: room.playbackMode === "playOnly" || count > total / 2 };
}

/** "Onceki video" - AYNI cogunluk oyu mantigi, ters yonde. Donulecek bir
 * video yoksa (videoHistory bos) ya da "Liderin Secimi" modundaysa hic oy
 * kabul etmez (null doner). */
export function voteGoToPrevious(room: Room, voterSocketId: string): SkipVoteResult | null {
  if (room.playbackMode === "leader" || room.videoHistory.length === 0) return null;
  room.nextVideoVotes.delete(voterSocketId);
  room.previousVideoVotes.add(voterSocketId);
  const count = room.previousVideoVotes.size;
  const total = room.participants.size;
  // "Herkes" modunda tek kisinin istegi yeter (kullanici) - cogunluk beklenmez.
  return { count, total, passed: room.playbackMode === "playOnly" || count > total / 2 };
}

/** Cogunluk oyu gecince (bkz. voteGoToPrevious) yetki kontrolu OLMADAN
 * dogrudan uygular - index.ts "room:voteGoToPrevious" tarafindan cagrilir. */
export function applyVotedGoToPrevious(room: Room): MediaSource | null {
  return applyGoToPreviousVideo(room);
}

/** "Sadece Oynat" modunda video SECIMI artik host'a ozel degil - HERKES
 * ekleyebilir, ama eklenen video mevcut oynayani KESMIYOR, siraya giriyor
 * (bkz. advanceQueue - video dogal olarak bitince sıradaki otomatik
 * oynatilir). Ayni video (zaten oynayan YA DA zaten sirada olan) tekrar
 * eklenirse yeni bir kayit OLUSMAZ - "duplicate" donup sessizce yoksayilir,
 * boylece birden fazla kisi ayni videoyu secerse kuyrukta TEK SEFER yer alir. */
export function canEnqueueSource(room: Room): boolean {
  return room.playbackMode === "playOnly";
}

export type EnqueueResult = "now" | "queued" | "duplicate" | "full";

/** Siradaki video listesi ve oylamadaki aday sayisi icin ust sinirlar - tek
 * bir kisi listeyi sisirip odadaki herkese giden veriyi buyutemesin. */
export const MAX_QUEUE_LENGTH = 100;
export const MAX_POLL_PROPOSALS = 14;

export function enqueueSource(room: Room, source: MediaSource): EnqueueResult {
  if (room.playback.source && sourcesMatch(room.playback.source, source)) return "duplicate";
  if (room.videoQueue.some((q) => sourcesMatch(q, source))) return "duplicate";
  if (!room.playback.source) {
    applyPlayback(room, { source, isPlaying: source.type !== "external", positionSeconds: 0, durationSeconds: null });
    return "now";
  }
  if (room.videoQueue.length >= MAX_QUEUE_LENGTH) return "full";
  room.videoQueue.push(source);
  return "queued";
}

/** Video dogal olarak bitince (bkz. index.ts "playback:ended") "Sadece
 * Oynat" modunda kuyruktaki bir sonraki video otomatik uygulanir - kuyruk
 * bossa hicbir sey yapmaz (video eskisi gibi oldugu yerde durur). */
export function advanceQueue(room: Room): MediaSource | null {
  const next = room.videoQueue.shift();
  if (!next) return null;
  applyPlayback(room, { source: next, isPlaying: next.type !== "external", positionSeconds: 0, durationSeconds: null });
  return next;
}

/** "Otomatik Oynat" modunda su ana kadar bu ODADA oynatilmis TUM YouTube
 * video id'lerini (su anki + gecmis) dondurur - YouTube'un ilgili video
 * onerilerinden ayni videoyu TEKRAR secmemek icin (bkz. index.ts
 * pickNextAutoplayVideo). */
export function playedYoutubeIdsInRoom(room: Room): Set<string> {
  const ids = new Set<string>();
  if (room.playback.source?.type === "youtube") ids.add(room.playback.source.url);
  for (const s of room.videoHistory) if (s.type === "youtube") ids.add(s.url);
  return ids;
}

/** "Otomatik Oynat" modunda video dogal olarak bitince YouTube'un GERCEK
 * ilgili video onerisine otomatik gecer (bkz. index.ts "playback:ended",
 * youtubeRelated.ts pickNextAutoplayVideo) - sadece YouTube kaynaklari icin
 * calisir, baska hicbir platformun "ilgili" verisine erisimimiz yok. */
export function applyAutoplayNext(room: Room, source: MediaSource): void {
  applyPlayback(room, { source, isPlaying: true, positionSeconds: 0, durationSeconds: null });
}

/** Oynayan videoyu DOGRUDAN bitirir ("Henuz bir medya secilmedi" durumuna
 * duser, bkz. MediaPlayer.tsx) - "Liderin Secimi" modunda index.ts
 * "playback:update" uzerinden dogrudan (lider basinca), diger modlarda ise
 * advancePastCurrentVideo tarafindan sirada/onerilecek video KALMADIGINDA
 * cagirilir - cogunluk oyu (ya da dogal bitis) boylece asla "bosa gitmez". */
// Kullanici: video kutusu HICBIR ZAMAN bos kalmaz ("Henuz bir medya
// secilmedi" diye bir durum yok). Video "bitirilince" kaynak silinmez:
// video durur ve "bitti" olarak isaretlenir - herkeste secme ekrani
// (oneriler) acilir, yeni video secilene kadar son video kutuda kalir.
export function endCurrentVideo(room: Room): void {
  const src = room.playback.source;
  if (!src) return;
  applyPlayback(room, { isPlaying: false, positionSeconds: currentPlaybackPosition(room.playback) });
  room.endedUrl = src.url;
  room.adultSkipVotes.clear();
  room.nextVideoVotes.clear();
  room.previousVideoVotes.clear();
}

export function updateRoomSettings(
  room: Room,
  requesterId: string,
  updates: { privacy?: PrivacyLevel; playbackMode?: PlaybackMode; autoTranslateChat?: boolean; isAdult?: boolean },
  hostCountry?: string | null,
  hostCity?: string | null
): boolean {
  if (!isHost(room, requesterId)) return false;
  if (updates.privacy) {
    room.privacy = updates.privacy;
    room.isPublic = updates.privacy === "open";
    if (updates.privacy === "nearby" && hostCountry !== undefined) room.hostCountry = hostCountry;
    if (updates.privacy === "nearby" && hostCity !== undefined) {
      room.hostCity = hostCity;
      // Host'un kendi katilimci kaydindaki il de TAZELENSIN - artik
      // visibleToViewer SADECE bu Map'teki city alanlarina bakiyor, ayri
      // room.hostCity alanina degil (bkz. yukarisi).
      const hostParticipant = room.participants.get(requesterId);
      if (hostParticipant) hostParticipant.city = hostCity;
    }
  }
  if (updates.playbackMode) {
    // Playback modu GERCEKTEN degisince yarim kalmis bir oylama anlamsizlasir.
    // (Eskiden "vote"a gecerken silinmiyordu: "Akis Durmaz"dan kalan suresiz
    // oylama, sayaci olmadan "Oda Oylasin"da sonsuza kadar asili kaliyordu.)
    if (updates.playbackMode !== room.playbackMode) room.poll = null;
    room.playbackMode = updates.playbackMode;
  }
  if (updates.autoTranslateChat !== undefined) room.autoTranslateChat = updates.autoTranslateChat;
  if (updates.isAdult !== undefined) room.isAdult = updates.isAdult;
  return true;
}

/** Host kendi mikrofonunu actiginda/kapattiginda (bkz. index.ts
 * "voice:hostMicOpen") odanin mikrofon politikasini gunceller - host
 * disinda kimse bunu degistiremez. Deger zaten ayniysa false doner (gereksiz
 * broadcast/LiveKit senkronu onlenir, bkz. index.ts cagiran taraf). */
export function setHostMicOpen(room: Room, requesterId: string, open: boolean): boolean {
  // Mikrofon iznini kurucu VE liderler (moderator) degistirebilir.
  if (!isHost(room, requesterId) && !isModerator(room, requesterId)) return false;
  if (room.micOpenToAll === open) return false;
  room.micOpenToAll = open;
  return true;
}

/** Host, Katilimcilar panelindeki mikrofon ikonuyla BELIRLI bir katilimciyi
 * zorla susturur/geri acar - oda "Ses" kilidinden (micOpenToAll) BAGIMSIZ,
 * ona OZEL bir kisitlama (bkz. index.ts "room:muteParticipant"). Host
 * kendini bu yoldan susturamaz. */
export function setParticipantMuted(room: Room, requesterId: string, targetSocketId: string, muted: boolean): boolean {
  if (targetSocketId === room.hostSocketId) return false;
  // Mikrofon izni: kurucu VE liderler, kurucu disindaki herkesin (diger
  // liderler dahil) iznini yonetir. Kimse kendi iznini buradan degistiremez.
  if (requesterId === targetSocketId) return false;
  if (!isHost(room, requesterId) && !isModerator(room, requesterId)) return false;
  const participant = room.participants.get(targetSocketId);
  if (!participant || participant.muted === muted) return false;
  participant.muted = muted;
  if (participant.userId) {
    if (muted) room.mutedUserIds.add(participant.userId);
    else room.mutedUserIds.delete(participant.userId);
  }
  return true;
}

// "Chati Kapat/Ac" - lider/moderator bu katilimcinin sohbete YAZMASINI
// kapatir (bkz. index.ts "chat:send" - chatBanned olan bir mesaj hic
// yayinlanmaz). Kick/mute ile AYNI yetki kurali (bkz. canModerate): lider
// herkese, moderator SADECE baska bir moderator/lider OLMAYAN birine karsi.
export function setChatBanned(room: Room, requesterId: string, targetSocketId: string, banned: boolean): boolean {
  if (targetSocketId === room.hostSocketId) return false;
  if (!canModerate(room, requesterId, targetSocketId)) return false;
  const participant = room.participants.get(targetSocketId);
  if (!participant || participant.chatBanned === banned) return false;
  participant.chatBanned = banned;
  if (participant.userId) {
    if (banned) room.chatBannedUserIds.add(participant.userId);
    else room.chatBannedUserIds.delete(participant.userId);
  }
  return true;
}

// Kamera ikonunu (sadece GORSEL - bkz. Participant.camMuted) kirmizi/beyaz
// yapar. Mikrofondan farkli olarak KENDI satirini kapatmak/acmak icin
// kisinin IZNE ihtiyaci yoktur (acilacak gercek bir goruntu akisi yok, bu
// yuzden mute ile AYNI "host acsin" kisitlamasi burada anlamsiz) - sadece
// BASKASINI degistirmek icin setParticipantMuted ile AYNI yetki kurali
// (canModerate) gecerlidir.
export function setParticipantCamMuted(room: Room, requesterId: string, targetSocketId: string, camMuted: boolean): boolean {
  const isSelf = requesterId === targetSocketId;
  if (!isSelf) {
    if (targetSocketId === room.hostSocketId) return false;
    if (!canModerate(room, requesterId, targetSocketId)) return false;
  }
  const participant = room.participants.get(targetSocketId);
  if (!participant || participant.camMuted === camMuted) return false;
  participant.camMuted = camMuted;
  return true;
}

export interface AdultSkipVoteResult {
  count: number;
  total: number;
  skipped: boolean;
}

/** "+18 icerik" isaretli bir odada, kendi tercihinde "Yetiskin Icerigini
 * Gizle" acik olan bir katilimci videoyu KENDI ekraninda bulanik gorur ve
 * "Atla" diyebilir - bu bir OY'dur (bkz. index.ts "room:voteSkipAdult",
 * caller zaten oy verenin GERCEKTEN bu tercihi actigini kontrol etmis
 * olmali). Odadaki TUM katilimcilarin (sadece gizleyenler degil) yarisindan
 * FAZLASI oy verince "skipped: true" doner - cagiran taraf bunu dogal bitis
 * ile AYNI sekilde isler (bkz. advancePastCurrentVideo). "Liderin Secimi"
 * modunda hic calismaz (null doner) - sadece lider karar verebilir. */
export function voteSkipAdultContent(room: Room, voterSocketId: string): AdultSkipVoteResult | null {
  if (!room.isAdult || room.playbackMode === "leader") return null;
  room.adultSkipVotes.add(voterSocketId);
  const count = room.adultSkipVotes.size;
  const total = room.participants.size;
  return { count, total, skipped: count > total / 2 };
}

// Rave'deki gibi: video dogal olarak bitince herkese 10 saniyelik bir
// "sirada ne olsun" penceresi aciliyor.
export const POLL_DURATION_MS = 10_000;

function sourcesMatch(a: MediaSource, b: MediaSource): boolean {
  return a.type === b.type && a.url === b.url;
}

/** "Haydi Oylayalım" modunda normal medya secme ekranindan (YouTube'da
 * alakali/onerilen videolar dahil, ya da herhangi bir platform) birisi bir
 * kaynak SECTIGINDE cagrilir - bu secimin KENDISI o kisinin OYUDUR. Ayni
 * kaynagi (ayni url) baskasi da secmisse yeni bir aday ACILMAZ, mevcut
 * adaya oy eklenir - "ayni videoya kim daha cok oy verirse o kazanir"
 * mantigi boyle calisiyor. Aktif oylama yoksa yenisini baslatir (elle
 * "+ oner" ile, video sonu disinda da baslatilabilir). */
export function proposeSource(
  room: Room,
  source: MediaSource,
  proposedByName: string,
  voterSocketId: string,
  // true: yeni acilan oylama 10 sn'lik geri sayimla baslar (video bitmis).
  // false: suresiz acilir (video oynarken toplanan oneriler).
  timed = true,
  // false: oneri eklenir ama oy SAYILMAZ ("Kurucu" modunda uyelerin onerisi).
  countVote = true
): Poll | null {
  if (!room.poll) {
    room.poll = { proposals: [], votes: new Map(), deadlineMs: timed ? Date.now() + POLL_DURATION_MS : null };
  }
  let proposal = room.poll.proposals.find((p) => sourcesMatch(p.source, source));
  if (!proposal) {
    // Aday listesi doluysa yeni aday eklenmez (mevcut adaylara oy verilebilir).
    // Video oynarken (suresiz oylama) bir kutu oynayan videoya ayrilir - 13 oneri.
    const cap = room.poll.deadlineMs == null ? MAX_POLL_PROPOSALS - 1 : MAX_POLL_PROPOSALS;
    if (room.poll.proposals.length >= cap) return null;
    proposal = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, source, proposedByName };
    room.poll.proposals.push(proposal);
  }
  if (countVote) room.poll.votes.set(voterSocketId, proposal.id);
  return room.poll;
}

/** Video dogal olarak bitince (bkz. index.ts "playback:ended") "Haydi
 * Oylayalim" modunda otomatik olarak yeni (bos) bir oylama penceresi acar -
 * herkesin ekraninda medya secme ekrani otomatik acilir, secilen ilk video
 * aday olur, ayni videoyu secenler ona oy vermis sayilir. */
export function startVideoEndedPoll(room: Room): Poll {
  room.poll = { proposals: [], votes: new Map(), deadlineMs: Date.now() + POLL_DURATION_MS };
  return room.poll;
}

/** Video oynarken toplanan SURESIZ oylamanin geri sayimini baslatir (video bitti). */
export function startPollCountdown(room: Room): Poll | null {
  if (!room.poll) return null;
  room.poll.deadlineMs = Date.now() + POLL_DURATION_MS;
  return room.poll;
}

export function castVote(room: Room, voterSocketId: string, proposalId: string): boolean {
  if (!room.poll) return false;
  if (!room.poll.proposals.some((p) => p.id === proposalId)) return false;
  room.poll.votes.set(voterSocketId, proposalId);
  return true;
}

/** Suresi dolan ya da herkesin oy kullandigi bir oylamayi sonuclandirir - TUM
 * adaylar oy sayisina gore (azalan) siralanir, esitlikte ONCE ONERILEN
 * one gecer. En onde olan HEMEN oynar, digerleri AYNI sirayla kuyruga
 * girer (bkz. advanceQueue) - ornegin 5/3/1/1 oy dagiliminda once 5 oylu
 * oynar, o bitince 3 oylu, sonra (esit 1'er oyda) erken onerilen otomatik
 * siraya girer. Kuyruk, bu oylamanin SONUCUYLA degistirilir (onceki bir
 * oylamadan kalan bekleyen videolar varsa onlarin yerini alir). Hic oneri
 * yoksa null doner, oy hic kullanilmadiysa ilk oneri "kazanir". */
export function resolvePoll(room: Room): MediaSource | null {
  const poll = room.poll;
  if (!poll || poll.proposals.length === 0) {
    room.poll = null;
    return null;
  }
  const counts = new Map<string, number>();
  for (const proposalId of poll.votes.values()) counts.set(proposalId, (counts.get(proposalId) ?? 0) + 1);
  const order = new Map(poll.proposals.map((p, i) => [p.id, i]));
  const ranked = [...poll.proposals].sort((a, b) => {
    const diff = (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0);
    if (diff !== 0) return diff;
    return order.get(a.id)! - order.get(b.id)!;
  });
  const [winner, ...rest] = ranked;
  room.poll = null;
  room.videoQueue = rest.map((p) => p.source);
  applyPlayback(room, { source: winner.source, isPlaying: winner.source.type !== "external", positionSeconds: 0, durationSeconds: null });
  return winner.source;
}

function serializePoll(room: Room) {
  if (!room.poll) return null;
  return {
    proposals: room.poll.proposals,
    // voterSocketId -> proposalId - istemci kendi socket id'siyle karsilastirip
    // "benim oyum" ve toplam sayaclari kendisi hesaplar.
    votes: Object.fromEntries(room.poll.votes),
    deadlineMs: room.poll.deadlineMs,
  };
}

/** isPlaying ise, updatedAtMs'ten beri gecen sureyi ekleyerek "su an" olmasi
 * gereken gercek konumu hesaplar - oynatma sirasinda her hareket icin ayri
 * bir sync event'i beklemeden yeni katilanlarin dogru yerden baslamasi icin. */
export function currentPlaybackPosition(playback: PlaybackState): number {
  if (!playback.isPlaying) return playback.positionSeconds;
  const elapsed = ((Date.now() - playback.updatedAtMs) / 1000) * playback.playbackRate;
  return playback.positionSeconds + elapsed;
}

/** Oynatma hizini degistirir - SADECE lider. Once mevcut pozisyonu ESKI
 * hizla "dondurup" (positionSeconds/updatedAtMs'i simdiki ana sabitleyip)
 * sonra yeni hizi uyguluyoruz - aksi halde currentPlaybackPosition bir
 * sonraki hesaplamada son guncellemeden beri gecen TUM sureyi yanlislikla
 * YENI hizla yeniden yorumlar, video konumunda ani bir sicramaya yol acardi. */
export function setPlaybackRate(room: Room, requesterId: string, rate: number): boolean {
  if (!isHost(room, requesterId)) return false;
  room.playback.positionSeconds = currentPlaybackPosition(room.playback);
  room.playback.updatedAtMs = Date.now();
  room.playback.playbackRate = rate;
  return true;
}

export function roomToPublicState(room: Room) {
  const now = Date.now();
  return {
    code: room.code,
    title: room.title,
    isPublic: room.isPublic,
    privacy: room.privacy,
    playbackMode: room.playbackMode,
    autoTranslateChat: room.autoTranslateChat,
    isAdult: room.isAdult,
    poll: serializePoll(room),
    hostSocketId: room.hostSocketId,
    participants: Array.from(room.participants.values()),
    // Konum "su an"a tasinarak gonderilir - bu yuzden zaman damgasi da "su an"
    // olmali; eski damga kalirsa istemci gecen sureyi IKINCI kez ekleyip
    // videoyu ileri sardirirdi.
    playback: { ...room.playback, positionSeconds: currentPlaybackPosition(room.playback), updatedAtMs: now },
    // Istemci kendi saatiyle sunucu saati arasindaki farki bundan hesaplar
    // (telefon saatleri birbirinden saniyelerce farkli olabilir).
    serverNowMs: now,
    buffering: bufferingState(room),
    hasPreviousVideo: room.videoHistory.length > 0,
    // "Sadece Oynat" modunda sıradaki videolar - kullanicinin kendi eklediginin
    // sıraya girdigini gorebilmesi icin (bkz. MediaPickerSheet/RoomScreen).
    videoQueue: room.videoQueue,
    suggestions: room.suggestions,
    videoEnded: Boolean(room.playback.source && room.endedUrl === room.playback.source.url),
    micOpenToAll: room.micOpenToAll,
    // Kurulum suresinin bitecegi an (sunucu saati) - bkz. ROOM_SETUP_MS.
    setupEndsAtMs: room.createdAtMs + ROOM_SETUP_MS,
    // "+18 icerik" icin "Atla" oy sayisi - kimlerin oy verdigini DEGIL,
    // sadece sayiyi paylasiyoruz (bkz. RoomScreen.tsx, voteSkipAdultContent).
    adultSkipVoteCount: room.adultSkipVotes.size,
    // "sıradakine geç"/"onceki video" icin cogunluk oyu sayaclari (bkz.
    // voteSkipToNext/voteGoToPrevious) - "Liderin Secimi" modunda hep 0 gelir.
    nextVideoVoteCount: room.nextVideoVotes.size,
    previousVideoVoteCount: room.previousVideoVotes.size,
    // Su an oynayan videoyu begenen katilimci sayisi (bkz. likeVideo) -
    // kimlerin begendigini DEGIL, sadece sayiyi paylasiyoruz.
    likeCount: room.videoLikes.size,
  };
}

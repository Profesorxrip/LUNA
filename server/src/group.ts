import { adminDb } from "./supabase";
import { SupabaseClient } from "@supabase/supabase-js";
import { getSocketIdForUser } from "./dm";

// Grup sohbeti - dm.ts'teki (DM, "Kişi Mesajı") ile BIREBIR AYNI desene
// ulasti: metin/foto/sesli/video/konum/dosya/muzik/kisi/anket/cikartma
// mesaj turleri VE basili tutma menusu (yanitla/sabitle/sil) - bkz.
// 0047-0051 migration'lari. Tek fark: "ilet" icin AYRI bir grup RPC'si
// YOK - bir grup mesaji baska bir kisiye (DM'e) iletilirken var olan
// forward_dm_message RPC'si (0037_dm_message_actions.sql) dogrudan
// kullanilir (bkz. index.ts "group:forwardToDm" - GroupMessage alanlari
// zaten DMMessage ile AYNI isimlerde, dogrudan eslesir).

export interface GroupReply {
  text: string;
  fromName: string;
  kind?: GroupMessage["kind"] | null;
  mediaUrl?: string | null;
  // Yanitlanan mesaj tek-gorunumlukse (bkz. 0052_group_reply_viewonce.sql) -
  // mobile tarafi bu alan true oldugunda mediaUrl'i HIC gondermez (gercek
  // icerik reply'a SIZMASIN diye), ReplyPreviewContent.tsx bunun yerine
  // rozet+tur etiketi gosterir.
  viewOnce?: boolean;
  // SADECE GIF cikartmalarini ("gif-" onekli) tanimak icin - bkz.
  // ReplyPreviewContent.tsx isGifSticker.
  stickerId?: string | null;
}

export interface GroupMessage {
  // Baska bir sohbetten iletildi (bkz. migration 0077).
  isForwarded?: boolean;
  id: string;
  groupId: string;
  fromUserId: string;
  fromName: string;
  text: string;
  createdAt: number;
  // KALICI tepkiler: { kullaniciId: emoji } (bkz. attachReactions).
  reactions?: Record<string, string>;
  // Mesaj duzenlendiyse zamani (bkz. 0068 edit_group_message).
  editedAt?: number | null;
  // kind "system" (bilgilendirme mesaji - bkz. 0066_group_system_messages.sql):
  // istemci bunlardan KENDI dilinde bir cumle kurar, "text" sadece yedek.
  systemEvent?: string | null;
  systemTargetId?: string | null;
  systemTargetName?: string | null;
  systemValue?: string | null;
  kind: "text" | "photo" | "voice" | "location" | "file" | "video" | "contact" | "poll" | "music" | "sticker" | "system";
  mediaUrl: string | null;
  isAdult: boolean;
  durationMs: number | null;
  latitude: number | null;
  longitude: number | null;
  fileName: string | null;
  fileSize: number | null;
  mimeType: string | null;
  sharedUserId: string | null;
  sharedUserName: string | null;
  sharedUserHandle: string | null;
  sharedUserAvatarUrl: string | null;
  pollQuestion: string | null;
  pollOptions: string[] | null;
  pollOptionImages: string[] | null;
  pollVotes: number[] | null;
  myPollVote: number | null;
  stickerId: string | null;
  replyTo: GroupReply | null;
  deletedForEveryone: boolean;
  // "benden sil" uygulanmis satirlar listeye hic girmez (bkz. visibleToMe),
  // bu yuzden DMMessage'daki gibi burada ayri bir alan YOK.
  viewOnce: boolean;
  viewOnceConsumed: boolean;
}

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

export interface GroupConversationSummary {
  groupId: string;
  name: string;
  avatarUrl: string | null;
  lastMessage: GroupMessage | null;
  // Kisiye ozel liste durumu (bkz. migration 0073) - migration henuz
  // uygulanmadiysa hepsi varsayilan (false/0) doner.
  pinned: boolean;
  muted: boolean;
  unreadCount: number;
}

function mapMessageRow(row: any): GroupMessage {
  return {
    id: row.id,
    groupId: row.group_id,
    fromUserId: row.from_user,
    fromName: row.from_name,
    text: row.text,
    createdAt: new Date(row.created_at).getTime(),
    editedAt: row.edited_at ? new Date(row.edited_at).getTime() : null,
    systemEvent: row.system_event ?? null,
    systemTargetId: row.system_target_id ?? null,
    systemTargetName: row.system_target_name ?? null,
    systemValue: row.system_value ?? null,
    kind: row.kind ?? "text",
    mediaUrl: row.media_url ?? null,
    isAdult: row.is_adult === true,
    durationMs: row.duration_ms ?? null,
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    fileName: row.file_name ?? null,
    fileSize: row.file_size ?? null,
    mimeType: row.mime_type ?? null,
    sharedUserId: row.shared_user_id ?? null,
    sharedUserName: row.shared_user_name ?? null,
    sharedUserHandle: row.shared_user_handle ?? null,
    sharedUserAvatarUrl: row.shared_user_avatar_url ?? null,
    pollQuestion: row.poll_question ?? null,
    pollOptions: row.poll_options ?? null,
    pollOptionImages: row.poll_option_images ?? null,
    pollVotes: null,
    myPollVote: null,
    stickerId: row.sticker_id ?? null,
    replyTo: row.reply_to_text
      ? {
          text: row.reply_to_text,
          fromName: row.reply_to_from_name,
          kind: row.reply_to_kind ?? null,
          mediaUrl: row.reply_to_media_url ?? null,
          viewOnce: row.reply_to_view_once === true,
          stickerId: row.reply_to_sticker_id ?? null,
        }
      : null,
    deletedForEveryone: row.deleted_for_everyone === true,
    viewOnce: row.view_once === true,
    isForwarded: row.is_forwarded === true,
    viewOnceConsumed: row.view_once_consumed_at != null,
  };
}

function visibleToMe(row: any, myUserId: string): boolean {
  return !Array.isArray(row.deleted_for) || !row.deleted_for.includes(myUserId);
}

/** DM'deki attachPollExtras ile AYNI amac - FARKI: grup N kisi oldugu icin
 * (DM'in "en fazla 2 oy" varsayimi burada GECERSIZ) sadece guncel sayimi
 * JS'te topluyoruz, mantik degismiyor. */
async function attachPollExtras(db: SupabaseClient, myUserId: string, messages: GroupMessage[]): Promise<GroupMessage[]> {
  const pollIds = messages.filter((m) => m.kind === "poll").map((m) => m.id);
  if (!pollIds.length) return messages;
  const { data: voteRows } = await db.from("group_poll_votes").select("message_id, user_id, option_index").in("message_id", pollIds);
  const byMessage = new Map<string, { user_id: string; option_index: number }[]>();
  for (const r of voteRows || []) {
    const arr = byMessage.get(r.message_id) || [];
    arr.push({ user_id: r.user_id, option_index: r.option_index });
    byMessage.set(r.message_id, arr);
  }
  return messages.map((m) => {
    if (m.kind !== "poll") return m;
    const rows = byMessage.get(m.id) || [];
    const n = m.pollOptions?.length ?? 0;
    const tally = new Array(n).fill(0);
    for (const r of rows) {
      if (r.option_index >= 0 && r.option_index < n) tally[r.option_index]++;
    }
    const mine = rows.find((r) => r.user_id === myUserId);
    return { ...m, pollVotes: tally, myPollVote: mine ? mine.option_index : null };
  });
}

/** Mesajlara KALICI tepkileri ekler (bkz. 0065_message_reactions.sql):
 * "reactions" = { kullaniciId: emoji }. Istemci zaten ayni bicimde bir
 * harita tutuyor (GroupChatScreen reactionsByMessage). Migration henuz
 * uygulanmamissa sessizce tepkisiz doner. */
async function attachReactions(db: SupabaseClient, messages: GroupMessage[]): Promise<GroupMessage[]> {
  if (!messages.length) return messages;
  const { data: rows, error } = await db
    .from("group_message_reactions")
    .select("message_id, user_id, emoji")
    .in("message_id", messages.map((m) => m.id));
  if (error || !rows?.length) return messages;
  const byMessage = new Map<string, Record<string, string>>();
  for (const r of rows) {
    const forMessage = byMessage.get(r.message_id) || {};
    forMessage[r.user_id] = r.emoji;
    byMessage.set(r.message_id, forMessage);
  }
  return messages.map((m) => (byMessage.has(m.id) ? { ...m, reactions: byMessage.get(m.id) } : m));
}

/** dm.ts DM_PAGE_SIZE ile AYNI gerekce - tum gecmis yerine sayfa sayfa. */
export const GROUP_PAGE_SIZE = 50;

async function loadGroupMessagePage(
  db: SupabaseClient,
  myUserId: string,
  groupId: string,
  beforeCreatedAt: string | null
): Promise<{ messages: GroupMessage[]; hasMore: boolean }> {
  let q = db.from("group_messages").select("*").eq("group_id", groupId).order("created_at", { ascending: false }).limit(GROUP_PAGE_SIZE);
  if (beforeCreatedAt) q = q.lt("created_at", beforeCreatedAt);
  const { data: rows } = await q;
  const page = (rows || []).slice().reverse();
  const visible = page.filter((r: any) => visibleToMe(r, myUserId)).map(mapMessageRow);
  const messages = await attachReactions(db, await attachPollExtras(db, myUserId, visible));
  return { messages, hasMore: (rows || []).length === GROUP_PAGE_SIZE };
}

/** Yukari kaydirinca: beforeMessageId'den ONCEKI sayfa (bkz. dm.ts
 * loadOlderMessages - ayni imlec mantigi, erisim RLS ile sinirli). */
export async function loadOlderGroupMessages(
  db: SupabaseClient,
  myUserId: string,
  beforeMessageId: string
): Promise<{ messages: GroupMessage[]; hasMore: boolean }> {
  const { data: cursor } = await db.from("group_messages").select("created_at, group_id").eq("id", beforeMessageId).maybeSingle();
  if (!cursor) return { messages: [], hasMore: false };
  return loadGroupMessagePage(db, myUserId, cursor.group_id, cursor.created_at);
}

/** Az once olusmus bilgilendirme mesajlari (bkz. 0066 - tetikleyici yazar,
 * sunucu sadece cevrimici uyelere anlik iletmek icin geri okur). */
export async function recentSystemMessages(db: SupabaseClient, groupId: string, sinceMs: number): Promise<GroupMessage[]> {
  const { data: rows, error } = await db
    .from("group_messages")
    .select("*")
    .eq("group_id", groupId)
    .eq("kind", "system")
    .gte("created_at", new Date(sinceMs).toISOString())
    .order("created_at", { ascending: true })
    .limit(10);
  if (error || !rows) return [];
  return rows.map(mapMessageRow);
}

export async function setGroupReaction(db: SupabaseClient, messageId: string, emoji: string | null): Promise<boolean> {
  const { error } = await db.rpc("set_group_reaction", { target_message: messageId, new_emoji: emoji });
  return !error;
}

async function membersWithProfiles(db: SupabaseClient, groupId: string): Promise<GroupMember[]> {
  const { data: memberRows } = await db.from("group_members").select("user_id,is_admin").eq("group_id", groupId);
  const userIds = (memberRows || []).map((r: any) => r.user_id);
  if (!userIds.length) return [];
  const adminByUserId = new Map((memberRows || []).map((r: any) => [r.user_id, Boolean(r.is_admin)]));
  const { data: profiles } = await db.from("profiles").select("id,name,handle,avatar_url,stat_visibility").in("id", userIds);
  const profileById = new Map((profiles || []).map((p: any) => [p.id, p]));
  return userIds.map((id: string) => {
    const p = profileById.get(id);
    return {
      userId: id,
      name: p?.name ?? "Kullanici",
      handle: p?.handle ?? null,
      avatarUrl: p?.avatar_url ?? null,
      // "Cevrimici durumunu" gizleyen uye grupta da cevrimdisi gorunur.
      isOnline: p?.stat_visibility?.onlineStatus !== false && Boolean(getSocketIdForUser(id)),
      isAdmin: adminByUserId.get(id) ?? false,
    };
  });
}

/** Secilen uyelerle (+ben) yeni bir grup olusturur. */
export async function createGroup(
  db: SupabaseClient,
  name: string,
  memberIds: string[]
): Promise<{ ok: boolean; group?: GroupDetail; error?: string }> {
  const { data, error } = await db.rpc("create_group", { group_name: name, member_ids: memberIds });
  if (error || !data) return { ok: false, error: "failed" };
  const members = await membersWithProfiles(db, data.id);
  return { ok: true, group: { id: data.id, name: data.name, avatarUrl: data.avatar_url ?? null, creatorId: data.created_by, members } };
}

export async function setGroupAvatar(db: SupabaseClient, groupId: string, avatarUrl: string): Promise<boolean> {
  const { error } = await db.rpc("set_group_avatar", { gid: groupId, url: avatarUrl });
  return !error;
}

/** Grup ismini degistirir - RPC (SADECE olusturan kisi) zaten yetkisiz
 * istekleri sessizce yok sayiyor (0 satir guncellenir). */
export async function renameGroup(db: SupabaseClient, groupId: string, name: string): Promise<boolean> {
  const { error } = await db.rpc("rename_group", { gid: groupId, new_name: name });
  return !error;
}

/** Bir uyeyi yonetici yapar/yoneticilikten alir - RPC (0055_group_admin_
 * management.sql) yetkisiz/kurucuyu hedefleyen istekleri exception ile
 * reddeder (bkz. asagidaki "error" kontrolu). */
export async function setGroupMemberAdmin(
  db: SupabaseClient,
  groupId: string,
  targetUserId: string,
  admin: boolean
): Promise<boolean> {
  const { error } = await db.rpc("set_group_member_admin", { gid: groupId, target_user: targetUserId, admin });
  return !error;
}

/** Bir uyeyi gruptan cikarir - RPC AYNI sekilde yetkisiz/kurucuyu
 * hedefleyen istekleri reddeder. */
export async function removeGroupMember(db: SupabaseClient, groupId: string, targetUserId: string): Promise<boolean> {
  const { error } = await db.rpc("remove_group_member", { gid: groupId, target_user: targetUserId });
  return !error;
}

/** Gruptan ayrilir. Basariliysa, kalan uyelere iletilecek "gruptan ayrildi"
 * bilgilendirme mesajini da dondurur (grup tamamen silindiyse null). */
export async function leaveGroup(db: SupabaseClient, groupId: string): Promise<{ ok: boolean; systemMessage: GroupMessage | null }> {
  const { data, error } = await db.rpc("leave_group", { gid: groupId });
  if (error) return { ok: false, systemMessage: null };
  const row = Array.isArray(data) ? data[0] : data;
  return { ok: true, systemMessage: row?.id ? mapMessageRow(row) : null };
}

/** Var olan gruba uye ekler (sadece kurucu/yonetici, sadece arkadaslar -
 * bkz. 0068 add_group_members). Eklenen kisi sayisini dondurur. */
export async function addGroupMembers(db: SupabaseClient, groupId: string, memberIds: string[]): Promise<{ ok: boolean; added: number }> {
  const { data, error } = await db.rpc("add_group_members", { gid: groupId, member_ids: memberIds });
  if (error) return { ok: false, added: 0 };
  return { ok: true, added: typeof data === "number" ? data : 0 };
}

export async function groupMembers(db: SupabaseClient, groupId: string): Promise<GroupMember[]> {
  return membersWithProfiles(db, groupId);
}

export async function editGroupMessage(
  db: SupabaseClient,
  messageId: string,
  text: string
): Promise<{ ok: boolean; message?: GroupMessage; error?: string }> {
  const { data, error } = await db.rpc("edit_group_message", { message_id: messageId, body: text });
  if (error || !data?.id) return { ok: false, error: error?.message?.includes("too_late") ? "too_late" : "failed" };
  return { ok: true, message: mapMessageRow(data) };
}

/** Grubu "okudum" olarak isaretler. "Goruldu Bilgisi" kapaliysa null doner
 * (ve kimseye bildirilmez). */
export async function markGroupRead(db: SupabaseClient, groupId: string): Promise<number | null> {
  const { data, error } = await db.rpc("mark_group_read", { gid: groupId });
  if (error || !data) return null;
  return new Date(data as string).getTime();
}

/** { kullaniciId: enSonOkumaZamani }. "Goruldu Bilgisi"ni kapatan kullanici
 * baskalarininkini de goremez (kisi mesajindaki karsiliklilik ile ayni);
 * tablo henuz yoksa bos doner. */
async function loadGroupReadState(db: SupabaseClient, myUserId: string, groupId: string): Promise<Record<string, number>> {
  const { data: mine } = await db.from("profiles").select("read_receipts").eq("id", myUserId).maybeSingle();
  if (mine?.read_receipts === false) return {};
  const { data, error } = await db.from("group_read_state").select("user_id,last_read_at").eq("group_id", groupId);
  if (error || !data) return {};
  const result: Record<string, number> = {};
  for (const row of data as any[]) result[row.user_id] = new Date(row.last_read_at).getTime();
  return result;
}

/** Konusmayi acar - RLS sayesinde uye DEGILSEM group_conversations sorgusu
 * bos doner (ack "ok:false" olur), ayrica bir "yetkin yok" kontrolu
 * GEREKMEZ. */
export async function openGroup(
  db: SupabaseClient,
  myUserId: string,
  groupId: string
): Promise<{
  group: GroupDetail;
  messages: GroupMessage[];
  hasMore: boolean;
  pinned: GroupPinnedMessage[];
  readState: Record<string, number>;
} | null> {
  const { data: convo } = await db.from("group_conversations").select("*").eq("id", groupId).maybeSingle();
  if (!convo) return null;
  const [{ messages, hasMore }, members, readState, { data: pinnedRows }] = await Promise.all([
    loadGroupMessagePage(db, myUserId, groupId, null),
    membersWithProfiles(db, groupId),
    loadGroupReadState(db, myUserId, groupId),
    db.from("group_pinned_messages").select("*, group_messages(*)").eq("group_id", groupId).order("pinned_at", { ascending: true }),
  ]);
  return {
    group: { id: convo.id, name: convo.name, avatarUrl: convo.avatar_url ?? null, creatorId: convo.created_by, members },
    messages,
    hasMore,
    readState,
    pinned: (pinnedRows || [])
      .filter((r: any) => r.group_messages)
      .map((r: any) => ({ message: mapMessageRow(r.group_messages), pinnedBy: r.pinned_by, pinnedAt: new Date(r.pinned_at).getTime() })),
  };
}

export async function sendGroupMessage(
  db: SupabaseClient,
  groupId: string,
  text: string,
  replyTo: GroupReply | null
): Promise<{ ok: boolean; message?: GroupMessage; error?: string }> {
  const { data, error } = await db.rpc("send_group_message", {
    gid: groupId,
    body: text,
    reply_text: replyTo?.text ?? null,
    reply_from_name: replyTo?.fromName ?? null,
    reply_kind: replyTo?.kind ?? null,
    reply_media_url: replyTo?.mediaUrl ?? null,
    reply_view_once: replyTo?.viewOnce ?? false,
    reply_sticker_id: replyTo?.stickerId ?? null,
  });
  if (error) return { ok: false, error: error.message?.includes("not_member") ? "not_member" : "failed" };
  return { ok: true, message: mapMessageRow(data) };
}

export async function sendGroupImage(
  db: SupabaseClient,
  groupId: string,
  mediaUrl: string,
  isAdult: boolean,
  caption?: string,
  viewOnce?: boolean
): Promise<{ ok: boolean; message?: GroupMessage; error?: string }> {
  const { data, error } = await db.rpc("send_group_image", {
    gid: groupId,
    media_url: mediaUrl,
    is_adult: isAdult,
    caption: caption ?? null,
    view_once: viewOnce ?? false,
  });
  if (error) return { ok: false, error: error.message?.includes("not_member") ? "not_member" : "failed" };
  return { ok: true, message: mapMessageRow(data) };
}

export async function sendGroupVoice(
  db: SupabaseClient,
  groupId: string,
  mediaUrl: string,
  durationMs?: number,
  viewOnce?: boolean
): Promise<{ ok: boolean; message?: GroupMessage; error?: string }> {
  const { data, error } = await db.rpc("send_group_voice", {
    gid: groupId,
    media_url: mediaUrl,
    duration_ms: durationMs ?? null,
    view_once: viewOnce ?? false,
  });
  if (error) return { ok: false, error: error.message?.includes("not_member") ? "not_member" : "failed" };
  return { ok: true, message: mapMessageRow(data) };
}

export async function sendGroupVideo(
  db: SupabaseClient,
  groupId: string,
  mediaUrl: string,
  durationMs?: number,
  caption?: string,
  viewOnce?: boolean
): Promise<{ ok: boolean; message?: GroupMessage; error?: string }> {
  const { data, error } = await db.rpc("send_group_video", {
    gid: groupId,
    media_url: mediaUrl,
    duration_ms: durationMs ?? null,
    caption: caption ?? null,
    view_once: viewOnce ?? false,
  });
  if (error) return { ok: false, error: error.message?.includes("not_member") ? "not_member" : "failed" };
  return { ok: true, message: mapMessageRow(data) };
}

export async function sendGroupLocation(
  db: SupabaseClient,
  groupId: string,
  latitude: number,
  longitude: number
): Promise<{ ok: boolean; message?: GroupMessage; error?: string }> {
  const { data, error } = await db.rpc("send_group_location", { gid: groupId, latitude, longitude });
  if (error) return { ok: false, error: error.message?.includes("not_member") ? "not_member" : "failed" };
  return { ok: true, message: mapMessageRow(data) };
}

export async function sendGroupFile(
  db: SupabaseClient,
  groupId: string,
  mediaUrl: string,
  fileName: string,
  fileSize?: number,
  mimeType?: string,
  caption?: string
): Promise<{ ok: boolean; message?: GroupMessage; error?: string }> {
  const { data, error } = await db.rpc("send_group_file", {
    gid: groupId,
    media_url: mediaUrl,
    file_name: fileName,
    file_size: fileSize ?? null,
    mime_type: mimeType ?? null,
    caption: caption ?? null,
  });
  if (error) return { ok: false, error: error.message?.includes("not_member") ? "not_member" : "failed" };
  return { ok: true, message: mapMessageRow(data) };
}

export async function sendGroupMusic(
  db: SupabaseClient,
  groupId: string,
  mediaUrl: string,
  fileName: string,
  fileSize?: number,
  mimeType?: string,
  caption?: string
): Promise<{ ok: boolean; message?: GroupMessage; error?: string }> {
  const { data, error } = await db.rpc("send_group_music", {
    gid: groupId,
    media_url: mediaUrl,
    file_name: fileName,
    file_size: fileSize ?? null,
    mime_type: mimeType ?? null,
    caption: caption ?? null,
  });
  if (error) return { ok: false, error: error.message?.includes("not_member") ? "not_member" : "failed" };
  return { ok: true, message: mapMessageRow(data) };
}

export async function sendGroupContact(
  db: SupabaseClient,
  groupId: string,
  sharedUserId: string
): Promise<{ ok: boolean; message?: GroupMessage; error?: string }> {
  const { data, error } = await db.rpc("send_group_contact", { gid: groupId, shared_user_id: sharedUserId });
  if (error) return { ok: false, error: error.message?.includes("not_member") ? "not_member" : "failed" };
  return { ok: true, message: mapMessageRow(data) };
}

export async function sendGroupPoll(
  db: SupabaseClient,
  groupId: string,
  question: string,
  options: string[],
  optionImages?: (string | null)[]
): Promise<{ ok: boolean; message?: GroupMessage; error?: string }> {
  const { data, error } = await db.rpc("send_group_poll", {
    gid: groupId,
    question,
    options,
    option_images: optionImages ?? null,
  });
  if (error) return { ok: false, error: error.message?.includes("not_member") ? "not_member" : "failed" };
  const message = mapMessageRow(data);
  message.pollVotes = new Array(message.pollOptions?.length ?? 0).fill(0);
  message.myPollVote = null;
  return { ok: true, message };
}

export async function voteGroupPoll(
  db: SupabaseClient,
  messageId: string,
  optionIndex: number
): Promise<{ ok: boolean; votes?: number[] }> {
  const { data, error } = await db.rpc("vote_group_poll", { message_id: messageId, option_index: optionIndex });
  if (error) return { ok: false };
  return { ok: true, votes: (data?.votes as number[]) ?? [] };
}

export async function sendGroupSticker(
  db: SupabaseClient,
  groupId: string,
  stickerId?: string,
  mediaUrl?: string
): Promise<{ ok: boolean; message?: GroupMessage; error?: string }> {
  const { data, error } = await db.rpc("send_group_sticker", {
    gid: groupId,
    sticker_id: stickerId ?? null,
    media_url: mediaUrl ?? null,
  });
  if (error) return { ok: false, error: error.message?.includes("not_member") ? "not_member" : "failed" };
  return { ok: true, message: mapMessageRow(data) };
}

/** DM'deki consumeMediaOnce ile AYNI mantik - bkz. 0049/0051 migration'lari
 * consume_group_media_once RPC'si. */
export async function consumeGroupMediaOnce(db: SupabaseClient, messageId: string): Promise<GroupMessage | null> {
  const { data, error } = await db.rpc("consume_group_media_once", { message_id: messageId });
  if (error || !data) return null;
  return mapMessageRow(data);
}

export async function deleteGroupMessageForEveryone(db: SupabaseClient, messageId: string): Promise<boolean> {
  const { error } = await db.rpc("delete_group_message_for_everyone", { message_id: messageId });
  return !error;
}

export async function deleteGroupMessageForMe(db: SupabaseClient, messageId: string): Promise<boolean> {
  const { error } = await db.rpc("delete_group_message_for_me", { message_id: messageId });
  return !error;
}

export async function pinGroupMessage(db: SupabaseClient, messageId: string): Promise<boolean> {
  const { error } = await db.rpc("pin_group_message", { message_id: messageId });
  return !error;
}

export async function unpinGroupMessage(db: SupabaseClient, messageId: string): Promise<boolean> {
  const { error } = await db.rpc("unpin_group_message", { message_id: messageId });
  return !error;
}

/** DM listesindeki konusmalarla BIRLESTIRILMEK uzere - uyesi oldugum tum
 * gruplarin son mesaj onizlemesiyle ozeti (bkz. DMListScreen.tsx). */
export async function listMyGroups(db: SupabaseClient, myUserId: string): Promise<GroupConversationSummary[]> {
  const { data: memberRows } = await db.from("group_members").select("group_id").eq("user_id", myUserId);
  const groupIds = (memberRows || []).map((r: any) => r.group_id);
  if (!groupIds.length) return [];

  // Hizli yol (migration 0074): her grubun SADECE son mesaji gelir.
  // Migration henuz uygulanmadiysa eski yola (tum mesajlar) dusulur.
  const lastRes = await db.rpc("get_my_group_last_messages");
  const fast = !lastRes.error;
  const [{ data: convos }, { data: allMessages }, statesRes] = await Promise.all([
    db.from("group_conversations").select("id,name,avatar_url").in("id", groupIds),
    fast
      ? Promise.resolve({ data: [] as any[] })
      : db.from("group_messages").select("*").in("group_id", groupIds).order("created_at", { ascending: false }),
    db.rpc("get_my_group_states"),
  ]);
  const messages = fast ? ((lastRes.data as any[]) || []) : allMessages;
  const stateByGroup = new Map<string, { pinned: boolean; muted: boolean; unread_count: number }>();
  if (!statesRes.error) for (const row of (statesRes.data as any[]) || []) stateByGroup.set(row.group_id, row);

  const lastRowByGroup = new Map<string, any>();
  for (const row of messages || []) {
    if (!visibleToMe(row, myUserId)) continue;
    if (!lastRowByGroup.has(row.group_id)) lastRowByGroup.set(row.group_id, row);
  }

  return (convos || []).map((c: any) => {
    const lastRow = lastRowByGroup.get(c.id);
    return {
      groupId: c.id,
      name: c.name,
      avatarUrl: c.avatar_url ?? null,
      lastMessage: lastRow ? mapMessageRow(lastRow) : null,
      pinned: !!stateByGroup.get(c.id)?.pinned,
      muted: !!stateByGroup.get(c.id)?.muted,
      unreadCount: Number(stateByGroup.get(c.id)?.unread_count) || 0,
    };
  });
}

/** Grubu actim / acikken mesaj aldim - okunmamis sayisi sifirlanir. */
export async function markGroupSeen(db: SupabaseClient, groupId: string): Promise<void> {
  await db.rpc("mark_group_seen", { gid: groupId });
}

export async function setGroupPinned(db: SupabaseClient, groupId: string, pinned: boolean): Promise<boolean> {
  const { error } = await db.rpc("set_group_pinned", { gid: groupId, p_pinned: pinned });
  return !error;
}

export async function setGroupMuted(db: SupabaseClient, groupId: string, muted: boolean): Promise<boolean> {
  const { error } = await db.rpc("set_group_muted", { gid: groupId, p_muted: muted });
  return !error;
}

/** Grubu sessize almis uyeler - bildirim gonderirken atlanirlar. Kimin
 * sessize aldigi ozel bir bilgi oldugu icin SADECE sunucunun gizli
 * anahtariyla okunur; anahtar yoksa bos doner (herkese bildirim gider). */
export async function groupMutedUserIds(groupId: string): Promise<Set<string>> {
  const admin = adminDb();
  if (!admin) return new Set();
  const { data, error } = await admin.rpc("group_muted_user_ids_admin", { gid: groupId });
  if (error) return new Set();
  return new Set(((data as any[]) || []).map((r) => (typeof r === "string" ? r : r?.group_muted_user_ids_admin)).filter(Boolean));
}

export async function groupMemberUserIds(db: SupabaseClient, groupId: string): Promise<string[]> {
  const { data } = await db.from("group_members").select("user_id").eq("group_id", groupId);
  return (data || []).map((r: any) => r.user_id);
}

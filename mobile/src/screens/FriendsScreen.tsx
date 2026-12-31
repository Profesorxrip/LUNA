import { a11y } from "../utils/a11y";
import { readListCache, writeListCache } from "../utils/listCache";
import BackIcon from "../components/BackIcon";
import { st } from "../utils/safeTop";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, FlatList, Animated, PanResponder } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Send, ChevronLeft, CircleArrowDown, Users, UserGroup, Clock, Bell } from "../scaled/lucide";
import { useFonts, BebasNeue_400Regular } from "@expo-google-fonts/bebas-neue";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getSocket, FriendUser, RecentRoommate } from "../services/socket";
import AppBackground from "../components/AppBackground";
import Avatar from "../components/Avatar";
import Icon from "../components/Icon";
import { showAlert } from "../components/CustomAlert";
import LoadingView from "../components/LoadingView";
import ShareRoomContent from "../components/ShareRoomContent";
import ProfileOptionsSheet, { ProfileOptionsTarget } from "../components/ProfileOptionsSheet";
import GroupInfoScreen from "./GroupInfoScreen";
import { DMPeer } from "./DMScreen";
import { GroupPeer } from "./GroupChatScreen";
import { supabase } from "../services/supabase";
import { uriToArrayBuffer } from "../utils/uriToArrayBuffer";
import { upper } from "../utils/upper";

interface Props {
  onBack: () => void;
  onOpenDM: (peer: DMPeer) => void;
  onOpenParticipant: (peer: { userId: string; name: string; handle?: string }) => void;
  // Oda icindeki Katilimcilar panelinin davet ikonundan acildiginda true -
  // "Arkadaslar" sekmesindeki satirlar DM yerine coklu secim (tik) ile
  // calisir, en az bir kisi secilince altta "Davet At" butonu belirir (bkz.
  // RoomScreen.tsx/ParticipantsModal.tsx onInvite, server/src/index.ts
  // "room:invite"). Sekmeler/istekler ayni ekranda kalir, sadece bu mod
  // Arkadaslar sekmesine zorlar (davet SADECE gercek arkadaslara gider).
  inviteMode?: boolean;
  excludeUserIds?: string[];
  onSendInvites?: (userIds: string[]) => void;
  // Iletme ekraninda arkadaslarin ustunde GRUPLAR da secilebilir. Secilen
  // grup, onSendInvites'e "group:<id>" olarak gelir (bkz. splitForwardTargets).
  includeGroups?: boolean;
  // inviteMode BAŞKA bir seçim akışı icin (orn. PhotoViewerModal.tsx'teki
  // "İlet") yeniden kullanıldığında alt butonun metni - verilmezse varsayılan
  // "Davet At (N)" (t("friends.sendInvites")) kalir.
  confirmButtonLabel?: (count: number) => string;
  // VoiceCallScreen'in "Arama Ekle" akisinda (bkz. __DevHarness.tsx) sadece
  // duz bir arkadas listesi gerekiyor - oda davetine ozel "Son Zamanlarda"/
  // "Paylas" sekmeleri VE "Tumu" (hepsini sec) butonu bu modda gizlenir.
  hideInviteExtras?: boolean;
  // hideInviteExtras'taki baslik varsayilan olarak "Aramaya Ekle" - BASKA
  // bir cagiran (orn. PhotoViewerModal.tsx'teki "İlet") kendi baslignini
  // versin diye.
  headerTitle?: string;
  // RoomScreen.tsx'teki oda davet akisinda (hideInviteExtras ile BIRLIKTE
  // kullanilir) kullanicinin istegiyle: alttaki yuzen "Davet At (N)"
  // butonu yerine, ust baslikta geri okunun KARSISINDA (sagda) ayni
  // CircleArrowDown ikonu 180 derece dondurulup (yukari bakan ok) gosterilir
  // - en az bir kisi secilince gorunur olur, basilinca onSendInvites'i
  // tetikler. BASKA hideInviteExtras cagiranlari (VoiceCallScreen "Arama
  // Ekle", DMScreen kisi secici/ilet) ETKILENMEZ, onlar eski alt buton
  // davranisini korur.
  headerSendButton?: boolean;
  // inviteMode'da "Engellendi" sekmesinin YERINI ALAN "Paylas" sekmesinin
  // icerigi (ShareRoomContent) icin gerekli - AYRI bir ekran ACMAZ, digerleri
  // gibi ayni sekme cubugunun altinda gosterilir (bkz. RoomScreen.tsx).
  roomCode?: string;
  roomTitle?: string;
  /** true ise "Arkadaşlar" TAB'i olarak kullanilir - bu ekranin donecegi
   * bir "geri" hedefi yoktur (tab kalicidir), bu yuzden sol-ust geri oku
   * yerine sag taraftakiyle ayni gorunmez bosluk gosterilir. RoomScreen.tsx'
   * teki davet-modu Modal kullanimini ETKILEMEZ (orada verilmiyor). */
  embedded?: boolean;
  /** Oda icindeki kutuda (videonun altinda) aciliyorsa ustteki buyuk
   * bosluk (tam ekran icin durum cubugu payi) birakilmaz. */
  compactTop?: boolean;
  // Kullanici: "Arkadaş seçip yeni sohbet başlatabilen ve yeni grup
  // oluşturabilen bir ekran istiyorum" - DMListScreen'in "+" dugmesinden
  // acilan "Yeni Sohbet" modunda (hideInviteExtras + !inviteMode) "Arkadaslar"
  // sekmesinin EN USTUNDE goruntulenen ayri bir satir (bkz. asagidaki
  // ListHeaderComponent). Basilinca (kullanicinin istegi) bu satir kaybolur,
  // liste "arama seçme sayfasındaki gibi" (bkz. inviteMode) secim moduna
  // gecer, en az bir kisi secilince alttaki "İleri" butonuna basinca
  // GroupInfoScreen acilir. Grup sohbeti icin HENUZ bir sunucu alt yapisi
  // (veritabani/soket) yok - bu yuzden GroupInfoScreen'in "Grubu Oluştur"
  // butonu su an SADECE "yakinda" bir uyari gosteriyor (bkz. DMListScreen.tsx).
  allowCreateGroup?: boolean;
  // Kullanici: "Yeni sohbet ekranında bunun olmasına bence de gerek yok" -
  // "Arkadaşlar" sekmesindeki satirin sagindaki "Arkadaşı Sil" pill'i
  // "Yeni Sohbet" modunda (bkz. DMListScreen.tsx) gereksiz/yaniltici
  // duruyordu - SADECE bu moddan gizlenir, normal "Arkadaşlar" sekmesinde
  // (ve "Son Zamanlarda" sekmesinde - o ayri bir buton, etkilenmiyor) AYNEN
  // kaliyor.
  hideFriendActions?: boolean;
  // Grup GERCEKTEN olusturulunca (bkz. handleCreateGroup) cagrilir - cagiran
  // taraf (DMListScreen.tsx) bunu GroupChatScreen'e navigasyon olarak kullanir.
  onOpenGroup?: (group: GroupPeer) => void;
}

type Tab = "friends" | "recent" | "blocked" | "share" | "requests";

const ACCENT = "#0EA5E9";
const TEXT = "#F5F0E6";
const MUTED = "#9A8F80";

/** Rave'in "Arkadaslar" ekraninin yapisinin bir kopyasi - Discover'daki
 * cark/kesif basligini paylasir, altta 3 sekmeli (Arkadaslar / Son
 * Zamanlarda / Engellendi) bir liste - LUNA'nin siyah/yesil temasiyla.
 * Bekleyen arkadaslik istekleri burada degil, arama cubugunun yanindaki
 * "Istekler" butonuyla acilan ayri bir sheet'te (bkz. asagisi). */
export default function FriendsScreen({
  onBack,
  onOpenDM,
  onOpenParticipant,
  inviteMode = false,
  excludeUserIds = [],
  onSendInvites,
  includeGroups = false,
  confirmButtonLabel,
  hideInviteExtras = false,
  headerTitle,
  headerSendButton = false,
  roomCode,
  roomTitle,
  embedded = false,
  compactTop = false,
  allowCreateGroup = false,
  hideFriendActions = false,
  onOpenGroup,
}: Props) {
  const { t, i18n } = useTranslation();
  const socket = getSocket();
  // hideInviteExtras modunda (VoiceCallScreen "Arama Ekle") basliga - diger
  // basliklarin (UserProfileScreen.tsx "Gönderi Oluştur" vb.) kullandigi
  // AYNI ozel font.
  const [headerFontLoaded] = useFonts({ BebasNeue_400Regular });
  const [tab, setTab] = useState<Tab>("friends");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [pickGroups, setPickGroups] = useState<{ groupId: string; name: string; avatarUrl: string | null }[]>([]);
  useEffect(() => {
    if (!includeGroups) return;
    getSocket().emit("group:list", {}, (res: any) => {
      if (res?.ok) setPickGroups(res.groups || []);
    });
  }, [includeGroups]);
  // Kullanici: "basınca bu buton kaybolsa ... bir daire olsa ... altta bir
  // buton belirse ... grup bilgisi ekranı açılsa" - "Yeni Grup Oluştur"
  // satirina basilinca bu true olur, geri kalan TUM secim mantigi
  // (checkbox/alt bar) inviteMode ile AYNI "selected" state'ini ve AYNI
  // UI'yi (effectiveInviteMode) yeniden kullanir - sadece "İleri" butonu
  // onSendInvites yerine GroupInfoScreen'i acar.
  const [groupPickerActive, setGroupPickerActive] = useState(false);
  const [groupInfoVisible, setGroupInfoVisible] = useState(false);
  // Kullanici: "Yazdığım isim yada öncesinde seçtiğim üyeler sıfırlanmamalı"
  // - GroupInfoScreen "Üye Ekle" ile kapanip tekrar acildiginda (bkz.
  // asagidaki groupInfoVisible) KENDI local state'i sifirlanirdi - bu yuzden
  // grup adi burada, FriendsScreen'de (secili uyeler - "selected" - ile
  // AYNI yerde) tutuluyor, boylece GroupInfoScreen'in kendisi yeniden
  // "mount" olsa bile kaybolmuyor.
  const [groupName, setGroupName] = useState("");
  // groupName ile AYNI sebepten AYNI yerde tutuluyor (bkz. yukarisi).
  const [groupAvatarUri, setGroupAvatarUri] = useState("");
  // "Grubu Oluştur" onay ikonuna CIFT basilip iki kez grup olusturulmasini
  // engeller - gercek bir sunucu cagrisi oldugu icin (bkz. handleCreateGroup).
  const [creatingGroup, setCreatingGroup] = useState(false);
  const effectiveInviteMode = inviteMode || groupPickerActive;
  const [friends, setFriends] = useState<FriendUser[]>([]);
  const [incoming, setIncoming] = useState<FriendUser[]>([]);
  const [blocked, setBlocked] = useState<FriendUser[]>([]);
  const [recentRoommates, setRecentRoommates] = useState<RecentRoommate[]>([]);
  const [loading, setLoading] = useState(true);
  // "Son Zamanlarda" sekmesinde bu oturumda istek gonderilen kullanicilar -
  // sunucu bize ayrica "giden istekler" listesi dondurmedigi icin (bkz.
  // friends:list - kasten sadeleştirildi) sadece bu ekranda, bu oturumda
  // gonderilenleri hatirliyoruz; buton kum saatine donup iptal edilebiliyor.
  const [sentRequests, setSentRequests] = useState<Set<string>>(new Set());
  // Engeli kaldirinca satir hemen kaybolmuyor - "arkadaslik istegi gonder"
  // ikonuna donup, sekme degistirilip geri donulene (ya da son zamanlarda/
  // arkadaslara gecilene) kadar orada kaliyor; o an refresh() gercek
  // (artik engelli olmayan) listeyi getirip satiri dogal olarak kaldiriyor.
  const [unblockedIds, setUnblockedIds] = useState<Set<string>>(new Set());
  // "Son Zamanlarda" sekmesindeki kisi GERCEKTEN arkadasimiz da olabilir -
  // o satirda da mavi "arkadas halkasi" (bkz. Avatar.tsx isFriend) gorunsun.
  const friendIds = useMemo(() => new Set(friends.map((f) => f.userId)), [friends]);
  // "Arkadaşlar"/"Son Zamanlarda" satirina BASILI TUTUNCA acilan kucuk
  // profil karti - RoomScreen.tsx/DiscoverScreen.tsx'teki AYNI bilesen, ama
  // engeli kaldirma/bildirme verilmedigi icin kart hep Profil + (arkadassa
  // "Arkadaşı sil", degilse "İstek at"/"İsteği iptal et") + Engelle
  // disinda bir satir gostermez.
  const [profileCardTarget, setProfileCardTarget] = useState<ProfileOptionsTarget | null>(null);
  // "Arkadaşı Sil" / "Reddet" basinca GERCEK sunucu cagrisi HEMEN yapilmiyor -
  // satir optimistik olarak hemen kayboluyor ve birkac saniyelik bir "Geri Al"
  // penceresi aciliyor; bu surede "Geri Al"a basilirsa sunucuya HICBIR SEY
  // gonderilmeden satir geri gelir, basilmazsa sure dolunca gercek istek
  // (friend:remove / friend:respond) gonderilir.
  const [undoBanner, setUndoBanner] = useState<{ id: number; message: string; onUndo: () => void } | null>(null);
  const undoIdRef = useRef(0);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingCommitRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  function scheduleUndo(message: string, onUndo: () => void, onCommit: () => void) {
    // Zaten bekleyen baska bir geri-al penceresi varsa, UST USTE binmesin
    // diye onu hemen gerceklestirip (commit) yenisine gecilir.
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      pendingCommitRef.current?.();
    }
    pendingCommitRef.current = onCommit;
    undoTimerRef.current = setTimeout(() => {
      undoTimerRef.current = null;
      pendingCommitRef.current = null;
      setUndoBanner(null);
      onCommit();
    }, 4000);
    undoIdRef.current += 1;
    setUndoBanner({
      id: undoIdRef.current,
      message,
      onUndo: () => {
        if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
        pendingCommitRef.current = null;
        setUndoBanner(null);
        onUndo();
      },
    });
  }

  // Geri Al kutusu saga kaydirilarak kapatilinca islem 4 sn beklenmeden
  // HEMEN gerceklesir (geri alma sansindan vazgecilmis sayilir).
  function dismissUndo() {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = null;
    const commit = pendingCommitRef.current;
    pendingCommitRef.current = null;
    setUndoBanner(null);
    commit?.();
  }

  // Telefonda saklanan son liste (bkz. utils/listCache.ts): sunucu yaniti
  // gelene kadar bos ekran/yukleniyor yerine ONCE bu gosterilir.
  const friendsLoadedRef = useRef(false);
  useEffect(() => {
    readListCache<{ friends: FriendUser[]; incoming: FriendUser[]; blocked: FriendUser[]; recentRoommates: RecentRoommate[] }>("friends").then((cached) => {
      if (!cached || friendsLoadedRef.current) return;
      setFriends(cached.friends || []);
      setIncoming(cached.incoming || []);
      setBlocked(cached.blocked || []);
      setRecentRoommates(cached.recentRoommates || []);
      setLoading(false);
    });
  }, []);
  const refresh = useCallback(() => {
    socket.emit("friends:list", {}, (res: any) => {
      setLoading(false);
      if (!res?.ok) return;
      friendsLoadedRef.current = true;
      setFriends(res.friends);
      setIncoming(res.incoming);
      setBlocked(res.blocked);
      setRecentRoommates(res.recentRoommates || []);
      writeListCache("friends", { friends: res.friends, incoming: res.incoming, blocked: res.blocked, recentRoommates: res.recentRoommates || [] });
    });
  }, []);

  useEffect(() => {
    refresh();
    socket.on("friend:incoming", refresh);
    socket.on("friend:accepted", refresh);
    socket.on("friend:declined", refresh);
    socket.on("friend:cancelled", refresh);
    socket.on("friend:removed", refresh);
    socket.on("friend:handled", refresh);
    return () => {
      socket.off("friend:incoming", refresh);
      socket.off("friend:accepted", refresh);
      socket.off("friend:declined", refresh);
      socket.off("friend:cancelled", refresh);
      socket.off("friend:removed", refresh);
      socket.off("friend:handled", refresh);
    };
  }, [refresh]);

  // Onayla da Reddet gibi 4 sn "Geri Al" sansi veriyor: istek listeden
  // hemen kalkip arkadaslara eklenir, sunucuya ancak sure dolunca gider.
  function accept(fromUserId: string) {
    const target = incoming.find((f) => f.userId === fromUserId);
    if (!target) return;
    setIncoming((prev) => prev.filter((f) => f.userId !== fromUserId));
    setFriends((prev) => (prev.some((f) => f.userId === fromUserId) ? prev : [target, ...prev]));
    scheduleUndo(
      t("friends.acceptedUndoMessage", { name: target.name }),
      () => {
        setFriends((prev) => prev.filter((f) => f.userId !== fromUserId));
        setIncoming((prev) => [target, ...prev]);
      },
      () => socket.emit("friend:respond", { fromUserId, accept: true }, () => refresh())
    );
  }

  function decline(fromUserId: string) {
    const target = incoming.find((f) => f.userId === fromUserId);
    if (!target) return;
    setIncoming((prev) => prev.filter((f) => f.userId !== fromUserId));
    scheduleUndo(
      t("friends.declinedUndoMessage", { name: target.name }),
      () => setIncoming((prev) => [target, ...prev]),
      () => socket.emit("friend:respond", { fromUserId, accept: false }, () => refresh())
    );
  }

  function sendFriendRequest(toUserId: string, onSuccess?: () => void) {
    socket.emit("friend:request", { toUserId }, (res: any) => {
      if (res?.ok) {
        // Buton zaten "İptal Et"e donerek GORSEL olarak geri bildirim
        // veriyor - ustune bir de "İstek gonderildi" bilgi kutusu cikmasi
        // gereksiz/rahatsiz ediciydi (kullanicinin geri bildirimi).
        setSentRequests((prev) => new Set(prev).add(toUserId));
        onSuccess?.();
      } else {
        showAlert(t("friends.requestFailedTitle"), t("friends.requestFailedBody"));
      }
    });
  }

  // Son Zamanlarda'daki "Arkadas Ekle" / "Iptal Et" butonlari da Reddet ve
  // Onayla gibi 4 sn "Geri Al" sansi veriyor: buton hemen degisir, istek
  // sunucuya ancak sure dolunca gider.
  function sendFriendRequestWithUndo(target: { userId: string; name: string }) {
    const { userId } = target;
    const removeSent = () =>
      setSentRequests((prev) => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
    setSentRequests((prev) => new Set(prev).add(userId));
    scheduleUndo(t("friends.requestSentUndoMessage", { name: target.name }), removeSent, () =>
      socket.emit("friend:request", { toUserId: userId }, (res: any) => {
        if (!res?.ok) {
          removeSent();
          showAlert(t("friends.requestFailedTitle"), t("friends.requestFailedBody"));
        }
      })
    );
  }

  function cancelSentRequestWithUndo(target: { userId: string; name: string }) {
    const { userId } = target;
    setSentRequests((prev) => {
      const next = new Set(prev);
      next.delete(userId);
      return next;
    });
    scheduleUndo(
      t("friends.requestCancelledUndoMessage", { name: target.name }),
      () => setSentRequests((prev) => new Set(prev).add(userId)),
      () => socket.emit("friend:cancel", { toUserId: userId }, () => {})
    );
  }

  function cancelSentRequest(toUserId: string, onDone?: () => void) {
    socket.emit("friend:cancel", { toUserId }, () => {
      setSentRequests((prev) => {
        const next = new Set(prev);
        next.delete(toUserId);
        return next;
      });
      onDone?.();
    });
  }

  function unblock(userId: string) {
    showAlert(t("friends.unblockConfirmTitle"), t("friends.unblockConfirmBody"), [
      { text: t("common.no"), style: "cancel" },
      {
        text: t("common.yes"),
        onPress: () =>
          socket.emit("friend:unblock", { userId }, () => {
            setUnblockedIds((prev) => new Set(prev).add(userId));
          }),
      },
    ]);
  }


  function closeProfileCard() {
    setProfileCardTarget(null);
  }

  function openProfileFromCard(target: ProfileOptionsTarget) {
    if (!target.userId) return;
    onOpenParticipant({ userId: target.userId, name: target.name, handle: target.handle ?? undefined });
  }

  // Kart ACIK KALIRKEN (artik hicbir aksiyon otomatik kapatmiyor, bkz.
  // ProfileOptionsSheet.tsx act/actAndClose) basarili bir istekten sonra
  // dogru butonu gosterebilsin diye friendStatus'u elle guncelliyoruz.
  function patchProfileCardTarget(userId: string | null | undefined, patch: Partial<ProfileOptionsTarget>) {
    if (!userId) return;
    setProfileCardTarget((prev) => (prev && prev.userId === userId ? { ...prev, ...patch } : prev));
  }

  function sendFriendRequestFromCard(target: ProfileOptionsTarget) {
    if (!target.userId) return;
    sendFriendRequest(target.userId, () => patchProfileCardTarget(target.userId, { friendStatus: "outgoing" }));
  }

  function cancelFriendRequestFromCard(target: ProfileOptionsTarget) {
    if (!target.userId) return;
    cancelSentRequest(target.userId, () => patchProfileCardTarget(target.userId, { friendStatus: "none" }));
  }

  function blockFromCard(target: ProfileOptionsTarget) {
    if (!target.userId) return;
    socket.emit("friend:block", { userId: target.userId }, (res: any) => {
      if (res?.ok) {
        showAlert(t("discover.blockedTitle"), t("discover.blockedBody", { name: target.name }));
        refresh();
        patchProfileCardTarget(target.userId, { friendStatus: "blocked" });
      }
    });
  }

  function unblockFromCard(target: ProfileOptionsTarget) {
    if (!target.userId) return;
    socket.emit("friend:unblock", { userId: target.userId }, () => {
      refresh();
      patchProfileCardTarget(target.userId, { friendStatus: "none" });
    });
  }

  function removeFriendFromCard(target: ProfileOptionsTarget) {
    if (!target.userId) return;
    const userId = target.userId;
    const removed = friends.find((f) => f.userId === userId);
    setFriends((prev) => prev.filter((f) => f.userId !== userId));
    patchProfileCardTarget(userId, { friendStatus: "none" });
    scheduleUndo(
      t("friends.removedFriendUndoMessage", { name: target.name }),
      () => {
        setFriends((prev) => [removed ?? { userId, name: target.name, handle: target.handle ?? null, avatarUrl: target.avatarUrl ?? null }, ...prev]);
        patchProfileCardTarget(userId, { friendStatus: "friends" });
      },
      () => socket.emit("friend:remove", { userId }, () => refresh())
    );
  }

  // Arkadaslar/Son Zamanlarda satirlarindaki butonlarin HEPSI AYNI gorunumu
  // paylasiyor - UserProfileScreen.tsx'teki "Takip Et" pill'iyle AYNI
  // mavi-beyaz gradyan cerceve deseni (removeFriendPillBorder/Inner/Text),
  // sadece yazi ve onPress degisiyor.
  function renderActionPill(label: string, onPress: () => void, compact = false) {
    return (
      <TouchableOpacity
        style={styles.removeFriendPillButton}
        onPress={onPress}
        // onLongPress verilmezse basili tutup birakmak onPress'i tetikliyor;
        // bos fonksiyon basili tutmayi TUM pill butonlarinda etkisiz yapar.
        onLongPress={() => {}}
      >
        <LinearGradient colors={[ACCENT, "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.removeFriendPillBorder}>
          <View style={[styles.removeFriendPillInner, compact && styles.removeFriendPillInnerCompact]}>
            <Text style={styles.removeFriendPillText}>{upper(label, i18n.language)}</Text>
          </View>
        </LinearGradient>
      </TouchableOpacity>
    );
  }

  function selectTab(next: Tab) {
    setTab(next);
    // "Paylas" bir liste degil - arkadas/istek verisini tekrar cekmeye gerek yok.
    if (next !== "share") refresh();
  }

  function toggleSelect(userId: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  }

  // Odadaki "Davet Et" ekrani (headerSendButton): altta ne sekme cubugu ne de
  // "Davet At" butonu var - son kisinin altinda satirin kendi 12px boslugu
  // (+ iPhone'un alt ev cubugu kadar) kalsin; normalde alttaki sekme
  // cubugunun arkasinda kalmasin diye 100px.
  const insets = useSafeAreaInsets();
  const query = search.trim().toLowerCase();
  // Isimle ya da kullanici adiyla (basindaki "@" olsa da olmasa da) arar.
  const filterList = <T extends { name: string; userId: string; handle?: string | null }>(list: T[]) => {
    if (!query) return list;
    const handleQuery = query.replace(/^@/, "");
    return list.filter(
      (u) =>
        u.name.toLocaleLowerCase("tr").includes(query) ||
        u.name.toLowerCase().includes(query) ||
        (!!handleQuery && !!u.handle && u.handle.toLowerCase().includes(handleQuery)) ||
        u.userId.toLowerCase().includes(query)
    );
  };

  const visibleFriends = filterList(friends).filter((f) => !inviteMode || !excludeUserIds.includes(f.userId));
  const visibleBlocked = filterList(blocked);
  const visibleRecentRoommates = filterList(recentRoommates);
  const visibleIncoming = filterList(incoming);

  // Arama cubugu: listedeki kisilerin YANINDA tum kullanicilarda da arar
  // (supabase/migrations/0057_search_users.sql). En az 2 harf yazilinca,
  // yazmayi biraktiktan 300 ms sonra sorgulanir; eski sorgunun gec gelen
  // cevabi yenisinin ustune yazilmasin diye sira numarasi tutuluyor.
  const [globalResults, setGlobalResults] = useState<FriendUser[]>([]);
  const [globalLoading, setGlobalLoading] = useState(false);
  const globalSearchSeq = useRef(0);
  const globalTerm = query.replace(/^@/, "");
  useEffect(() => {
    const seq = ++globalSearchSeq.current;
    if (globalTerm.length < 2) {
      setGlobalResults([]);
      setGlobalLoading(false);
      return;
    }
    setGlobalLoading(true);
    const timer = setTimeout(async () => {
      const { data, error } = await supabase.rpc("search_users", { q: globalTerm });
      if (seq !== globalSearchSeq.current) return;
      setGlobalLoading(false);
      if (error || !Array.isArray(data)) {
        setGlobalResults([]);
        return;
      }
      setGlobalResults(
        data.map((u: any) => ({ userId: u.id, name: u.name || "Kullanici", handle: u.handle ?? null, avatarUrl: u.avatar_url ?? null }))
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [globalTerm]);

  // Arama sonucundaki diger kisiler (baslıksız, listenin devami gibi) - o sekmede zaten listelenen
  // kisiler, arkadaslar (Arkadaslar sekmesinde zaten var) ve davet
  // ekraninda odada olanlar tekrar gosterilmez.
  function renderGlobalResults(localIds: string[]) {
    if (globalTerm.length < 2) return null;
    const shown = globalResults.filter(
      (u) => !localIds.includes(u.userId) && !friendIds.has(u.userId) && !(effectiveInviteMode && excludeUserIds.includes(u.userId))
    );
    if (shown.length === 0) {
      if (globalLoading) return <LoadingView />;
      return localIds.length === 0 ? <Text style={styles.emptyText}>{t("friends.noSearchResults")}</Text> : null;
    }
    return (
      <View>
        {shown.map((item) => {
          const isSelected = selected.has(item.userId);
          return (
            <View key={item.userId} style={styles.row}>
              <TouchableOpacity
                style={styles.rowMain}
                onPress={() =>
                  effectiveInviteMode
                    ? toggleSelect(item.userId)
                    : onOpenParticipant({ userId: item.userId, name: item.name, handle: item.handle ?? undefined })
                }
                onLongPress={() => {}}
              >
                <Avatar name={item.name} avatarUrl={item.avatarUrl} size={48} />
                <View style={styles.rowText}>
                  <Text style={styles.rowName} numberOfLines={1}>{item.name}</Text>
                  {!!item.handle && (
                    <Text style={styles.rowHandle} numberOfLines={1}>
                      @{item.handle}
                    </Text>
                  )}
                </View>
              </TouchableOpacity>
              <View style={styles.rowActions}>
                {!effectiveInviteMode &&
                  !hideFriendActions &&
                  (sentRequests.has(item.userId)
                    ? renderActionPill(t("friends.cancelRequestShort"), () => cancelSentRequestWithUndo(item))
                    : renderActionPill(t("profileOptions.addFriend"), () => sendFriendRequestWithUndo(item)))}
                {effectiveInviteMode && (
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("select")} onPress={() => toggleSelect(item.userId)} hitSlop={8}>
                    <View style={[styles.checkbox, isSelected && (hideInviteExtras ? styles.checkboxCheckedWhite : styles.checkboxChecked)]}>
                      {isSelected && !hideInviteExtras && <Icon name="check" size={20} color="#04140D" />}
                    </View>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        })}
      </View>
    );
  }

  // "Tumu" - SADECE o an acik olan sekmedeki (Arkadaslar/Son Zamanlarda/
  // Engellendi) kisileri isaretler/kaldirir - digerindeki secimlere
  // dokunmaz, boylece farkli sekmelerden ayri ayri secilenler birikebilir.
  const currentTabIds =
    tab === "friends"
      ? visibleFriends.map((f) => f.userId)
      : tab === "recent"
      ? visibleRecentRoommates.map((f) => f.userId)
      : tab === "blocked"
      ? visibleBlocked.map((f) => f.userId)
      : [];
  const allCurrentTabSelected = currentTabIds.length > 0 && currentTabIds.every((id) => selected.has(id));

  function toggleSelectAllCurrentTab() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allCurrentTabSelected) {
        currentTabIds.forEach((id) => next.delete(id));
      } else {
        currentTabIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }

  // GroupInfoScreen'deki onay ikonuna basilinca (bkz. canCreate) - grubu
  // GERCEKTEN olusturur (server/src/group.ts create_group RPC'si), secilmisse
  // fotografi (groupAvatarUri - henuz galeriden secilmis yerel bir dosya)
  // UserProfileScreen.tsx uploadAvatar ile AYNI "avatars" storage bucket'ina
  // yukleyip URL'i kaydeder, sonra onOpenGroup ile GERCEKTEN acilan sohbete
  // yonlendirir.
  async function handleCreateGroup(name: string) {
    if (creatingGroup) return;
    setCreatingGroup(true);
    const memberIds = Array.from(selected);
    getSocket().emit("group:create", { name, memberIds }, async (res: any) => {
      if (!res?.ok || !res.group) {
        setCreatingGroup(false);
        showAlert(t("friends.createGroup"), t("dm.genericSendErrorBody"));
        return;
      }
      const group = res.group as { id: string; name: string; avatarUrl: string | null };
      let avatarUrl = group.avatarUrl;
      if (groupAvatarUri) {
        try {
          const { data: userData } = await supabase.auth.getUser();
          const userId = userData.user?.id;
          if (userId) {
            const arrayBuffer = await uriToArrayBuffer(groupAvatarUri);
            const ext = groupAvatarUri.split(".").pop()?.toLowerCase() || "jpg";
            const contentType = ext === "png" ? "image/png" : "image/jpeg";
            const path = `${userId}/group-${group.id}.${ext}`;
            const { error: uploadError } = await supabase.storage
              .from("avatars")
              .upload(path, arrayBuffer, { contentType, upsert: true });
            if (!uploadError) {
              const { data: publicUrlData } = supabase.storage.from("avatars").getPublicUrl(path);
              avatarUrl = `${publicUrlData.publicUrl}?t=${Date.now()}`;
              getSocket().emit("group:setAvatar", { groupId: group.id, avatarUrl }, () => {});
            }
          }
        } catch {
          // Fotograf yuklenemese bile grup zaten olustu - sessizce devam.
        }
      }
      setCreatingGroup(false);
      setGroupInfoVisible(false);
      setGroupPickerActive(false);
      setSelected(new Set());
      setGroupName("");
      setGroupAvatarUri("");
      onOpenGroup?.({ id: group.id, name: group.name, avatarUrl });
    });
  }

  if (groupInfoVisible) {
    const selectedMembers = friends.filter((f) => selected.has(f.userId));
    return (
      <GroupInfoScreen
        members={selectedMembers}
        groupName={groupName}
        onChangeGroupName={setGroupName}
        groupAvatarUri={groupAvatarUri}
        onChangeGroupAvatarUri={setGroupAvatarUri}
        onBack={() => setGroupInfoVisible(false)}
        onCreate={handleCreateGroup}
      />
    );
  }

  return (
    <View style={styles.screen}>
      {/* Embedded modda App.tsx'teki paylasilan AppBackground zaten arkada
          duruyor ama davet modundaki <Modal> KENDI katmaninda acildigi icin
          o paylasilan degradeyi GORMUYOR - bu yuzden ekran burada KENDI
          AppBackground'ini ciziyor (screen'in kendi backgroundColor'u
          transparent, bkz. asagisi). */}
      <AppBackground />
      {/* Embedded (Arkadaslar sekmesi) artik Discover gibi kendi logosunu/
          basligini tekrarlamiyor - ekranin en ustunu dogrudan arama cubugu
          kapliyor. Davet modunda (RoomScreen.tsx Modal icinde) hala odaya
          donus icin bir geri oku gerekiyor. */}
      {!embedded && hideInviteExtras ? (
        <View style={[styles.header, compactTop && styles.headerCompact]}>
          <TouchableOpacity
            style={styles.iconTouch}
            onPress={() => {
              // Kullanici: secim modundayken geri oku TUM ekrani kapatmak
              // yerine (WhatsApp/Telegram'daki gibi) once secimi iptal etsin.
              if (groupPickerActive) {
                setGroupPickerActive(false);
                setSelected(new Set());
              } else {
                onBack();
              }
            }}
            hitSlop={8}
          >
            <BackIcon color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={[styles.editHeaderTitle, headerFontLoaded && styles.editHeaderTitleFontLoaded]}>
            {upper(groupPickerActive ? t("friends.selectMembersTitle") : headerTitle ?? t("friends.addToCallTitle"))}
          </Text>
          {headerSendButton && selected.size > 0 ? (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("send")}
              style={styles.iconTouch}
              onPress={() => onSendInvites?.(Array.from(selected))}
              hitSlop={8}
            >
              <Send size={22} color="#FFFFFF" />
            </TouchableOpacity>
          ) : (
            <View style={styles.iconTouch} />
          )}
        </View>
      ) : (
        !embedded && (
          <View style={[styles.header, compactTop && styles.headerCompact]}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.back")} style={styles.iconTouch} onPress={onBack} hitSlop={8}>
              <BackIcon color={TEXT} />
            </TouchableOpacity>
          </View>
        )
      )}

      {/* Arama cubugu artik Discover ekranindaki beyazdan maviye gecen
          degrade "halka" + dolgu degradesiyle AYNI gorunuyor (bkz.
          DiscoverScreen.tsx searchBarBorder/searchBar). */}
      <View style={[styles.searchRow, embedded && styles.searchRowEmbedded]}>
        <LinearGradient colors={["#FFFFFF", "#38BDF8"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.searchBarBorder}>
          <LinearGradient colors={["#0c1a28", "#13293f", "#1b3752"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.searchBar}>
            <Icon name="search" size={16} color="#FFFFFF" />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder={t("friends.searchPlaceholder")}
              placeholderTextColor="rgba(186,214,235,0.45)"
            />
          </LinearGradient>
        </LinearGradient>
        {inviteMode && !hideInviteExtras && tab !== "share" && (
          <TouchableOpacity
            style={[styles.selectAllButton, allCurrentTabSelected && styles.selectAllButtonActive]}
            onPress={toggleSelectAllCurrentTab}
            hitSlop={8}
          >
            <Text style={[styles.selectAllText, allCurrentTabSelected && styles.selectAllTextActive]}>{t("friends.selectAll")}</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Arama cubugunun altindaki sekme cubugu - MediaPickerSheet.tsx'teki
          (platform secim ekrani "Oluştur" grid'i) playlistTabBar ile AYNI
          desen: aktif ikon tam parlak, pasif ikon sonuk, alti tam genislikte
          beyazdan maviye gecen ince bir degrade cizgiyle ayriliyor. Davet
          modunda (RoomScreen.tsx) bu cubuk yerine asagidaki yuzen hap kalmaya
          devam ediyor (Arkadaslar/Son Zamanlarda/Paylas + "Tumunu sec"). */}
      {/* hideInviteExtras modunda (VoiceCallScreen "Arama Ekle") altta yuzen
          hap yerine - normal Arkadaslar ekraniyla (asagidaki) BIREBIR AYNI
          cubuk tekrar kullaniliyor. */}
      {(!inviteMode || hideInviteExtras) && (
        <>
          <View style={styles.tabIconBar}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("friendsTab")}
              style={[styles.tabIconBtn, { transform: [{ translateX: 40 }] }]}
              onPress={() => selectTab("friends")}
              hitSlop={8}
            >
              <View style={{ opacity: tab === "friends" ? 1 : 0.35 }}>
                {/* Icon.tsx'teki "people" (ParticipantsIcon) FARKLI bir cizim -
                    burada alttaki Arkadaslar sekme ikonuyla (TabGlowIcon.tsx
                    "Friends", lucide Users) BIREBIR AYNI gorunmesi icin
                    dogrudan lucide'in Users ikonu kullaniliyor. */}
                <Users size={24} color="#FFFFFF" strokeWidth={1.8} />
              </View>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("recentTab")} style={styles.tabIconBtn} onPress={() => selectTab("recent")} hitSlop={8}>
              <View style={{ opacity: tab === "recent" ? 1 : 0.35 }}>
                {/* Icon.tsx'teki "clock" (CustomIcons ClockIcon) FARKLI bir
                    cizim - yanindaki Users ikonuyla (lucide) AYNI cizgi
                    stilinde kalsin diye dogrudan lucide'in Clock ikonu
                    kullaniliyor. */}
                <Clock size={24} color="#FFFFFF" strokeWidth={1.8} />
              </View>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("requestsTab")}
              style={[styles.tabIconBtn, { transform: [{ translateX: -40 }] }]}
              onPress={() => selectTab("requests")}
              hitSlop={8}
            >
              <View style={{ opacity: tab === "requests" ? 1 : 0.35 }}>
                {/* Icon.tsx'teki "bell" (heroicons BellIcon) FARKLI bir cizim -
                    yanindaki Users/Clock ile AYNI cizgi stilinde kalsin diye
                    dogrudan lucide'in Bell ikonu kullaniliyor. Kirmizi sayi
                    rozeti kullanicinin istegiyle KALDIRILDI. */}
                {/* lucide'nin Bell cizimi 24x24 kutuyu Clock/Users'tan daha
                    dolu kullaniyor - ayni "size" degerinde gozle GORULUR
                    sekilde daha buyuk duruyordu, bu yuzden burada biraz
                    kucultulerek digerleriyle gorsel agirligi esitleniyor. */}
                {/* Bekleyen arkadaslik istegi varsa (incoming dolu) zil ICI
                    DOLU gorunsun diye lucide'in "fill" prop'u devreye giriyor
                    - normalde "none" olan dolgu, varsa stroke ile ayni beyaza
                    boyaniyor. */}
                <Bell size={20} color="#FFFFFF" fill={incoming.length > 0 ? "#FFFFFF" : "none"} strokeWidth={1.8} />
              </View>
            </TouchableOpacity>
          </View>
          <LinearGradient
            colors={["#FFFFFF", "#38BDF8"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.tabIconDivider}
          />
        </>
      )}

      {tab === "friends" && (
        <FlatList
          data={visibleFriends}
          keyExtractor={(f) => f.userId}
          contentContainerStyle={[styles.listContent, headerSendButton && { paddingBottom: insets.bottom }]}
          ListHeaderComponent={
            includeGroups ? (
              <>
                {pickGroups
                  .filter((g) => !query || g.name.toLowerCase().includes(query))
                  .map((g) => {
                    const id = `group:${g.groupId}`;
                    const isSelected = selected.has(id);
                    return (
                      <TouchableOpacity key={id} style={styles.row} onPress={() => toggleSelect(id)}>
                        <Avatar name={g.name} avatarUrl={g.avatarUrl} size={48} />
                        <View style={styles.rowText}>
                          <Text style={styles.rowName} numberOfLines={1}>{g.name}</Text>
                          <Text style={styles.rowHandle} numberOfLines={1}>{t("friends.groupLabel")}</Text>
                        </View>
                        <View style={[styles.checkbox, isSelected && (hideInviteExtras ? styles.checkboxCheckedWhite : styles.checkboxChecked)]}>
                          {isSelected && !hideInviteExtras && <Icon name="check" size={20} color="#04140D" />}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
              </>
            ) : allowCreateGroup && !groupPickerActive ? (
              <TouchableOpacity style={styles.row} onPress={() => setGroupPickerActive(true)}>
                <View style={styles.createGroupIconWrap}>
                  <UserGroup size={24} color="#FFFFFF" strokeWidth={1.8} />
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.rowName}>{t("friends.createGroup")}</Text>
                </View>
              </TouchableOpacity>
            ) : undefined
          }
          ListEmptyComponent={loading ? <LoadingView /> : globalTerm.length >= 2 || (includeGroups && pickGroups.length > 0) ? undefined : <Text style={styles.emptyText}>{t("friends.noFriendsYet")}</Text>}
          ListFooterComponent={renderGlobalResults(visibleFriends.map((f) => f.userId)) ?? undefined}
          renderItem={({ item }) => {
            const isSelected = selected.has(item.userId);
            return (
              <TouchableOpacity
                style={styles.row}
                onPress={() =>
                  effectiveInviteMode
                    ? toggleSelect(item.userId)
                    : onOpenParticipant({ userId: item.userId, name: item.name, handle: item.handle ?? undefined })
                }
                // Basili tutmak bilerek HICBIR SEY yapmiyor - onLongPress hic
                // verilmezse parmak kalkinca normal "bas" (onPress) gibi
                // calisip profili aciyordu.
                onLongPress={() => {}}
              >
                <Avatar name={item.name} avatarUrl={item.avatarUrl} size={48} isFriend />
                <View style={styles.rowText}>
                  <Text style={styles.rowName} numberOfLines={1}>{item.name}</Text>
                  {!!item.handle && (
                    <Text style={styles.rowHandle} numberOfLines={1}>
                      @{item.handle}
                    </Text>
                  )}
                </View>
                {!effectiveInviteMode && !hideFriendActions && renderActionPill(t("profileOptions.removeFriend"), () => removeFriendFromCard(item))}
                {effectiveInviteMode && (
                  <View style={[styles.checkbox, isSelected && (hideInviteExtras ? styles.checkboxCheckedWhite : styles.checkboxChecked)]}>
                    {isSelected && !hideInviteExtras && <Icon name="check" size={20} color="#04140D" />}
                  </View>
                )}
              </TouchableOpacity>
            );
          }}
        />
      )}

      {tab === "recent" && (
        <FlatList
          data={visibleRecentRoommates}
          keyExtractor={(f) => f.userId}
          contentContainerStyle={[styles.listContent, headerSendButton && { paddingBottom: insets.bottom }]}
          ListEmptyComponent={
            loading ? <LoadingView /> : globalTerm.length >= 2 ? undefined : <Text style={styles.emptyText}>{t("friends.noRecentRoommates")}</Text>
          }
          ListFooterComponent={renderGlobalResults(visibleRecentRoommates.map((f) => f.userId)) ?? undefined}
          renderItem={({ item }) => {
            const isSelected = selected.has(item.userId);
            return (
              <View style={styles.row}>
                <TouchableOpacity
                  style={styles.rowMain}
                  onPress={() =>
                    effectiveInviteMode
                      ? toggleSelect(item.userId)
                      : onOpenParticipant({ userId: item.userId, name: item.name, handle: item.handle ?? undefined })
                  }
                  onLongPress={() => {}}
                >
                  <Avatar name={item.name} avatarUrl={item.avatarUrl} size={48} isFriend={friendIds.has(item.userId)} />
                  <View style={styles.rowText}>
                    <Text style={styles.rowName} numberOfLines={1}>{item.name}</Text>
                    {!!item.handle && (
                      <Text style={styles.rowHandle} numberOfLines={1}>
                        @{item.handle}
                      </Text>
                    )}
                  </View>
                </TouchableOpacity>
                <View style={styles.rowActions}>
                  {/* Eskiden burada HER ZAMAN "istek at" ikonu gosteriliyordu,
                      kisi zaten arkadasimiz olsa bile - artik Arkadaslar
                      sekmesindeki AYNI pill butonu, duruma gore (zaten
                      arkadas / istek gonderilmis / hic istek yok) UC FARKLI
                      metinle gosteriliyor. */}
                  {/* Davet/kisi secme ekranlarinda (inviteMode) sadece secme
                      yuvarlagi gorunur - istek at/arkadasi sil butonu orada
                      anlamsiz (Arkadaslar sekmesindeki gibi). */}
                  {!effectiveInviteMode &&
                    (friendIds.has(item.userId)
                      ? renderActionPill(t("profileOptions.removeFriend"), () => removeFriendFromCard(item))
                      : sentRequests.has(item.userId)
                      ? renderActionPill(t("friends.cancelRequestShort"), () => cancelSentRequestWithUndo(item))
                      : renderActionPill(t("profileOptions.addFriend"), () => sendFriendRequestWithUndo(item)))}
                  {effectiveInviteMode && (
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("select")} onPress={() => toggleSelect(item.userId)} hitSlop={8}>
                      <View style={[styles.checkbox, isSelected && (hideInviteExtras ? styles.checkboxCheckedWhite : styles.checkboxChecked)]}>
                        {isSelected && !hideInviteExtras && <Icon name="check" size={20} color="#04140D" />}
                      </View>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          }}
        />
      )}

      {/* "Istekler" artik ayri bir sayfa/Modal acmiyor - tipki Arkadaslar/Son
          Zamanlarda gibi AYNI ekranin icinde, zile basinca gecilen bir
          sekme. Satir gorunumu Arkadaslar sekmesiyle AYNI (Avatar+isim+
          kullanici adi), sadece sag tarafta DM yerine kabul/reddet var. */}
      {tab === "requests" && (
        <FlatList
          data={visibleIncoming}
          keyExtractor={(f) => f.userId}
          contentContainerStyle={[styles.listContent, headerSendButton && { paddingBottom: insets.bottom }]}
          ListEmptyComponent={loading ? <LoadingView /> : globalTerm.length >= 2 ? undefined : <Text style={styles.emptyText}>{t("friends.noPendingRequests")}</Text>}
          ListFooterComponent={renderGlobalResults(visibleIncoming.map((f) => f.userId)) ?? undefined}
          renderItem={({ item }) => {
            const isSelected = selected.has(item.userId);
            return (
            <View style={styles.row}>
              <TouchableOpacity
                style={styles.rowMain}
                onPress={() =>
                  effectiveInviteMode
                    ? toggleSelect(item.userId)
                    : onOpenParticipant({ userId: item.userId, name: item.name, handle: item.handle ?? undefined })
                }
                onLongPress={() => {}}
              >
                <Avatar name={item.name} avatarUrl={item.avatarUrl} size={48} />
                <View style={styles.rowText}>
                  <Text style={styles.rowName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  {!!item.handle && (
                    <Text style={styles.rowHandle} numberOfLines={1}>
                      @{item.handle}
                    </Text>
                  )}
                </View>
              </TouchableOpacity>
              <View style={styles.requestActions}>
                {/* Eskiden KUCUK, ciplak X/tik ikonlariydi - artik Arkadaslar/
                    Son Zamanlarda'daki AYNI gradyan pill buton (renderActionPill),
                    kullanicinin "son izlenenlerdeki buton tarzıyla aynı olsun"
                    istegi. Iki genis pill yan yana oldugu icin isim/kullanici
                    adi alani daralmisti - numberOfLines ile taskiyor/sarmiyor,
                    tasarsa "..." ile kesiliyor. */}
                {/* Davet/kisi secme ekranlarinda (inviteMode) reddet/onayla
                    yerine sadece secme yuvarlagi - istek gonderen kisi de
                    odaya davet edilebilsin. */}
                {effectiveInviteMode ? (
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("select")} onPress={() => toggleSelect(item.userId)} hitSlop={8}>
                    <View style={[styles.checkbox, isSelected && (hideInviteExtras ? styles.checkboxCheckedWhite : styles.checkboxChecked)]}>
                      {isSelected && !hideInviteExtras && <Icon name="check" size={20} color="#04140D" />}
                    </View>
                  </TouchableOpacity>
                ) : (
                  <>
                    {renderActionPill(t("friends.declineRequest"), () => decline(item.userId), true)}
                    {renderActionPill(t("friends.acceptRequest"), () => accept(item.userId), true)}
                  </>
                )}
              </View>
            </View>
            );
          }}
        />
      )}

      {tab === "blocked" && (
        <FlatList
          data={visibleBlocked}
          keyExtractor={(f) => f.userId}
          contentContainerStyle={[styles.listContent, headerSendButton && { paddingBottom: insets.bottom }]}
          ListEmptyComponent={loading ? <LoadingView /> : <Text style={styles.emptyText}>{t("friends.noBlocked")}</Text>}
          renderItem={({ item }) => {
            const isSelected = selected.has(item.userId);
            return (
              <View style={styles.row}>
                <Avatar name={item.name} avatarUrl={item.avatarUrl} size={48} />
                <View style={styles.rowText}>
                  <Text style={styles.rowName} numberOfLines={1}>{item.name}</Text>
                  {!!item.handle && <Text style={styles.rowHandle} numberOfLines={1}>@{item.handle}</Text>}
                </View>
                {inviteMode ? (
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("select")} onPress={() => toggleSelect(item.userId)} hitSlop={8}>
                    <View style={[styles.checkbox, isSelected && (hideInviteExtras ? styles.checkboxCheckedWhite : styles.checkboxChecked)]}>
                      {isSelected && !hideInviteExtras && <Icon name="check" size={20} color="#04140D" />}
                    </View>
                  </TouchableOpacity>
                ) : sentRequests.has(item.userId) ? (
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("cancelRequest")} onPress={() => cancelSentRequest(item.userId)} hitSlop={8}>
                    <Icon name="hourglass" size={22} color={MUTED} />
                  </TouchableOpacity>
                ) : unblockedIds.has(item.userId) ? (
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("addFriend")} onPress={() => sendFriendRequest(item.userId)} hitSlop={8}>
                    <Icon name="personAdd" size={26} color="#FFFFFF" />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("unblock")} onPress={() => unblock(item.userId)} hitSlop={8}>
                    <Icon name="block" size={26} color={MUTED} />
                  </TouchableOpacity>
                )}
              </View>
            );
          }}
        />
      )}

      {tab === "share" && !!roomCode && !!roomTitle && <ShareRoomContent roomCode={roomCode} roomTitle={roomTitle} />}

      {effectiveInviteMode && selected.size > 0 && !headerSendButton && (
        <View style={[styles.inviteBar, hideInviteExtras && styles.inviteBarLower]}>
          {hideInviteExtras ? (
            // ProfileScreen.tsx'teki "Çıkış Yap" butonuyla AYNI: disarida
            // beyazdan maviye gecen degrade kenarlik, icinde siyah dolgulu
            // buton (kullanicinin istegi).
            <LinearGradient
              colors={["#FFFFFF", "#38BDF8"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.inviteGradientBorder}
            >
              <TouchableOpacity
                style={styles.inviteButtonDark}
                onPress={() => (groupPickerActive ? setGroupInfoVisible(true) : onSendInvites?.(Array.from(selected)))}
              >
                <Text style={styles.inviteButtonDarkText}>
                  {upper(
                    groupPickerActive
                      ? t("friends.groupNextButton", { count: selected.size })
                      : confirmButtonLabel
                      ? confirmButtonLabel(selected.size)
                      : t("friends.sendInvites", { count: selected.size })
                  )}
                </Text>
              </TouchableOpacity>
            </LinearGradient>
          ) : (
            <TouchableOpacity style={styles.inviteButton} onPress={() => onSendInvites?.(Array.from(selected))}>
              <Text style={styles.inviteButtonText}>
                {confirmButtonLabel ? confirmButtonLabel(selected.size) : t("friends.sendInvites", { count: selected.size })}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Normal "Arkadaşlar" ekranında (davet modu disinda) Son Zamanlarda/
          Engellendi'ye gecisi saglayan yuzen hap sekme cubugu kullanicinin
          istegiyle KALDIRILDI - ekran artik hep "Arkadaslar" listesini
          gosterir. Davet modunda (RoomScreen.tsx katilimci davet akisi)
          Son Zamanlarda/Paylas sekmeleri hala gerekli oldugu icin orada
          aynen duruyor. */}
      {inviteMode && !hideInviteExtras && (
        <View style={styles.tabBarWrap}>
          <View style={styles.tabBar}>
            <TouchableOpacity style={styles.tabItem} onPress={() => selectTab("friends")}>
              <Icon name="people" size={24} color={tab === "friends" ? TEXT : MUTED} />
              <Text style={[styles.tabLabel, tab === "friends" && styles.tabLabelActive]}>{t("friends.tabFriends")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.tabItem} onPress={() => selectTab("recent")}>
              <Icon name="clock" size={24} color={tab === "recent" ? TEXT : MUTED} />
              <Text style={[styles.tabLabel, tab === "recent" && styles.tabLabelActive]}>{t("friends.tabRecent")}</Text>
            </TouchableOpacity>
            {/* Engellenen birine zaten davet atilamadigi icin bu slotta
                oda linkini/uygulamalari gosteren bir sekme var - digerleri
                gibi (bkz. ShareRoomContent.tsx, AYRI bir ekran ACMAZ). */}
            <TouchableOpacity style={styles.tabItem} onPress={() => selectTab("share")}>
              <Icon name="shareBox" size={24} color={tab === "share" ? TEXT : MUTED} />
              <Text style={[styles.tabLabel, tab === "share" && styles.tabLabelActive]}>{t("friends.tabShare")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <ProfileOptionsSheet
        visible={!!profileCardTarget}
        target={profileCardTarget}
        isHost={false}
        canModerateTarget={false}
        onClose={closeProfileCard}
        onOpenProfile={openProfileFromCard}
        onSendFriendRequest={sendFriendRequestFromCard}
        onCancelFriendRequest={cancelFriendRequestFromCard}
        onBlock={blockFromCard}
        onUnblock={unblockFromCard}
        onRemoveFriend={removeFriendFromCard}
      />

      {/* "Arkadaşı Sil"/"Reddet" sonrasi gorunen Geri Al kutusu - alt sekme
          cubugunun (bu ekranin KENDI alt sinirinin, react-navigation Tab
          Navigator'da sekme cubugunu ICERMEDIGI icin) 20px ustunde, profildeki
          "..." menusuyle (visibilityMenu, #15202B) AYNI renkte. */}
      {undoBanner && (
        <SwipeableUndoBanner
          key={undoBanner.id}
          message={undoBanner.message}
          undoLabel={t("friends.undo")}
          onUndo={undoBanner.onUndo}
          onDismiss={dismissUndo}
        />
      )}
    </View>
  );
}

// Geri Al kutusu - saga kaydirinca kapanir. Yeterince kaydirilmazsa
// (80px'ten az ve hizli bir firlatma degilse) yerine geri yaylanir.
function SwipeableUndoBanner({
  message,
  undoLabel,
  onUndo,
  onDismiss,
}: {
  message: string;
  undoLabel: string;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  const translateX = useRef(new Animated.Value(0)).current;
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  const pan = useRef(
    PanResponder.create({
      // Sadece belirgin YATAY kaydirmada devreye girer; "Geri Al"a dokunmak
      // normal sekilde calismaya devam eder.
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      // Parmak yazinin/ikonun ustunden baslasa da kaydirmayi kutu yakalasin.
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_, g) => translateX.setValue(Math.max(0, g.dx)),
      onPanResponderRelease: (_, g) => {
        if (g.dx > 80 || g.vx > 0.5) {
          Animated.timing(translateX, { toValue: 500, duration: 180, useNativeDriver: true }).start(() => dismissRef.current());
        } else {
          Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
        }
      },
      onPanResponderTerminate: () => Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start(),
    })
  ).current;
  const opacity = translateX.interpolate({ inputRange: [0, 250], outputRange: [1, 0], extrapolate: "clamp" });

  return (
    <Animated.View style={[styles.undoBanner, { transform: [{ translateX }], opacity }]} {...pan.panHandlers}>
      {/* Kullanicinin gonderdigi referans gorselden cikarilmis ikon
          (bkz. CustomIcons.tsx UndoArrowIcon) - mesajin hemen solunda. */}
      <Icon name="undoArrow" size={18} color={TEXT} />
      <Text style={styles.undoBannerText} numberOfLines={1}>
        {message}
      </Text>
      <TouchableOpacity onPress={onUndo} hitSlop={8}>
        <Text style={styles.undoBannerAction}>{undoLabel}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "transparent" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: st(50),
    paddingBottom: 12,
  },
  headerCompact: { paddingTop: 4, paddingBottom: 6 },
  iconTouch: { width: 38, height: 38, justifyContent: "center", alignItems: "center" },
  editHeaderTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "800", letterSpacing: 0.3, marginTop: 1 },
  editHeaderTitleFontLoaded: { fontFamily: "BebasNeue_400Regular", fontWeight: "400", fontSize: 22, letterSpacing: 1.4 },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 10,
  },
  // Embedded (Arkadaslar sekmesi) - ustte geri oku/baslik olmadigi icin
  // DiscoverScreen.tsx'teki searchBarBorder ile AYNI ust bosluk.
  searchRowEmbedded: { marginTop: st(50) },
  // DiscoverScreen.tsx searchBarBorder/searchBar ile BIREBIR AYNI gorunum -
  // beyazdan maviye gecen ince bir degrade "halka", icinde koyu lacivert
  // tonlarina gecen bir dolgu degradesi.
  searchBarBorder: {
    flex: 1,
    borderRadius: 27,
    padding: 2,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    height: 48,
    borderRadius: 26,
    paddingHorizontal: 18,
    gap: 10,
  },
  // Web onizlemesindeki varsayilan odak cercevesini (beyaz kare) kapatiyor -
  // gercek Android/iOS'ta zaten yok, sadece tarayici davranisi.
  // "includeFontPadding: false" - Android'in native TextInput'u varsayilan
  // olarak fazladan dikey bosluk ekleyip kutuyu gercek cihazda web/iOS'a
  // gore belirgin sekilde daha "uzun" gosteriyordu.
  searchInput: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 15,
    paddingVertical: 0,
    includeFontPadding: false,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  // Davet modunda zil yerine - o an acik sekmedeki herkesi tek seferde
  // isaretler/kaldirir (bkz. toggleSelectAllCurrentTab).
  selectAllButton: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 21,
    backgroundColor: "#141210",
    alignItems: "center",
    justifyContent: "center",
  },
  selectAllButtonActive: { backgroundColor: ACCENT },
  selectAllText: { color: TEXT, fontSize: 13, fontWeight: "700" },
  selectAllTextActive: { color: "#04140D" },
  // MediaPickerSheet.tsx playlistTabBar/playlistTabBtn/playlistTabDivider ile
  // AYNI desen - aktif/pasif ikon opakligi + alti tam genislikte ince bir
  // degrade cizgi.
  tabIconBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 6,
    paddingBottom: 10,
  },
  tabIconBtn: { padding: 6 },
  tabIconDivider: { height: 1 },
  // Ust sekme cizgisiyle ilk kisinin avatari arasinda 12px bosluk - sadece
  // satirin kendi ust boslugu (row.paddingVertical), ek bosluk yok.
  listContent: { paddingHorizontal: 16, paddingBottom: 100 },
  emptyText: { color: MUTED, textAlign: "center", marginTop: 60, fontSize: 14 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
  },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  // "Yeni Grup Oluştur" satirinin ikonu - Avatar (48px daire) ile AYNI
  // boyutta. Kullanici: "buton rengi ataç ikonuna basınca açılan kutudaki
  // butonların rengi olsa" - DMScreen.tsx'teki attachIconWrap ile AYNI
  // "rgba(14,165,233,0.12)" saydamligi, O EKRANIN KENDI koyu lacivert
  // ("#15202B") zemininin USTUNDE farkli bir ton olarak goruntuleniyor
  // (saydamlik, arkasindaki renge gore degisir). Bu ekranda ARKA PLAN FARKLI
  // oldugu icin AYNI saydam deger GORSEL OLARAK FARKLI cikiyor - bu yuzden
  // saydamlik yerine, attachIconWrap'in #15202B uzerinde GERCEKTEN nasil
  // goruntulendigini (piksel olcumu) SABIT bir renge donduruluyor, boylece
  // arka plandan BAGIMSIZ, HER ZAMAN ayni gorunuyor.
  createGroupIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#14303F",
    alignItems: "center",
    justifyContent: "center",
  },
  rowText: { flex: 1 },
  rowName: { color: TEXT, fontSize: 14, fontWeight: "700" },
  rowHandle: { color: MUTED, fontSize: 12, fontWeight: "500", lineHeight: 16, marginTop: 2 },
  // UserProfileScreen.tsx'teki "Takip Et" pill'iyle (pillGradientBorder/
  // pillInner) AYNI mavi-beyaz gradyan cerceve deseni - satira sigsin diye
  // kucultulmus olcekte.
  removeFriendPillButton: { flexShrink: 0 },
  removeFriendPillBorder: { borderRadius: 19, padding: 2 },
  // minWidth - "Arkadaşı sil"in KENDI dogal genisligine (~124px) sabitlendi
  // ki bu buton BUYUMESIN, kisa "İstek at" (~93px) ona uzansin. "İsteği
  // iptal et" (~135px) bundan dogal olarak biraz daha genis kalabiliyor -
  // bu minWidth UST SINIR degil, SADECE kisa metinleri yukari esitliyor.
  removeFriendPillInner: {
    borderRadius: 17,
    paddingVertical: 9,
    paddingHorizontal: 16,
    minWidth: 124,
    alignItems: "center",
    backgroundColor: "#141210",
  },
  // Istekler sekmesinde Reddet+Onayla YAN YANA iki genis pill, isim/kullanici
  // adi alanini sikistiriyordu - bu ikili icin minWidth kendi kisa
  // metinlerine (~90px) gore dusuruldu (kullanicinin "genisligini dusurelim"
  // istegi).
  removeFriendPillInnerCompact: { minWidth: 70, paddingHorizontal: 10 },
  removeFriendPillText: { color: TEXT, fontSize: 12, fontWeight: "800", letterSpacing: 0.3 },
  requestActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  tabBarWrap: { position: "absolute", bottom: 34, left: 0, right: 0, alignItems: "center" },
  tabBar: {
    flexDirection: "row",
    backgroundColor: "rgba(20,18,16,0.95)",
    borderRadius: 30,
    paddingVertical: 8,
    paddingHorizontal: 6,
    gap: 4,
  },
  tabItem: { alignItems: "center", paddingHorizontal: 14, gap: 3 },
  tabLabel: { color: MUTED, fontSize: 10, fontWeight: "600" },
  tabLabelActive: { color: TEXT },
  // Son Zamanlarda satirinda arkadaslik istegi butonu + (davet modunda)
  // onay kutusu yan yana - istek butonu HER ZAMAN solda.
  rowActions: { flexDirection: "row", alignItems: "center", gap: 14 },
  // Davet modu (inviteMode) - satirin saginda isaretlenebilen onay kutusu
  // ve secim yapilinca beliren alt bar (bkz. RoomScreen.tsx onInvite).
  checkbox: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: MUTED,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: { backgroundColor: ACCENT, borderColor: ACCENT },
  checkboxCheckedWhite: { backgroundColor: "#FFFFFF", borderColor: "#FFFFFF" },
  // Alt sekme cubugunun (tabBarWrap, bottom:34) HEMEN USTUNDE yuzer -
  // sekmeler her zaman gorunur kalsin diye (bkz. kullanicinin "son
  // zamanlarda/engellenenler kismi yok" duzeltmesi).
  inviteBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 104,
    alignItems: "center",
  },
  // hideInviteExtras modunda altta yuzen hap (tabBarWrap) olmadigi icin
  // bottom:104'un biraktigi bosluk gereksiz - buton ekranin altina yaklasir.
  inviteBarLower: { bottom: 24 },
  // tabBar'daki (asagidaki) yuzen hap/pill sekliyle AYNI, sadece daha kucuk.
  inviteButton: {
    backgroundColor: ACCENT,
    borderRadius: 24,
    paddingVertical: 11,
    paddingHorizontal: 28,
    alignItems: "center",
  },
  inviteButtonText: { color: "#04140D", fontSize: 14, fontWeight: "700" },
  inviteGradientBorder: { alignSelf: "stretch", marginHorizontal: 18, borderRadius: 10, padding: 2 },
  inviteButtonDark: {
    backgroundColor: "#000000",
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center",
  },
  inviteButtonDarkText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800", letterSpacing: 0.2 },
  // UserProfileScreen.tsx'teki visibilityMenu (profildeki "..." menusu) ile
  // AYNI renk (#15202B) - kullanicinin "profildeki 3 noktaya basinca acilan
  // kutunun renginde olsun" istegi.
  undoBanner: {
    position: "absolute",
    bottom: 20,
    left: 16,
    right: 16,
    backgroundColor: "#15202B",
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    zIndex: 30,
  },
  undoBannerText: { flex: 1, color: TEXT, fontSize: 13, fontWeight: "600" },
  undoBannerAction: { color: ACCENT, fontSize: 13, fontWeight: "800", marginTop: 1 },
});

// Iletme ekranindan gelen secimi kisilere ve gruplara ayirir.
export function splitForwardTargets(ids: string[]): { userIds: string[]; groupIds: string[] } {
  return {
    userIds: ids.filter((id) => !id.startsWith("group:")),
    groupIds: ids.filter((id) => id.startsWith("group:")).map((id) => id.slice(6)),
  };
}

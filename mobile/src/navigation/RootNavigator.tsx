import { readMyPrivateColumn } from "../utils/privateSettings";
import i18n from "../i18n";
import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { Linking, Modal } from "react-native";
import {
  DarkTheme,
  NavigationContainer,
  NavigatorScreenParams,
  RouteProp,
  createNavigationContainerRef,
  useNavigation,
  useRoute,
  useIsFocused,
} from "@react-navigation/native";
import { createNativeStackNavigator, NativeStackNavigationProp } from "@react-navigation/native-stack";
import { createBottomTabNavigator, BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { CompositeNavigationProp } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { showAlert } from "../components/CustomAlert";
import { supabase } from "../services/supabase";
import { uriToArrayBuffer } from "../utils/uriToArrayBuffer";
import { isProfileComplete } from "../utils/profileRequirements";
import DiscoverScreen from "../screens/DiscoverScreen";
import FriendsScreen from "../screens/FriendsScreen";
import CreateRoomScreen from "../screens/CreateRoomScreen";
import ProfileScreen from "../screens/ProfileScreen";
import PremiumScreen from "../screens/PremiumScreen";
import PrivacyScreen from "../screens/PrivacyScreen";
import PrivacySettingsScreen from "../screens/PrivacySettingsScreen";
import RoomDefaultsScreen from "../screens/RoomDefaultsScreen";
import AppearanceScreen from "../screens/AppearanceScreen";
import PlatformAccountsScreen from "../screens/PlatformAccountsScreen";
import GuideScreen from "../screens/GuideScreen";
import { navAnimation, useAppearanceVersion } from "../utils/appearance";
import TermsScreen from "../screens/TermsScreen";
import NotificationSettingsScreen from "../screens/NotificationSettingsScreen";
import BlockedUsersScreen from "../screens/BlockedUsersScreen";
import AdminReportsScreen from "../screens/AdminReportsScreen";
import StatsScreen from "../screens/StatsScreen";
import BackgroundInfoScreen from "../screens/BackgroundInfoScreen";
import UserProfileScreen from "../screens/UserProfileScreen";
import DMScreen, { DMPeer, DmInfoOpenParams } from "../screens/DMScreen";
import GroupChatScreen, { GroupPeer } from "../screens/GroupChatScreen";
import GroupInfoScreen from "../screens/GroupInfoScreen";
import { GroupDetail } from "../services/socket";
import DMListScreen from "../screens/DMListScreen";
import DmInfoScreen from "../screens/DmInfoScreen";
import CallEndedScreen from "../screens/CallEndedScreen";
import VoiceCallScreen from "../screens/VoiceCallScreen";
import VideoCallScreen, { type GroupParticipant } from "../screens/VideoCallScreen";
import RoomPreviewScreen from "../screens/RoomPreviewScreen";
import RoomScreen from "../screens/RoomScreen";
import TabBar from "./TabBar";
import { getSocket, PublicRoomSummary, RoomState } from "../services/socket";
import { useCallEngineContext } from "../contexts/CallEngineContext";

type PeerParam = { userId: string; name: string; handle?: string };

// "Oluştur" sekmesi platform seçme ızgarasından bir platform ekranına
// (youtube/weburl/vb.) geçince alt sekme çubuğunun gizlenmesi için (bkz.
// MainTabsRoute tabBar prop'u, CreateRoute) - kullanici: "platform seçme
// ekranında altbar görünsün ama platform ekranında gözükmesin". Sadece bu
// ikisi arasinda paylasildigi icin RootNavigator.tsx'in disina cikarilmadi.
const TabBarHiddenContext = createContext<{ hidden: boolean; setHidden: (hidden: boolean) => void }>({
  hidden: false,
  setHidden: () => {},
});

/** Alt sekme cubugundaki 5 sekme (bkz. TabBar.tsx, kullanicinin onayladigi
 * "Varyant B" - tabbar_compare.html): Kesif/Arkadaslar/Olustur/Profil/Ayarlar.
 * Hepsi TEK bir MainTabs ekrani olarak disaridaki Stack'e gomulu - Room gibi
 * "derinlemesine" ekranlar acilinca (asagidaki RootStackParamList) alt bar
 * DOGAL olarak kayboluyor (MainTabs'in sibling'i, tab navigator'in disinda). */
export type MainTabsParamList = {
  Discover: undefined;
  Friends: undefined;
  Create: undefined;
  Profile: undefined;
  // Eskiden uygulama ayarlarini (ProfileScreen) acardi - artik DM listesini
  // aciyor (bkz. DMsRoute); ayarlar artik Stack'teki "AppSettings" ekrani
  // (profildeki carktan erisiliyor, bkz. MyProfileRoute onOpenSettings).
  DMs: undefined;
};

export type RootStackParamList = {
  // Tab.Navigator'in DISINDAKI ekranlar buradan MainTabs'a DONERKEN hangi
  // sekmeye gidilecegini de belirtebilsin diye sadece "undefined" degil,
  // MainTabsParamList'in kendi (opsiyonel) parametreleri kabul ediliyor.
  MainTabs: NavigatorScreenParams<MainTabsParamList>;
  // Uygulama ayarlari (ProfileScreen) - ARTIK bir sekme degil, sadece
  // UserProfileScreen'deki banner carkindan buraya push ediliyor (bkz.
  // AppSettingsRoute, MyProfileRoute onOpenSettings). ProfileScreen'in
  // KENDISI hic degismedi - sadece erisim yolu degisti.
  AppSettings: undefined;
  Premium: undefined;
  // Privacy = Gizlilik Politikasi METNI; PrivacySettings = gizlilik
  // AYARLARI sayfasi (bkz. PrivacySettingsScreen.tsx); Terms = Hizmet Kosullari.
  Privacy: undefined;
  PrivacySettings: undefined;
  RoomDefaults: undefined;
  Appearance: undefined;
  PlatformAccounts: undefined;
  Guide: undefined;
  Terms: undefined;
  Notifications: undefined;
  Blocked: undefined;
  Stats: undefined;
  AdminReports: undefined;
  BackgroundInfo: undefined;
  // Baska birinin profilini goruntülemek icin (own:false + peer) - kendi
  // profilimiz artik MainTabs icindeki "Profile" sekmesi (bkz. MyProfileRoute).
  UserProfile: { own: boolean; peer?: PeerParam };
  DM: { peer: DMPeer };
  DmInfo: { peer: DMPeer } & DmInfoOpenParams;
  GroupChat: { group: GroupPeer };
  GroupInfo: { group: GroupDetail; onSearchInChat?: () => void; onStartCall?: () => void; muted?: boolean; onSetMuted?: (next: boolean) => void };
  // additionalMemberIds: SADECE grup sohbetinden baslatilan aramalarda dolu -
  // ilk uyeyle (peer) normal 1'e 1 arama kurulur kurulmaz, kalanlar sirayla
  // "Arama Ekle" (addToCall) ile ayni aramaya eklenir (bkz. GroupChatRoute/
  // useRealCallWiring).
  VoiceCall: { peer: DMPeer; peerAvatarUrl: string | null; additionalMemberIds?: string[] };
  // VoiceCall'daki "Paylaş" butonundan - ekran paylasimi SADECE burada
  // gercek oldugu icin (bkz. VoiceCallScreen.tsx onSwitchToVideo yorumu)
  // kullanici onayladiktan sonra VoiceCall'dan BURAYA replace ediliyor.
  // startWithVideoOff: SADECE grup sohbetinden baslatilan SESLI aramalarda
  // true - VoiceCallScreen'de grup icin bir izgara (grid) OLMADIGI icin
  // (bkz. GroupChatRoute) grup aramalari (sesli de olsa) HER ZAMAN buraya
  // (VideoCall/GroupCallGrid, kamerasi kapali baslayarak) yonlendirilir.
  // Verilmezse (digerleri - 1'e 1 goruntulu arama, "Paylaş" ile buraya
  // gecis, "Arama Ekle" ile buyuyen aramalar) eskisi gibi kamera ACIK baslar.
  VideoCall: { peer: DMPeer; peerAvatarUrl: string | null; additionalMemberIds?: string[]; startWithVideoOff?: boolean };
  RoomPreview: { room: PublicRoomSummary };
  Room: { room: RoomState };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

// Gelen arama kabul edildiginde (bkz. CallEngineProvider.tsx) herhangi bir
// ekrandan VoiceCall/VideoCall'a GECIS yapabilmek icin - normal
// useNavigation() hook'u SADECE bir ekran bileseni icinden calisir, ama
// gelen arama bildirimi navigasyon agacinin DISINDA (App.tsx'teki provider)
// gosteriliyor.
export const navigationRef = createNavigationContainerRef<RootStackParamList>();

// CallEngineContext.tsx (bu Navigator'in DISINDA, App.tsx'te onu saran
// Provider) kucultulmus arama banner'ini bazi ekranlarda (orn. "Oda" -
// zaten kendi arama/katilimci arayuzu oldugu icin banner orada gereksiz/
// kafa karistirici) GIZLEYEBILMESI icin gecerli route adini disari acan
// basit bir modul-seviyesi yayinci - o Context NavigationContainer'in
// ICINDE olmadigindan normal bir navigasyon hook'u kullanamiyor.
type RouteNameListener = (name: string | undefined) => void;
const routeNameListeners = new Set<RouteNameListener>();
export function subscribeCurrentRouteName(listener: RouteNameListener): () => void {
  routeNameListeners.add(listener);
  if (navigationRef.isReady()) listener(navigationRef.getCurrentRoute()?.name);
  return () => {
    routeNameListeners.delete(listener);
  };
}
function notifyRouteNameListeners() {
  const name = navigationRef.isReady() ? navigationRef.getCurrentRoute()?.name : undefined;
  routeNameListeners.forEach((listener) => listener(name));
}

const Tab = createBottomTabNavigator<MainTabsParamList>();
type Nav = NativeStackNavigationProp<RootStackParamList>;
// Tab icine gomulu ekranlarin navigasyonu: HEM kendi sekmeleri arasinda
// (navigate ile, otomatik "yukari" da calisir) HEM DE disaridaki Stack'te
// (ozellikle .reset() icin - .reset() navigate'in aksine disariya KENDILIGINDEN
// TASMAZ, bu yuzden .getParent<Nav>() ile disariya elle erisiliyor).
type TabNav<T extends keyof MainTabsParamList> = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabsParamList, T>,
  Nav
>;

// NavigationContainer'a hic tema verilmezse react-navigation'in KENDI
// varsayilan (acik/beyaz) temasi uygulanir - ekranlarin contentStyle'i
// seffaf olsa bile NavigationContainer'in KENDI kok arka plani App.tsx'teki
// paylasilan AppBackground'in (koyu degrade) ONUNE beyaz bir katman olarak
// biner. DarkTheme tabanli, arka plani da seffaf yapilmis bir tema ile bu
// onleniyor.
const navTheme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: "transparent" } };

function enterRoom(navigation: Nav, room: RoomState) {
  // Oda, nereden acilirsa acilsin HEP alt-bar sekmelerinin uzerine biner ve
  // cikinca HEP o an acik olan sekmeye doner - stack'i [MainTabs, Room]
  // olarak sifirliyoruz (eski "Discover" yerine artik "MainTabs").
  navigation.reset({ index: 1, routes: [{ name: "MainTabs" }, { name: "Room", params: { room } }] });
}

function DiscoverRoute() {
  const navigation = useNavigation<TabNav<"Discover">>();

  // Paylasilan oda linkine ("luna://room/KOD") tiklanip uygulama acilinca -
  // soguk baslangicta (getInitialURL) ve uygulama zaten acikken (addEventListener
  // "url") ayni sekilde calisir. Kod gecerliyse odaya otomatik katilir (bkz.
  // ShareRoomScreen.tsx'teki link, DiscoverScreen.tsx joinByCode ile AYNI
  // "room:join" cagrisi).
  useEffect(() => {
    function handleDeepLink(url: string) {
      // Paylasilan profil linki ("luna://profile/HANDLE", bkz.
      // ShareProfileContent.tsx) - kullanici adindan profili bulup acar.
      const profileMatch = url.match(/profile\/([A-Za-z0-9._]+)/);
      if (profileMatch) {
        openProfileByHandle(profileMatch[1]);
        return;
      }
      const match = url.match(/room\/([A-Za-z0-9]+)/);
      if (!match) return;
      const code = match[1].toUpperCase();
      getSocket().emit("room:join", { code }, (res: any) => {
        if (res.ok) {
          const parent = navigation.getParent<Nav>();
          if (parent) enterRoom(parent, res.room);
        } else {
          showAlert(i18n.t("viewer.joinFailedTitle"), res?.error || i18n.t("viewer.linkInvalid"));
        }
      });
    }
    async function openProfileByHandle(rawHandle: string) {
      const { data } = await supabase.from("profiles").select("id,name,handle").eq("handle", rawHandle.toLowerCase()).maybeSingle();
      if (!data) {
        showAlert(i18n.t("viewer.profileNotFoundTitle"), i18n.t("viewer.linkInvalid"));
        return;
      }
      const { data: auth } = await supabase.auth.getUser();
      if (auth.user?.id === data.id) {
        navigation.navigate("Profile");
        return;
      }
      navigation.getParent<Nav>()?.navigate("UserProfile", {
        own: false,
        peer: { userId: data.id, name: data.name || "", handle: data.handle || undefined },
      });
    }
    Linking.getInitialURL().then((url) => {
      if (url) handleDeepLink(url);
    });
    const subscription = Linking.addEventListener("url", ({ url }) => handleDeepLink(url));
    return () => subscription.remove();
  }, [navigation]);

  return (
    <DiscoverScreen
      onJoinRoom={(room) => {
        const parent = navigation.getParent<Nav>();
        if (parent) enterRoom(parent, room);
      }}
      onOpenParticipant={(peer) => navigation.navigate("UserProfile", { own: false, peer })}
      onOpenRoomPreview={(room) => navigation.navigate("RoomPreview", { room })}
    />
  );
}

function FriendsRoute() {
  const navigation = useNavigation<TabNav<"Friends">>();
  return (
    <FriendsScreen
      embedded
      onBack={() => {}}
      onOpenDM={(peer) => navigation.navigate("DM", { peer })}
      onOpenParticipant={(peer) => navigation.navigate("UserProfile", { own: false, peer })}
    />
  );
}

function CreateRoute() {
  const navigation = useNavigation<TabNav<"Create">>();
  const { setHidden } = useContext(TabBarHiddenContext);
  return (
    <CreateRoomScreen
      onRoomCreated={(room) => {
        const parent = navigation.getParent<Nav>();
        if (parent) enterRoom(parent, room);
      }}
      onPlatformScreenChange={setHidden}
    />
  );
}

function MyProfileRoute() {
  const navigation = useNavigation<TabNav<"Profile">>();
  return (
    <UserProfileScreen
      own
      onOpenDM={(peer) => navigation.navigate("DM", { peer })}
      onOpenRoomPreview={(room) => navigation.navigate("RoomPreview", { room })}
      onOpenRoom={(room) => {
        const parent = navigation.getParent<Nav>();
        if (parent) enterRoom(parent, room);
      }}
      onOpenSettings={() => {
        const parent = navigation.getParent<Nav>();
        if (parent) parent.navigate("AppSettings");
      }}
    />
  );
}

function DMsRoute() {
  const navigation = useNavigation<TabNav<"DMs">>();
  return (
    <DMListScreen
      onOpenDM={(peer) => navigation.navigate("DM", { peer })}
      onOpenGroup={(group) => navigation.navigate("GroupChat", { group })}
    />
  );
}

// ProfileScreen'in KENDISI degismedi, SADECE buraya nasil gelindigi degisti -
// eskiden bir Tab.Screen'di (alt bardaki "..." sekmesi), artik Stack'te
// UserProfileScreen'deki carktan push edilen bagimsiz bir ekran (bkz.
// MyProfileRoute onOpenSettings). "onOpenUserProfile" de artik Tab yerine
// Stack nav'i kullanip dogrudan Profil sekmesine gidiyor.
function AppSettingsRoute() {
  const navigation = useNavigation<Nav>();
  return (
    <ProfileScreen
      onOpenUserProfile={() => navigation.navigate("MainTabs", { screen: "Profile" })}
      onOpenPremium={() => navigation.navigate("Premium")}
      onOpenPrivacy={() => navigation.navigate("PrivacySettings")}
      onBack={() => navigation.goBack()}
      onOpenRoomDefaults={() => navigation.navigate("RoomDefaults")}
      onOpenAppearance={() => navigation.navigate("Appearance")}
      onOpenPlatformAccounts={() => navigation.navigate("PlatformAccounts")}
      onOpenGuide={() => navigation.navigate("Guide")}
      onOpenPrivacyPolicy={() => navigation.navigate("Privacy")}
      onOpenTerms={() => navigation.navigate("Terms")}
      onOpenNotifications={() => navigation.navigate("Notifications")}
      onOpenStats={() => navigation.navigate("Stats")}
      onOpenAdminReports={() => navigation.navigate("AdminReports")}
      onOpenBackgroundInfo={() => navigation.navigate("BackgroundInfo")}
    />
  );
}

function MainTabsRoute() {
  const [tabBarHidden, setTabBarHidden] = useState(false);
  // Isim/kullanici adi/dogum tarihi eksikse (ilk giris) uygulama Kesif
  // yerine Profil sekmesiyle aciliyor - UserProfileScreen orada Profili
  // Duzenle sayfasini kapatilamaz sekilde aciyor. Kontrol bitene kadar
  // (en fazla 4 sn) sekmeler cizilmiyor ki once Kesif gorunup sonra
  // Profil'e ziplamasin; hata olursa normal sekilde Kesif'le aciliyor.
  const [initialTab, setInitialTab] = useState<"Discover" | "Profile" | null>(null);
  useEffect(() => {
    let done = false;
    const finish = (tab: "Discover" | "Profile") => {
      if (done) return;
      done = true;
      setInitialTab(tab);
    };
    const timer = setTimeout(() => finish("Discover"), 4000);
    (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        const userId = data.user?.id;
        if (!userId) return finish("Discover");
        const { data: profile, error } = await supabase
          .from("profiles")
          .select("name,handle")
          .eq("id", userId)
          .maybeSingle();
        if (error) return finish("Discover");
        // Dogum gunu ozel bir alan - sahibi ayri (guvenli) yoldan okur.
        const birthdayRes = await readMyPrivateColumn(userId, "birthday");
        if (birthdayRes.error) return finish("Discover");
        const birthday = (birthdayRes.data?.birthday as string | null) ?? null;
        finish(isProfileComplete(profile ? { ...profile, birthday } : null) ? "Discover" : "Profile");
      } catch {
        finish("Discover");
      }
    })();
    return () => clearTimeout(timer);
  }, []);
  if (!initialTab) return null;
  return (
    <TabBarHiddenContext.Provider value={{ hidden: tabBarHidden, setHidden: setTabBarHidden }}>
      <Tab.Navigator
        tabBar={(props) => {
          // "Oluştur" sekmesindeki platform ekraninda (youtube/weburl/vb.)
          // gizlenen altbar, BASKA bir sekmeye gecilince (odaktaki sekme
          // artik "Create" DEGILSE) tabBarHidden hala true olsa bile tekrar
          // gorunmeli - MediaPickerSheet'in "mode"u sekme degisince
          // SIFIRLANMIYOR (ekran mount'lu kaliyor), bu yuzden burada ayrica
          // odaktaki sekmenin GERCEKTEN "Create" oldugu kontrol ediliyor.
          const activeTab = props.state.routes[props.state.index].name;
          if (tabBarHidden && activeTab === "Create") return null;
          return <TabBar {...props} />;
        }}
        screenOptions={{ headerShown: false }}
        // Sekme SIRASI (gorsel) degisti ama uygulama acilinca HALA Kesif'le
        // baslamasi gerekiyor - initialRouteName olmadan ilk <Tab.Screen>
        // (artik "Profile") varsayilan olurdu.
        initialRouteName={initialTab}
      >
        <Tab.Screen name="Profile" component={MyProfileRoute} />
        <Tab.Screen name="Discover" component={DiscoverRoute} />
        <Tab.Screen name="Create" component={CreateRoute} />
        <Tab.Screen name="DMs" component={DMsRoute} />
        <Tab.Screen name="Friends" component={FriendsRoute} />
      </Tab.Navigator>
    </TabBarHiddenContext.Provider>
  );
}

function PremiumRoute() {
  const navigation = useNavigation<Nav>();
  return <PremiumScreen onClose={() => navigation.goBack()} />;
}

function PrivacyRoute() {
  const navigation = useNavigation<Nav>();
  return <PrivacyScreen onBack={() => navigation.goBack()} />;
}

function PlatformAccountsRoute() {
  const navigation = useNavigation<Nav>();
  return <PlatformAccountsScreen onBack={() => navigation.goBack()} />;
}

function AppearanceRoute() {
  const navigation = useNavigation<Nav>();
  return <AppearanceScreen onBack={() => navigation.goBack()} />;
}

function RoomDefaultsRoute() {
  const navigation = useNavigation<Nav>();
  return <RoomDefaultsScreen onBack={() => navigation.goBack()} />;
}

function PrivacySettingsRoute() {
  const navigation = useNavigation<Nav>();
  return (
    <PrivacySettingsScreen
      onBack={() => navigation.goBack()}
      onOpenBlocked={() => navigation.navigate("Blocked")}
      onOpenPrivacyPolicy={() => navigation.navigate("Privacy")}
      onOpenTerms={() => navigation.navigate("Terms")}
    />
  );
}

function GuideRoute() {
  const navigation = useNavigation<Nav>();
  return <GuideScreen onBack={() => navigation.goBack()} />;
}

function TermsRoute() {
  const navigation = useNavigation<Nav>();
  return <TermsScreen onBack={() => navigation.goBack()} />;
}

function NotificationsRoute() {
  const navigation = useNavigation<Nav>();
  return <NotificationSettingsScreen onBack={() => navigation.goBack()} />;
}

function BlockedRoute() {
  const navigation = useNavigation<Nav>();
  return <BlockedUsersScreen onBack={() => navigation.goBack()} />;
}

function AdminReportsRoute() {
  const navigation = useNavigation<Nav>();
  return <AdminReportsScreen onBack={() => navigation.goBack()} />;
}

function StatsRoute() {
  const navigation = useNavigation<Nav>();
  return <StatsScreen onBack={() => navigation.goBack()} />;
}

function BackgroundInfoRoute() {
  return <BackgroundInfoScreen />;
}

function UserProfileRoute() {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<RouteProp<RootStackParamList, "UserProfile">>();
  return (
    <UserProfileScreen
      own={params.own}
      peer={params.peer}
      onBack={() => navigation.goBack()}
      onOpenDM={(peer) => navigation.navigate("DM", { peer })}
      onOpenRoomPreview={(room) => navigation.navigate("RoomPreview", { room })}
      onOpenRoom={(room) => enterRoom(navigation, room)}
    />
  );
}

function DMRoute() {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<RouteProp<RootStackParamList, "DM">>();
  return (
    <DMScreen
      peer={params.peer}
      onBack={() => navigation.goBack()}
      onOpenInfo={(info) => navigation.navigate("DmInfo", { peer: params.peer, ...info })}
      onStartVoiceCall={(peerAvatarUrl) => navigation.navigate("VoiceCall", { peer: params.peer, peerAvatarUrl })}
      onStartVideoCall={(peerAvatarUrl) => navigation.navigate("VideoCall", { peer: params.peer, peerAvatarUrl })}
    />
  );
}

function DmInfoRoute() {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<RouteProp<RootStackParamList, "DmInfo">>();
  return (
    <DmInfoScreen
      peer={params.peer}
      peerAvatarUrl={params.peerAvatarUrl}
      muted={params.muted}
      mediaMessages={params.mediaMessages}
      fileMessages={params.fileMessages}
      onShowInChat={params.onShowInChat}
      onToggleMute={params.onToggleMute}
      onBack={() => navigation.goBack()}
      onBlocked={() => navigation.popToTop()}
      onOpenParticipant={(peer) => navigation.navigate("UserProfile", { own: false, peer })}
      onStartVoiceCall={(peer) => navigation.navigate("VoiceCall", { peer, peerAvatarUrl: params.peerAvatarUrl })}
    />
  );
}

function GroupChatRoute() {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<RouteProp<RootStackParamList, "GroupChat">>();
  return (
    <GroupChatScreen
      group={params.group}
      onBack={() => navigation.goBack()}
      onOpenInfo={(detail, actions) =>
        navigation.navigate("GroupInfo", { group: detail, onSearchInChat: actions.openSearch, onStartCall: actions.startCall, muted: actions.muted, onSetMuted: actions.setMuted })
      }
      onStartVoiceCall={(members) => {
        const [first, ...rest] = members;
        // VoiceCall DEGIL - VoiceCallScreen'de grup icin bir izgara (grid)
        // yok, bu yuzden grup aramalari (sesli de olsa) HER ZAMAN
        // VideoCall'a (GroupCallGrid, startWithVideoOff ile kamerasi kapali
        // baslayarak) yonlendirilir - bkz. RootStackParamList'teki
        // startWithVideoOff aciklamasi.
        navigation.navigate("VideoCall", {
          peer: { userId: first.userId, name: first.name },
          peerAvatarUrl: first.avatarUrl,
          additionalMemberIds: rest.map((m) => m.userId),
          startWithVideoOff: true,
        });
      }}
    />
  );
}

function GroupInfoRoute() {
  const { t } = useTranslation();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<RouteProp<RootStackParamList, "GroupInfo">>();
  const [groupMuted, setGroupMuted] = useState(!!params.muted);
  // Kullanici: "sağ üste basınca kaydetme butonu ekleyelim ismi yada ppyi
  // değiştirince kaydedebilmemiz için" - FriendsScreen.tsx handleCreateGroup
  // ile AYNI "once sunucuya RPC, foto degistiyse AYNI avatars bucket'ina
  // yukle" deseni, ama burada OLUSTURMA degil DUZENLEME (sadece kurucu -
  // rename_group/set_group_avatar RPC'leri zaten created_by disinda
  // sessizce hicbir sey degistirmiyor).
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [groupName, setGroupName] = useState(params.group.name);
  const [groupAvatarUri, setGroupAvatarUri] = useState(params.group.avatarUrl ?? "");
  const [savedName, setSavedName] = useState(params.group.name);
  const [savedAvatarUri, setSavedAvatarUri] = useState(params.group.avatarUrl ?? "");
  const [saving, setSaving] = useState(false);
  // Kullanici: "Üç noktaya basınca kurucu neler görmeli ... Hepsini yapalım"
  // - promote/demote/cikarma params.group'un ICINDEKI snapshot'i degil,
  // AYRI bir state: basarili bir aksiyondan sonra listeyi burada
  // GUNCELLEYEBILELIM diye (bkz. asagidaki handleSetMemberAdmin/
  // handleRemoveMember).
  const [members, setMembers] = useState(params.group.members);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setMyUserId(data.user?.id ?? null));
  }, []);

  const isCreator = !!myUserId && myUserId === params.group.creatorId;
  const canManageMembers = isCreator || !!members.find((m) => m.userId === myUserId)?.isAdmin;
  const dirty = groupName.trim() !== savedName.trim() || groupAvatarUri !== savedAvatarUri;

  function handleSetMemberAdmin(member: { userId: string }, admin: boolean) {
    getSocket().emit("group:setMemberAdmin", { groupId: params.group.id, userId: member.userId, isAdmin: admin }, (res: any) => {
      if (res?.ok) {
        setMembers((prev) => prev.map((m) => (m.userId === member.userId ? { ...m, isAdmin: admin } : m)));
      } else {
        showAlert(t("friends.groupInfoTitle"), t("dm.genericSendErrorBody"));
      }
    });
  }

  function handleRemoveMember(member: { userId: string }) {
    getSocket().emit("group:removeMember", { groupId: params.group.id, userId: member.userId }, (res: any) => {
      if (res?.ok) {
        setMembers((prev) => prev.filter((m) => m.userId !== member.userId));
      } else {
        showAlert(t("friends.groupInfoTitle"), t("dm.genericSendErrorBody"));
      }
    });
  }

  // "Gruptan Çık": onay -> sunucu (kuruculuk gerekirse devredilir, bkz.
  // 0068 leave_group) -> sohbet listesine donulur.
  function handleLeaveGroup() {
    showAlert(t("chat.leaveConfirmTitle"), isCreator && members.length > 1 ? t("chat.leaveConfirmBodyCreator") : t("chat.leaveConfirmBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("chat.leaveAction"),
        style: "destructive",
        onPress: () => {
          getSocket().emit("group:leave", { groupId: params.group.id }, (res: any) => {
            if (res?.ok) navigation.popToTop();
            else showAlert(t("friends.groupInfoTitle"), t("dm.genericSendErrorBody"));
          });
        },
      },
    ]);
  }

  // "Üye Ekle": arkadas secme ekrani (zaten uye olanlar haric) -> sunucu.
  const [addMembersVisible, setAddMembersVisible] = useState(false);
  function handleOpenAddMembers() {
    if (!canManageMembers) {
      showAlert(t("friends.addMember"), t("chat.addMembersOnlyAdmins"));
      return;
    }
    setAddMembersVisible(true);
  }
  function handleAddMembers(userIds: string[]) {
    if (userIds.length === 0) return;
    getSocket().emit("group:addMembers", { groupId: params.group.id, userIds }, (res: any) => {
      setAddMembersVisible(false);
      if (!res?.ok) {
        showAlert(t("friends.addMember"), t("dm.genericSendErrorBody"));
        return;
      }
      if (Array.isArray(res.members)) setMembers(res.members);
      if (!res.added) showAlert(t("friends.addMember"), t("chat.addMembersNone"));
    });
  }

  function handleOpenProfile(member: { userId: string; name: string; handle: string | null }) {
    navigation.navigate("UserProfile", { own: false, peer: { userId: member.userId, name: member.name, handle: member.handle ?? undefined } });
  }

  function handleOpenDM(member: { userId: string; name: string; handle: string | null }) {
    navigation.navigate("DM", { peer: { userId: member.userId, name: member.name, handle: member.handle ?? undefined } });
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    try {
      if (groupName.trim() !== savedName.trim()) {
        const ok = await new Promise<boolean>((resolve) =>
          getSocket().emit("group:rename", { groupId: params.group.id, name: groupName.trim() }, (res: any) => resolve(!!res?.ok))
        );
        if (!ok) {
          showAlert(t("friends.groupInfoTitle"), t("dm.genericSendErrorBody"));
          setSaving(false);
          return;
        }
        setSavedName(groupName.trim());
      }
      if (groupAvatarUri !== savedAvatarUri && groupAvatarUri) {
        const { data: userData } = await supabase.auth.getUser();
        const userId = userData.user?.id;
        if (userId) {
          const arrayBuffer = await uriToArrayBuffer(groupAvatarUri);
          const ext = groupAvatarUri.split(".").pop()?.toLowerCase() || "jpg";
          const contentType = ext === "png" ? "image/png" : "image/jpeg";
          const path = `${userId}/group-${params.group.id}.${ext}`;
          const { error: uploadError } = await supabase.storage.from("avatars").upload(path, arrayBuffer, { contentType, upsert: true });
          if (!uploadError) {
            const { data: publicUrlData } = supabase.storage.from("avatars").getPublicUrl(path);
            const avatarUrl = `${publicUrlData.publicUrl}?t=${Date.now()}`;
            const ok = await new Promise<boolean>((resolve) =>
              getSocket().emit("group:setAvatar", { groupId: params.group.id, avatarUrl }, (res: any) => resolve(!!res?.ok))
            );
            if (ok) {
              setGroupAvatarUri(avatarUrl);
              setSavedAvatarUri(avatarUrl);
            }
          }
        }
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
    <GroupInfoScreen
      readOnly
      onLeaveGroup={handleLeaveGroup}
      onAddMembers={handleOpenAddMembers}
      onSearchInChat={
        params.onSearchInChat
          ? () => {
              navigation.goBack();
              params.onSearchInChat?.();
            }
          : undefined
      }
      onStartGroupCall={params.onStartCall}
      muted={groupMuted}
      onToggleMute={params.onSetMuted ? () => { const next = !groupMuted; setGroupMuted(next); params.onSetMuted?.(next); } : undefined}
      members={members}
      groupName={groupName}
      onChangeGroupName={setGroupName}
      groupAvatarUri={groupAvatarUri}
      onChangeGroupAvatarUri={setGroupAvatarUri}
      onBack={() => navigation.goBack()}
      creatorId={params.group.creatorId}
      onSave={isCreator ? handleSave : undefined}
      dirty={dirty}
      saving={saving}
      myUserId={myUserId ?? undefined}
      canManageMembers={canManageMembers}
      onOpenProfile={handleOpenProfile}
      onOpenDM={handleOpenDM}
      onSetMemberAdmin={handleSetMemberAdmin}
      onRemoveMember={handleRemoveMember}
    />
      <Modal visible={addMembersVisible} animationType="slide" onRequestClose={() => setAddMembersVisible(false)} statusBarTranslucent>
        <FriendsScreen
          onBack={() => setAddMembersVisible(false)}
          onOpenDM={() => {}}
          onOpenParticipant={() => {}}
          inviteMode
          hideInviteExtras
          excludeUserIds={members.map((m) => m.userId)}
          headerTitle={t("friends.addMember")}
          confirmButtonLabel={(count) => t("chat.addMembersConfirm", { count })}
          onSendInvites={handleAddMembers}
        />
      </Modal>
    </>
  );
}

// Gelen/giden GERCEK arama durumunu (useCallEngineContext) VoiceCall/
// VideoCall rotalarina baglayan ortak mantik - ikisi de AYNI sekilde
// davranir, sadece isVideo degeri ve render edilen ekran farkli.
function useRealCallWiring(peerUserId: string, isVideo: boolean, additionalMemberIds?: string[]) {
  const navigation = useNavigation<Nav>();
  const engine = useCallEngineContext();
  const startedRef = useRef(false);
  const everActiveRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    // phase "idle" ise bu ekran GELEN (zaten kabul edilmis) degil, GIDEN
    // yeni bir arama olarak acildi (bkz. DMScreen/DmInfoScreen) - davet
    // simdi gonderiliyor. Gelen aramada CallEngineContext.tsx zaten
    // acceptCall()'i navigasyondan ONCE cagirdigi icin phase burada "idle"
    // olmaz, tekrar davet gondermeyiz.
    if (engine.phase === "idle") {
      engine.startCall(peerUserId, isVideo, !!additionalMemberIds?.length).then((ok) => {
        // Grup sohbetinden baslatilan aramalarda (bkz. GroupChatRoute) ilk
        // uyeyle (peerUserId) baglanti kurulur kurulmaz kalanlar "Arama
        // Ekle" ile AYNI yontemle (engine.addToCall) sirayla eklenir -
        // aramayi baslatan taraf sunucuda zaten "accepted" sayildigi icin
        // (bkz. calls.ts startCall) bu hemen calisir, kimsenin kabul etmesini
        // BEKLEMEZ.
        if (ok) additionalMemberIds?.forEach((id) => engine.addToCall(id));
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (engine.phase !== "idle") everActiveRef.current = true;
    else if (everActiveRef.current && navigation.isFocused()) navigation.goBack();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine.phase]);

  function endCall() {
    engine.endCall();
    navigation.goBack();
  }

  return { engine, endCall };
}

// Giden arama baglanamadan bittiyse (cevap yok / reddedildi / mesgul) arama
// ekraninin yerinde bu ekran gosterilir (bkz. CallEndedScreen.tsx). Faz
// "idle" olunca useRealCallWiring ekrani kendiliginden kapatir.
function CallEndedForRoute({ peer, peerAvatarUrl }: { peer: DMPeer; peerAvatarUrl: string | null }) {
  const navigation = useNavigation<Nav>();
  const engine = useCallEngineContext();
  const outcome = engine.outcome;
  if (!outcome) return null;
  return (
    <CallEndedScreen
      peer={peer}
      peerAvatarUrl={peerAvatarUrl}
      kind={outcome.kind}
      isVideo={outcome.isVideo}
      onCancel={engine.dismissOutcome}
      onMessage={() => {
        // Zaten o kisinin sohbetinden gelindiyse geri donmek yeterli;
        // degilse arama ekraninin yerine sohbet acilir.
        const state = navigation.getState();
        const prev = state.routes[state.index - 1];
        const fromSameChat = prev?.name === "DM" && (prev.params as any)?.peer?.userId === peer.userId;
        if (!fromSameChat) navigation.replace("DM", { peer });
        engine.dismissOutcome();
      }}
      onCallAgain={() => void engine.startCall(outcome.peerUserId, outcome.isVideo)}
    />
  );
}

// "Arama Ekle" - zaten gercek bir aramadayken (bkz. engine.addToCall) yeni
// bir kisi davet etmek icin FriendsScreen'in davet modunu bir Modal icinde
// acar - __DevHarness.tsx'teki AYNI deseni kullanir, sadece secilen kisiyi
// GERCEKTEN (call:group-add ile) ekler.
function useAddCallModal(engine: ReturnType<typeof useCallEngineContext>, myUserId: string | null, peerUserId: string) {
  const [visible, setVisible] = useState(false);
  const excludeIds = [peerUserId, ...engine.participants.map((p) => p.userId), ...(myUserId ? [myUserId] : [])];
  const modal = (
    <Modal visible={visible} animationType="slide" onRequestClose={() => setVisible(false)} statusBarTranslucent>
      <FriendsScreen
        onBack={() => setVisible(false)}
        onOpenDM={() => {}}
        onOpenParticipant={() => {}}
        inviteMode
        hideInviteExtras
        excludeUserIds={excludeIds}
        onSendInvites={(userIds) => {
          userIds.forEach((id) => engine.addToCall(id));
          setVisible(false);
        }}
      />
    </Modal>
  );
  return { onAddCall: () => setVisible(true), modal };
}

function VoiceCallRoute() {
  const { params } = useRoute<RouteProp<RootStackParamList, "VoiceCall">>();
  const navigation = useNavigation<Nav>();
  const { engine, endCall } = useRealCallWiring(params.peer.userId, false, params.additionalMemberIds);
  const { onAddCall, modal } = useAddCallModal(engine, null, params.peer.userId);
  // Birden fazla kisi gercekten aramaya katildiysa (bkz. "Arama Ekle")
  // VideoCallScreen'in grup moduna (GroupCallGrid) gecilir - sesli aramada
  // boyle bir grid yok, bu yuzden GERCEKTEN goruntulu aramaya da geciliyor
  // (katilimcilarin birbirini GORMESI icin zaten video acik olmasi gerekir).
  useEffect(() => {
    if (engine.participants.length > 1) {
      navigation.replace("VideoCall", { peer: params.peer, peerAvatarUrl: params.peerAvatarUrl });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine.participants.length]);
  // Arama GORUNTULUYE donustu (ben kamerayi actim ya da karsi taraf acti):
  // iki tarafta da goruntulu arama ekranina gecilir. Karsi taraf actiysa
  // benim kameram kapali baslar, istersem ben de acarim.
  useEffect(() => {
    if (engine.isVideoCall) {
      navigation.replace("VideoCall", { peer: params.peer, peerAvatarUrl: params.peerAvatarUrl, startWithVideoOff: !engine.cameraEnabled });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine.isVideoCall]);
  if (engine.phase === "ended" && engine.outcome) return <CallEndedForRoute peer={params.peer} peerAvatarUrl={params.peerAvatarUrl} />;
  return (
    <>
      <VoiceCallScreen
        peer={params.peer}
        peerAvatarUrl={params.peerAvatarUrl}
        onEnd={endCall}
        onMinimize={() => {
          // GERCEK arama/baglanti kesilmez (motor RootNavigator'in disinda,
          // bkz. CallEngineContext.tsx) - sadece bu ekran yiginindan kalkar,
          // yerine kucultulmus banner gelir.
          engine.setCallMinimized(true);
          navigation.goBack();
        }}
        onSwitchToVideo={() => navigation.replace("VideoCall", { peer: params.peer, peerAvatarUrl: params.peerAvatarUrl })}
        onAddCall={onAddCall}
        realCall={engine}
      />
      {modal}
    </>
  );
}

function VideoCallRoute() {
  const { params } = useRoute<RouteProp<RootStackParamList, "VideoCall">>();
  const navigation = useNavigation<Nav>();
  const { engine, endCall } = useRealCallWiring(params.peer.userId, !params.startWithVideoOff, params.additionalMemberIds);
  const { onAddCall, modal } = useAddCallModal(engine, null, params.peer.userId);
  // 1'den fazla katilimci varsa (bkz. "Arama Ekle") GroupCallGrid'e gecmek
  // icin VideoCallScreen'e GERCEK katilimci listesini veriyoruz. isGroupCall
  // true ise (bkz. useCallEngine.ts) HENUZ KIMSE katilmamis olsa bile (bos
  // dizi) izgaraya geciliyor - "calarken sadece ben, katilan tek tek
  // eklensin" davranisi boyle saglanir (bkz. VideoCallScreen.tsx'teki
  // "participants !== undefined" kontrolu).
  const groupParticipants: GroupParticipant[] | undefined =
    engine.isGroupCall || engine.participants.length > 1
      ? engine.participants.map((p) => ({ userId: p.userId, name: p.name, avatarUrl: p.avatarUrl }))
      : undefined;
  if (engine.phase === "ended" && engine.outcome) return <CallEndedForRoute peer={params.peer} peerAvatarUrl={params.peerAvatarUrl} />;
  return (
    <>
      <VideoCallScreen
        peer={params.peer}
        peerAvatarUrl={params.peerAvatarUrl}
        onEnd={endCall}
        onMinimize={() => {
          engine.setCallMinimized(true);
          navigation.goBack();
        }}
        onAddCall={onAddCall}
        participants={groupParticipants}
        realCall={engine}
      />
      {modal}
    </>
  );
}

function RoomPreviewRoute() {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<RouteProp<RootStackParamList, "RoomPreview">>();
  const { t } = useTranslation();
  // Kapaga hizlica iki kez basilinca odaya IKI katilma istegi gitmesin -
  // istek surerken (ve basariyla odaya girilince) sonraki basislar yok sayilir.
  const joiningRef = useRef(false);
  function joinRoomFromPreview() {
    if (joiningRef.current) return;
    joiningRef.current = true;
    // "name" gonderilmiyor - sunucu zaten identify olmus GERCEK kullanicinin
    // adini biliyor (myName), bunu client'in tekrar hesaplayip "Misafir" ile
    // EZMESINE gerek yok (eskiden tum katilimcilar yanlislikla "Misafir"
    // gorunuyordu, bkz. DiscoverScreen.tsx joinByCode ayni duzeltme).
    getSocket()
      .timeout(8000)
      .emit("room:join", { code: params.room.code }, (err: any, res: any) => {
        if (!err && res?.ok) return enterRoom(navigation, res.room);
        joiningRef.current = false;
        if (err) return showAlert(t("common.connectionIssueTitle"), t("common.connectionIssueBody"));
        // Kesfet'te kart gorulup kapaga basilana kadar oda degisebilir:
        // kapanmis olabilir ("Oda bulunamadi") ya da artik sana acik olmayabilir
        // (gizlilik degisti, sana yakin/arkadasin olan kisi cikti vb.). Iki
        // durumda da sessiz kalmak yerine uyarip Kesfet'e donuyoruz.
        const closed = typeof res?.error === "string" && res.error.startsWith("Oda bulunamadi");
        showAlert(
          t(closed ? "roomPreview.roomClosedTitle" : "roomPreview.cannotJoinTitle"),
          t(closed ? "roomPreview.roomClosedBody" : "roomPreview.cannotJoinBody"),
          [{ text: t("common.ok"), onPress: () => navigation.goBack() }]
        );
      });
  }
  return (
    <RoomPreviewScreen
      room={params.room}
      onBack={() => navigation.goBack()}
      onJoin={joinRoomFromPreview}
      onOpenParticipant={(peer) => navigation.navigate("UserProfile", { own: false, peer })}
    />
  );
}

function RoomRoute() {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<RouteProp<RootStackParamList, "Room">>();
  const isFocused = useIsFocused();
  return (
    <RoomScreen
      initialRoom={params.room}
      isFocused={isFocused}
      onLeave={() => {
        // Kullanici: "sola kayarak kapansa" - odaya GIRIS solarak kalir,
        // CIKISTA ekran sola kayar. Kapanis animasyonu ekranin o anki
        // "animation" secenegine baktigi icin once secenek degistirilir,
        // bir kare sonra geri gidilir.
        navigation.setOptions({ animation: navAnimation("slide_from_left") });
        requestAnimationFrame(() => navigation.goBack());
      }}
      onOpenParticipant={(peer) => navigation.navigate("UserProfile", { own: false, peer })}
    />
  );
}

// Odadayken / aramadayken ekranlari yeniden kurmak baglantiyi koparirdi -
// o durumda gorunum degisikligi bir sonraki acilista uygulanir.
const NO_REMOUNT_ROUTES = ["Room", "VoiceCall", "VideoCall"];

export default function RootNavigator() {
  // Ayarlar > Gorunum'de yazi buyuklugu / hareketi azalt degisince butun
  // ekranlar yeni degerle YENIDEN cizilsin diye navigator'i "key" ile
  // bastan kuruyoruz - o anki sayfa yigini (initialState) korunur, yani
  // kullanici bulundugu sayfada kalir (bkz. utils/appearance.ts).
  const appearanceVersion = useAppearanceVersion();
  const mounted = useRef({ version: appearanceVersion, state: undefined as any });
  if (mounted.current.version !== appearanceVersion) {
    const state = navigationRef.isReady() ? navigationRef.getRootState() : undefined;
    const busy = !!state?.routes?.some((r: { name: string }) => NO_REMOUNT_ROUTES.includes(r.name));
    if (!busy) mounted.current = { version: appearanceVersion, state };
  }
  return (
    <NavigationContainer
      key={mounted.current.version}
      initialState={mounted.current.state}
      ref={navigationRef}
      theme={navTheme}
      onReady={notifyRouteNameListeners}
      onStateChange={notifyRouteNameListeners}
    >
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          // Artik App.tsx'teki TEK, paylasilan AppBackground (degrade) her
          // ekranin ARKASINDA sabit duruyor - ekranlarin kendi kok kaplari
          // artik seffaf, gecis sirasinda beyaz/bos bir an gorunmesin diye
          // native-stack'in kendi arka plani da seffaf (opak bir renk
          // koyarsak degrade gecis sirasinda bir an kaybolurdu).
          contentStyle: { backgroundColor: "transparent" },
          // Platformun KENDI varsayilanina birakmak yerine (iOS'ta sagdan
          // kaydirma, Android'de yukari-kaydirma+solma karisimi - ikisi
          // FARKLI hissettiriyordu) tum "derinlemesine giris" ekranlari
          // icin tek, tutarli bir yatay kaydirma secildi.
          animation: navAnimation("slide_from_right"),
        }}
      >
        <Stack.Screen name="MainTabs" component={MainTabsRoute} />
        {/* Bilgi/ayar niteligindeki tek-sayfalik ekranlar (Ayarlar'dan acilir,
            "derinlemesine" bir akisin parcasi degil) - asagidan yukari
            kayarak gelen bir "sayfa/sheet" hissi veriyor, geri kalan
            navigasyon akisindan gorsel olarak ayrisiyor. */}
        <Stack.Screen name="AppSettings" component={AppSettingsRoute} />
        <Stack.Screen name="Premium" component={PremiumRoute} options={{ animation: navAnimation("slide_from_bottom") }} />
        <Stack.Screen name="Privacy" component={PrivacyRoute} options={{ animation: navAnimation("slide_from_bottom") }} />
        <Stack.Screen name="PrivacySettings" component={PrivacySettingsRoute} options={{ animation: navAnimation("slide_from_bottom") }} />
        <Stack.Screen name="RoomDefaults" component={RoomDefaultsRoute} options={{ animation: navAnimation("slide_from_bottom") }} />
        <Stack.Screen name="Appearance" component={AppearanceRoute} options={{ animation: navAnimation("slide_from_bottom") }} />
        <Stack.Screen name="PlatformAccounts" component={PlatformAccountsRoute} options={{ animation: navAnimation("slide_from_bottom") }} />
        <Stack.Screen name="Terms" component={TermsRoute} options={{ animation: navAnimation("slide_from_bottom") }} />
        <Stack.Screen name="Guide" component={GuideRoute} options={{ animation: navAnimation("slide_from_bottom") }} />
        <Stack.Screen name="Notifications" component={NotificationsRoute} options={{ animation: navAnimation("slide_from_bottom") }} />
        <Stack.Screen name="Blocked" component={BlockedRoute} options={{ animation: navAnimation("slide_from_bottom") }} />
        <Stack.Screen name="AdminReports" component={AdminReportsRoute} />
        <Stack.Screen name="Stats" component={StatsRoute} options={{ animation: navAnimation("slide_from_bottom") }} />
        <Stack.Screen name="BackgroundInfo" component={BackgroundInfoRoute} options={{ animation: navAnimation("slide_from_bottom") }} />
        <Stack.Screen name="UserProfile" component={UserProfileRoute} />
        <Stack.Screen name="DM" component={DMRoute} />
        <Stack.Screen name="DmInfo" component={DmInfoRoute} />
        <Stack.Screen name="GroupChat" component={GroupChatRoute} />
        <Stack.Screen name="GroupInfo" component={GroupInfoRoute} />
        <Stack.Screen name="VoiceCall" component={VoiceCallRoute} options={{ animation: navAnimation("fade"), gestureEnabled: false }} />
        <Stack.Screen name="VideoCall" component={VideoCallRoute} options={{ animation: navAnimation("fade"), gestureEnabled: false }} />
        <Stack.Screen name="RoomPreview" component={RoomPreviewRoute} />
        <Stack.Screen name="Room" component={RoomRoute} options={{ animation: navAnimation("fade"), gestureEnabled: false }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

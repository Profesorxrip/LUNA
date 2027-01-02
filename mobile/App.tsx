import ReportSheetHost from "./src/components/ReportSheet";
import { setIdentityToken, onAccountBanned } from "./src/services/connection";
import ConnectionBanner from "./src/components/ConnectionBanner";
import FriendRequestCard from "./src/components/FriendRequestCard";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Dimensions, Easing, StyleSheet, View } from "react-native";
import { enableScreens } from "react-native-screens";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Session } from "@supabase/supabase-js";
import { supabase } from "./src/services/supabase";
import LoginScreen from "./src/screens/LoginScreen";
import RootNavigator from "./src/navigation/RootNavigator";
import CallEngineProvider from "./src/contexts/CallEngineContext";
import CustomAlertHost, { showAlert } from "./src/components/CustomAlert";
import AppBackground from "./src/components/AppBackground";
import SplashScreen from "./src/components/SplashScreen";
import ErrorBoundary from "./src/components/ErrorBoundary";
import * as NativeSplash from "expo-splash-screen";
import { registerForPushNotifications } from "./src/services/notifications";
import { syncHideLocationFromServer } from "./src/utils/locationSettings";
import i18n, { loadStoredLanguage } from "./src/i18n";
import { loadAppearance } from "./src/utils/appearance";
import { prewarmEmojis } from "./src/utils/animatedEmoji";
import { DEFAULT_QUICK_REACTIONS } from "./src/utils/quickReactions";
import { getEmojiCategories } from "./src/data/emojiCategories";

// Yazi buyuklugu / hareketi azalt tercihleri (bkz. utils/appearance.ts).
loadAppearance();

// Acilis ekrani kendiliginden kapanmasin - uygulama hazir olunca biz
// kapatiyoruz (bkz. asagidaki checkingSession efekti).
NativeSplash.preventAutoHideAsync().catch(() => {});

// Roadmap AŞAMA 3: gercek authentication artik zorunlu. Google OAuth
// Supabase'de etkinlestirildigi icin artik gercekten test edilebilir,
// bu yuzden atlama KALICI olarak kapatildi.
const PREVIEW_SKIP_AUTH = false;

// react-native-screens VARSAYILAN olarak SADECE native'de (iOS/Android)
// aktif - web'de bunu ACIKCA ISTEMEK gerekiyor, yoksa alt sekme
// navigator'inin (MainTabsRoute) GERCEK ekran gizleme mekanizmasi (her
// Screen.web.tsx'in kendi "display: focused ? flex : none" mantigi)
// HIC CALISMAZ: tum sekmeler ayni anda "display:flex" kalir, birbirinin
// USTUNE biner (sekme degistirince bir onceki ekranin icerigi SEFFAF
// sekilde gorunmeye devam eder - bkz. MainTabsRoute, Profile/Create
// sekmelerinde fark edilen hata).
enableScreens();

const SCREEN_H = Dimensions.get("window").height;

// Tum uygulama hata yakalayiciyla sarili: beklenmedik bir hatada bembeyaz
// ekran yerine "Bir sorun olustu / Yeniden dene" ekrani gorunur.
export default function App() {
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  );
}

function AppInner() {
  const [session, setSession] = useState<Session | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const isAuthed = Boolean(session) || PREVIEW_SKIP_AUTH;

  // Ekranda O AN gercekten duran hal (Giris ekrani mi, ana uygulama mi) -
  // isAuthed'den KASITLI olarak ayri tutuluyor: oturum kontrolu bitince
  // (checkingSession false olunca) dogrudan dogru ekrana gecilir (giris
  // ekranini GEREKSIZ YERE "yanip sondurmeyelim" diye animasyonsuz), ama
  // uygulama ACIKKEN gercek bir giris/cikis olursa (asagidaki kayma
  // efekti) Giris<->Discover arasinda asagidan yukari kayarak gecis
  // yapilir.
  const [displayedAuthed, setDisplayedAuthed] = useState<boolean | null>(null);
  // Gecis SIRASINDA eski ekranin UZERINE kayarak gelen yeni ekran - null
  // ise gecis yok, SADECE displayedAuthed (sabit alt katman) gosteriliyor.
  const [incomingAuthed, setIncomingAuthed] = useState<boolean | null>(null);
  const slide = useRef(new Animated.Value(0)).current;

  // En cok kullanilan hareketli emojiler acilista arka planda telefona iner
  // (hizli tepkiler + panelin ilk 60 emojisi); acilisi yavaslatmasin diye 4 sn sonra.
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const first = getEmojiCategories()[0]?.emojis.slice(0, 60) ?? [];
        prewarmEmojis([...DEFAULT_QUICK_REACTIONS, ...first]);
      } catch {}
    }, 4000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    loadStoredLanguage();
    if (PREVIEW_SKIP_AUTH) {
      setDisplayedAuthed(true);
      setCheckingSession(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setDisplayedAuthed(Boolean(data.session));
      setCheckingSession(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  // Giris ekranindan ana uygulamaya (Discover) - ya da cikis yapilinca tersi
  // yonde - GECIS: yeni icerik, o an ekranda duran (sabit kalan) eski
  // icerigin UZERINE asagidan yukari dogru kayarak geliyor (bkz. asagidaki
  // render - alt katman displayedAuthed, ust katman incomingAuthed).
  useEffect(() => {
    if (checkingSession || displayedAuthed === null || isAuthed === displayedAuthed) return;
    setIncomingAuthed(isAuthed);
    slide.setValue(0);
    Animated.timing(slide, {
      toValue: 1,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      setDisplayedAuthed(isAuthed);
      setIncomingAuthed(null);
    });
  }, [isAuthed, checkingSession, displayedAuthed, slide]);

  // Sunucuya kim oldugumuzu kanitlamak icin gercek Supabase access token'ini
  // gonderiyoruz - sunucu bunu dogrulayip GERCEK kullanici id'sini kendisi
  // cikarir (bkz. server/src/index.ts user:identify). Client'in "ben buyum"
  // demesine artik izin verilmiyor (roadmap AŞAMA 4, IDOR duzeltmesi).
  useEffect(() => {
    if (session?.access_token) {
      // Kimlik bildirimi baglanti HER yeniden kuruldugunda tekrarlanir
      // (bkz. services/connection.ts) - eskiden sadece bir kez yapiliyordu.
      setIdentityToken(session.access_token);
      registerForPushNotifications();
      if (session.user?.id) syncHideLocationFromServer(session.user.id).catch(() => {});
    }
  }, [session?.access_token]);

  // Yonetici hesabi uzaklastirdiysa sunucu kimligi reddeder: kullaniciya
  // soyle ve oturumu kapat.
  useEffect(() => {
    return onAccountBanned(() => {
      supabase.auth.signOut().catch(() => {});
      // Uyari, giris ekrani (ve onun uyari penceresi) yerlestikten sonra gosterilir.
      setTimeout(() => showAlert(i18n.t("report.bannedTitle"), i18n.t("report.bannedBody")), 900);
    });
  }, []);

  // Telefonun kendi acilis ekrani (bkz. app.json expo-splash-screen) yalnizca
  // duz renk cizebilir. Bizim acilis ekranimiz (uygulamanin arka plani +
  // ayni logo, bkz. SplashScreen) cizilir cizilmez telefonunki kaldirilir.
  // Bir sebeple cizilemezse 6 sn sonra yine de kaldirilir.
  useEffect(() => {
    if (!checkingSession) {
      NativeSplash.hideAsync().catch(() => {});
      return;
    }
    const timer = setTimeout(() => NativeSplash.hideAsync().catch(() => {}), 6000);
    return () => clearTimeout(timer);
  }, [checkingSession]);

  if (checkingSession) {
    return (
      <View style={{ flex: 1 }}>
        <AppBackground />
        <SplashScreen onReady={() => NativeSplash.hideAsync().catch(() => {})} />
        <CustomAlertHost />
        <StatusBar style="light" />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>{renderContent(displayedAuthed)}</View>
      {incomingAuthed !== null && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              transform: [
                {
                  translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [SCREEN_H, 0] }),
                },
              ],
            },
          ]}
        >
          {renderContent(incomingAuthed)}
        </Animated.View>
      )}
    </View>
  );

  // Giris ekrani ya da ana uygulama (Discover) agacini kurar - hem sabit
  // alt katmanda hem de kayarak gelen ust katmanda AYNI sekilde
  // kullanilabilsin diye ayri bir fonksiyona cikarildi. AppBackground
  // artik PAYLASILAN/sabit bir katman DEGIL - her iki katman KENDI
  // arka planini tasiyor, boylece gecis sirasinda icerik SAYDAM bir
  // sekilde sabit bir fonun uzerinde degil, arka plani ile BIRLIKTE TEK
  // bir "ekran" gibi kayiyor (eskiden logolar/butonlar aninda saydam
  // sekilde sabit fonun uzerinde suzuluyormus gibi gorunuyordu).
  function renderContent(authed: boolean | null) {
    return (
      <View style={{ flex: 1 }}>
        <AppBackground />
        {authed ? (
          <SafeAreaProvider>
            <CallEngineProvider>
              <RootNavigator />
            </CallEngineProvider>
            <ConnectionBanner />
            <FriendRequestCard />
            <ReportSheetHost />
            <CustomAlertHost />
            <StatusBar style="light" />
          </SafeAreaProvider>
        ) : (
          <>
            <LoginScreen />
            <CustomAlertHost />
            <StatusBar style="light" />
          </>
        )}
      </View>
    );
  }
}

import { a11y } from "../utils/a11y";
import React, { useEffect, useRef, useState } from "react";
import {
  Modal,
  View,
  Text,
  Animated,
  Easing,
  PanResponder,
  TouchableOpacity,
  TextInput,
  Keyboard,
  KeyboardAvoidingView,
  StyleSheet,
  Platform,
  Dimensions,
  GestureResponderEvent,
  PanResponderGestureState,
} from "react-native";
import Spinner from "./Spinner";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { CircleArrowDown, MoreVertical, MessageSquare, TriangleAlert, Send, Smile, Check } from "lucide-react-native";
import EmojiKeyboardPanel, { PANEL_HEIGHT as EMOJI_PANEL_HEIGHT } from "./EmojiKeyboardPanel";
import { File, Paths } from "expo-file-system";
import Icon from "./Icon";
import { showAlert } from "./CustomAlert";
import { formatMessageTime } from "../utils/time";
import { getSocket } from "../services/socket";
import FriendsScreen from "../screens/FriendsScreen";
import FitText from "./FitText";
import { theme } from "../theme";
import { upper } from "../utils/upper";
import { onceSecondsOf, stripOnceSeconds } from "../utils/viewOnce";
import Svg, { Circle } from "react-native-svg";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const ONCE_PIE_LEN = 2 * Math.PI * 5.5;

interface Props {
  uri: string | null;
  onClose: () => void;
  // Birden fazla fotografi (bkz. PhotoGridBubble.tsx) ayni tam ekran
  // goruntuyecide sola/saga kaydirarak gezmek icin - verilmezse (tum diger
  // cagiranlarda) davranis TEK fotografli haliyle AYNI kalir (bkz. asagidaki
  // "list" hesabi: photos yoksa sadece [uri]).
  photos?: string[];
  initialIndex?: number;
  // Gonderenin adi/saati - sadece bir sohbet mesaji baglaminda (ChatImageBubble
  // uzerinden) verilir, verilmezse (orn. UserProfileScreen'in galeri/avatar
  // fotograflarinda mesaj baglami OLMADIGI icin) geri tusunun yaninda hic
  // gosterilmez.
  senderName?: string;
  sentAt?: number;
  // "Yanıtla" - sadece bir sohbet EKRANI (kendi yanıt/composer durumu olan
  // DMScreen.tsx/RoomScreen.tsx) icinden acildiginda verilir; o ekranin
  // KENDI "swipe ile yanitla" akisiyla AYNI fonksiyonu (startReply) tetikler.
  // Verilmezse (DmInfoScreen.tsx medya izgarasi, UserProfileScreen.tsx
  // galerisi gibi yanitlanacak bir composer OLMAYAN yerlerde) buton hic
  // gosterilmez.
  // Metin verilirse (alt paneldeki yanit kutusundan) o metin DOGRUDAN bu
  // fotografa yanit olarak gonderilir; verilmezse sohbetin mesaj cubugunda
  // yanit baslatilir.
  onReply?: (text?: string) => void;
  // "Sohbette Göster" - medya IZGARASI gibi sohbetin KENDISI olmayan bir
  // yerden acildiginda (bkz. DMScreen.tsx mediaVisible sheet'i) o mesaja
  // kaydirmak icin; verilmezse (orn. zaten sohbetin icinden acilmissa, ya
  // da composer/mesaj listesi OLMAYAN DmInfoScreen.tsx/UserProfileScreen.tsx
  // gibi yerlerde) uc nokta menusunde hic gosterilmez.
  onShowInChat?: () => void;
  // "Bildir" - sadece GERCEK bir report akisi (bkz. DMScreen.tsx/RoomScreen.tsx
  // report:submit) VERILDIGINDE gosterilir. Rapor ekrani (bildiri modali)
  // GORUNTULEYICININ DISINDA (cagiran ekranda) oldugu icin, Yanıtla/Sohbette
  // Göster ile AYNI sekilde once izleyici kapatilir.
  onReport?: () => void;
  // Kullanici istegi: tek-gorunumluk (view-once) medyada "İlet" secenegi
  // SACMA duruyor (WhatsApp'ta da bu tur medya iletilemiyor) - bu true
  // oldugunda ilet butonu HIC gosterilmiyor, yerine (onReply verildiyse)
  // sadece Yanıtla kaliyor.
  hideForward?: boolean;
  // Kullanici istegi: tek-gorunumluk medyada "İndir" secenegi de SACMA
  // duruyor (goruldukten sonra kaybolmasi gereken bir icerik) - true
  // oldugunda uc nokta menusunde İndir satiri hic gosterilmiyor.
  hideDownload?: boolean;
  // Kullanici istegi: mesajin yazisi (caption) varsa altta bunu gosteren bir
  // bar olsun, bos alana dokununca ust barla AYNI anda gizlensin/gelsin.
  caption?: string;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
const DOUBLE_TAP_DELAY_MS = 280;
// Asagi/yukari bu kadar piksel surukleyince (ya da yeterince hizli birakinca)
// kapanir - Telegram/Instagram'daki "surukle kapat" hissini taklit eder.
const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 1.1;
const DISMISS_FADE_RANGE = 300;
// Fotograflar arasi (yakinlastirilmamisken yatay surukleme) gecis icin -
// dikey kapatma esigiyle (DISMISS_DISTANCE) AYNI mantik, sadece yon farkli.
const PAGE_SWIPE_DISTANCE = 80;

function touchDistance(touches: GestureResponderEvent["nativeEvent"]["touches"]): number {
  const [a, b] = touches;
  return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
}

/** Profil galerisi, oda sohbeti ve DM'de paylasilan bir fotografa tek
 * dokununca acilan ortak TAM EKRAN (edge-to-edge) gorunum - iki parmakla
 * YAKINLASTIRMA, YAKINLASTIRILMISKEN SURUKLEME, cift dokununca HIZLI ZOOM,
 * ve yakinlastirilmamisken asagi/yukari SURUKLEYEREK KAPATMA destekler
 * (ekstra bir jest/animasyon kutuphanesi EKLEMEDEN, sadece React Native'in
 * kendi PanResponder + Animated API'siyle - bkz. UserProfileScreen.tsx
 * DragToCloseSheet'teki BENZER PanResponder kullanimi). Indir native'de
 * expo-media-library ile galeriye kaydediyor, web'de tarayicinin kendi
 * indirme davranisina birakiyor. Ustteki geri/menu butonlari ve varsa
 * gonderen adi/saati, "Profili Duzenle" ekraniyla (bkz. UserProfileScreen.tsx
 * editHeader) AYNI gorsel dili kullanir - aynı donen CircleArrowDown geri
 * oku, "Indir" artik ayri bir ikon degil, saga TASINAN uc nokta menusunun
 * icinde bir secenek. */
export default function PhotoViewerModal({ uri, onClose, senderName, sentAt, onReply, onShowInChat, onReport, photos, initialIndex, hideForward, hideDownload, caption }: Props) {
  const insets = useSafeAreaInsets();
  const { i18n, t } = useTranslation();
  const [downloading, setDownloading] = useState(false);
  // Alt paneldeki yanit kutusu.
  const [replyText, setReplyText] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  // Gonderince tus kisa sure onay isaretine doner ("gitti" geri bildirimi).
  const [justSent, setJustSent] = useState(false);
  const sentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const emojiNoop = useRef(() => {}).current;
  const emojiNone = useRef<never[]>([]).current;
  useEffect(() => {
    if (!uri) {
      setReplyText("");
      setEmojiOpen(false);
      setJustSent(false);
    }
  }, [uri]);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
      if (sentTimerRef.current) clearTimeout(sentTimerRef.current);
    };
  }, []);
  // Klavye ya da emoji paneli acikken fotografa dokunmak once onlari
  // kapatir (yazarken panellerin kaybolup yazinin gozden kaybolmamasi icin).
  const typingRef = useRef(false);
  typingRef.current = emojiOpen || keyboardOpen;
  function sendReply() {
    const text = replyText.trim();
    if (!text || !onReply) return;
    setReplyText("");
    setEmojiOpen(false);
    Keyboard.dismiss();
    onReply(text);
    setJustSent(true);
    if (sentTimerRef.current) clearTimeout(sentTimerRef.current);
    sentTimerRef.current = setTimeout(() => setJustSent(false), 1400);
  }
  // Yuklenme durumu fotografin ADRESINE bagli: o adres yuklenene kadar
  // spinner. Eskiden ayri bir "loading" bayragi vardi; tarayicida daha once
  // yuklenmis (onbellekteki) bir fotografin onLoadEnd'i, [uri] effect'indeki
  // setLoading(true)'dan ONCE gelip spinner'i sonsuza kadar acik birakiyordu
  // (orn. profildeki kapak fotografina basinca).
  const [loadedUri, setLoadedUri] = useState<string | null>(null);
  // Coklu fotograf gezintisi - photos verilmemisse (tek fotografli TUM diger
  // cagiranlar) sadece [uri] icerir, currentIndex hep 0'da kalir.
  const list = photos && photos.length > 0 ? photos : uri ? [uri] : [];
  const [currentIndex, setCurrentIndex] = useState(initialIndex ?? 0);
  const listRef = useRef<string[]>(list);
  const currentIndexRef = useRef(currentIndex);
  useEffect(() => {
    listRef.current = list;
  }, [list]);
  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);
  // Goruntuyeci YENIDEN acildiginda (uri degisince) baslangic fotografina don.
  useEffect(() => {
    if (uri) setCurrentIndex(initialIndex ?? 0);
  }, [uri]);
  // Sureli tek seferlik fotograf: sure adresin sonunda tasinir (bkz.
  // utils/viewOnce.ts). Fotograf GORUNDUGU anda geri sayim baslar, bitince
  // goruntuleyici kendiliginden kapanir.
  const rawUri = list[currentIndex] ?? null;
  const displayUri = rawUri ? stripOnceSeconds(rawUri) : null;
  const onceSeconds = onceSecondsOf(rawUri);
  const [onceLeft, setOnceLeft] = useState(0);
  const oncePieAnim = useRef(new Animated.Value(0)).current;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onceStarted = onceSeconds > 0 && !!displayUri && loadedUri === displayUri;
  useEffect(() => {
    if (!onceStarted) return;
    const endAt = Date.now() + onceSeconds * 1000;
    oncePieAnim.setValue(0);
    Animated.timing(oncePieAnim, { toValue: 1, duration: onceSeconds * 1000, easing: Easing.linear, useNativeDriver: false }).start();
    setOnceLeft(onceSeconds);
    const timer = setInterval(() => {
      const left = Math.ceil((endAt - Date.now()) / 1000);
      if (left <= 0) {
        clearInterval(timer);
        onCloseRef.current();
      } else {
        setOnceLeft(left);
      }
    }, 200);
    return () => clearInterval(timer);
  }, [onceStarted, onceSeconds, displayUri]);
  // Yakinlastirilmamisken yatay surukleme ile fotograflar arasi gecis -
  // dikey kapatma suruklemesiyle (dismissY) AYNI mantik, ayri eksen.
  const pageDragX = useRef(new Animated.Value(0)).current;
  const [menuVisible, setMenuVisible] = useState(false);
  const [forwardVisible, setForwardVisible] = useState(false);
  // Ust bar kendi SABIT yuksekligi yerine icerigine (gonderen adi/saati
  // varsa iki satira cikabiliyor) gore degisiyor - alt tarafindan acilan
  // uc nokta menusunu TAM onun bittigi yere (asagisina) koymak icin gercek
  // yuksekligi burada olculuyor.
  const [barHeight, setBarHeight] = useState(0);
  // Bos alana (surukleme/zoom SAYILMAYAN duz bir dokunus) dokununca ust
  // barin gizlenip tekrar dokununca geri gelmesi icin (kullanicinin istegi,
  // VideoViewerModal ile AYNI davranis) - bkz. asagidaki onPanResponderRelease.
  const [barsVisible, setBarsVisible] = useState(true);
  const barsOpacity = useRef(new Animated.Value(1)).current;
  const { width: screenW, height: screenH } = Dimensions.get("window");

  function toggleBars() {
    const next = !barsVisible;
    setBarsVisible(next);
    Animated.timing(barsOpacity, { toValue: next ? 1 : 0, duration: 160, useNativeDriver: true }).start();
  }

  const scale = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  // Kapatma suruklemesi AYRI bir deger - yakinlastirilmisken kaydirmayla
  // (translateX/Y) KARISMASIN diye (ikisi ayni anda AKTIF olmaz ama
  // birbirinden BAGIMSIZ kalmalari, geri kalan fotograf konumunu
  // BOZMADAN suruklemeyi iptal edip eski yerine (0) donebilmeyi saglar).
  const dismissY = useRef(new Animated.Value(0)).current;

  // PanResponder callback'leri Animated.Value'nin GUNCEL sayisal degerine
  // senkron erisemez (sadece addListener ile ASENKRON) - bu yuzden "su an
  // YERLESMIS" (bir sonraki jestin BASLANGIC noktasi olan) deger burada,
  // duz bir referansta ayrica tutuluyor.
  const committed = useRef({ scale: 1, x: 0, y: 0 });
  const gesture = useRef<{
    mode: "none" | "pinch" | "pan" | "dismiss";
    startDistance: number;
    startScale: number;
    startX: number;
    startY: number;
  }>({ mode: "none", startDistance: 0, startScale: 1, startX: 0, startY: 0 });
  const lastTapAtRef = useRef(0);

  function resetTransform(animated: boolean) {
    committed.current = { scale: 1, x: 0, y: 0 };
    if (animated) {
      Animated.parallel([
        Animated.spring(scale, { toValue: 1, useNativeDriver: true, friction: 8 }),
        Animated.spring(translateX, { toValue: 0, useNativeDriver: true, friction: 8 }),
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true, friction: 8 }),
      ]).start();
    } else {
      scale.setValue(1);
      translateX.setValue(0);
      translateY.setValue(0);
    }
    dismissY.setValue(0);
    pageDragX.setValue(0);
  }

  // Her YENI fotograf acildiginda (ilk acilista ya da kaydirarak gecilince)
  // eski zoom/kaydirma durumu KALMASIN - sifirdan baslar.
  useEffect(() => {
    resetTransform(false);
  }, [uri]);

  function clampTranslate(x: number, y: number, s: number) {
    const maxX = Math.max(0, (screenW * (s - 1)) / 2);
    const maxY = Math.max(0, (screenH * (s - 1)) / 2);
    return { x: Math.min(maxX, Math.max(-maxX, x)), y: Math.min(maxY, Math.max(-maxY, y)) };
  }

  function zoomTo(targetScale: number) {
    const clamped = Math.min(MAX_SCALE, Math.max(MIN_SCALE, targetScale));
    const t = clampTranslate(committed.current.x, committed.current.y, clamped);
    committed.current = { scale: clamped, x: t.x, y: t.y };
    Animated.parallel([
      Animated.spring(scale, { toValue: clamped, useNativeDriver: true, friction: 7 }),
      Animated.spring(translateX, { toValue: t.x, useNativeDriver: true, friction: 7 }),
      Animated.spring(translateY, { toValue: t.y, useNativeDriver: true, friction: 7 }),
    ]).start();
  }

  // Cift dokunma: HENUZ yakinlastirilmamissa DOUBLE_TAP_SCALE'e, zaten
  // yakinlastirilmissa 1x'e geri doner (cogu foto goruntuleyicinin
  // standart davranisi).
  function handleDoubleTap() {
    zoomTo(committed.current.scale > MIN_SCALE + 0.05 ? MIN_SCALE : DOUBLE_TAP_SCALE);
  }

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length === 2) {
          gesture.current.mode = "pinch";
          gesture.current.startDistance = touchDistance(touches);
          gesture.current.startScale = committed.current.scale;
          return;
        }
        const now = Date.now();
        if (now - lastTapAtRef.current < DOUBLE_TAP_DELAY_MS) {
          handleDoubleTap();
          lastTapAtRef.current = 0;
          gesture.current.mode = "none";
          return;
        }
        lastTapAtRef.current = now;
        gesture.current.mode = committed.current.scale > MIN_SCALE + 0.05 ? "pan" : "dismiss";
        gesture.current.startX = committed.current.x;
        gesture.current.startY = committed.current.y;
      },
      onPanResponderMove: (evt: GestureResponderEvent, g: PanResponderGestureState) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length === 2) {
          if (gesture.current.mode !== "pinch") {
            gesture.current.mode = "pinch";
            gesture.current.startDistance = touchDistance(touches);
            gesture.current.startScale = committed.current.scale;
          }
          const factor = gesture.current.startDistance > 0 ? touchDistance(touches) / gesture.current.startDistance : 1;
          const nextScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, gesture.current.startScale * factor));
          committed.current.scale = nextScale;
          scale.setValue(nextScale);
          return;
        }
        if (gesture.current.mode === "pan") {
          const t = clampTranslate(gesture.current.startX + g.dx, gesture.current.startY + g.dy, committed.current.scale);
          committed.current.x = t.x;
          committed.current.y = t.y;
          translateX.setValue(t.x);
          translateY.setValue(t.y);
        } else if (gesture.current.mode === "dismiss") {
          if (Math.abs(g.dx) > Math.abs(g.dy)) {
            pageDragX.setValue(g.dx);
            dismissY.setValue(0);
          } else {
            dismissY.setValue(g.dy);
            pageDragX.setValue(0);
          }
        }
      },
      onPanResponderRelease: (_evt, g: PanResponderGestureState) => {
        if (gesture.current.mode === "pinch") {
          if (committed.current.scale < MIN_SCALE + 0.05) {
            resetTransform(true);
          } else {
            const t = clampTranslate(committed.current.x, committed.current.y, committed.current.scale);
            committed.current.x = t.x;
            committed.current.y = t.y;
            Animated.parallel([
              Animated.spring(translateX, { toValue: t.x, useNativeDriver: true, friction: 7 }),
              Animated.spring(translateY, { toValue: t.y, useNativeDriver: true, friction: 7 }),
            ]).start();
          }
        } else if (gesture.current.mode === "dismiss") {
          const horizontalDominant = Math.abs(g.dx) > Math.abs(g.dy);
          if (horizontalDominant && Math.abs(g.dx) > PAGE_SWIPE_DISTANCE) {
            // Saga kaydirma (dx>0) -> onceki, sola kaydirma (dx<0) -> sonraki.
            const dir = g.dx < 0 ? 1 : -1;
            const idx = currentIndexRef.current;
            const canMove = dir > 0 ? idx < listRef.current.length - 1 : idx > 0;
            if (canMove) {
              Animated.timing(pageDragX, {
                toValue: dir > 0 ? -screenW : screenW,
                duration: 180,
                useNativeDriver: true,
              }).start(() => {
                setCurrentIndex((i) => i + dir);
                pageDragX.setValue(0);
              });
            } else {
              Animated.spring(pageDragX, { toValue: 0, useNativeDriver: true, friction: 7 }).start();
            }
          } else if (!horizontalDominant && (Math.abs(g.dy) > DISMISS_DISTANCE || Math.abs(g.vy) > DISMISS_VELOCITY)) {
            Animated.timing(dismissY, {
              toValue: g.dy > 0 ? screenH : -screenH,
              duration: 180,
              useNativeDriver: true,
            }).start(onClose);
          } else {
            // Hemen hemen hic hareket etmemis (surukleme DEGIL, duz bir
            // dokunus) - bos alana dokununca ust bar gizlenir/geri gelir.
            if (Math.abs(g.dx) < 10 && Math.abs(g.dy) < 10) {
              if (typingRef.current) {
                Keyboard.dismiss();
                setEmojiOpen(false);
              } else toggleBars();
            }
            Animated.spring(dismissY, { toValue: 0, useNativeDriver: true, friction: 7 }).start();
            Animated.spring(pageDragX, { toValue: 0, useNativeDriver: true, friction: 7 }).start();
          }
        }
        gesture.current.mode = "none";
      },
    })
  ).current;

  const dismissOpacity = dismissY.interpolate({
    inputRange: [-DISMISS_FADE_RANGE, 0, DISMISS_FADE_RANGE],
    outputRange: [0.25, 1, 0.25],
    extrapolate: "clamp",
  });
  const dismissScale = dismissY.interpolate({
    inputRange: [-DISMISS_FADE_RANGE, 0, DISMISS_FADE_RANGE],
    outputRange: [0.85, 1, 0.85],
    extrapolate: "clamp",
  });

  // "İlet" - FriendsScreen.tsx'i (RoomScreen.tsx'teki "Davet et" akisiyla
  // AYNI inviteMode, coklu secim) bir kisi secici olarak acar, secilen HER
  // arkadasa bu fotografi AYRI bir DM fotograf mesaji olarak gonderir -
  // fotograf zaten (chat-media bucket'inda) genel bir URL oldugu icin
  // DMScreen.tsx'teki sendPickedImage'in AKSINE yeniden YUKLEMEYE gerek
  // yok, dogrudan "dm:sendImage" ile mevcut mediaUrl gonderilir.
  function forwardToUsers(userIds: string[]) {
    if (!displayUri || userIds.length === 0) return;
    let remaining = userIds.length;
    let failed = 0;
    userIds.forEach((toUserId) => {
      getSocket().emit("dm:sendImage", { toUserId, mediaUrl: displayUri }, (res: any) => {
        if (!res?.ok) failed++;
        remaining--;
        if (remaining === 0) {
          setForwardVisible(false);
          showAlert(
            failed === 0 ? "İletildi" : "Kısmen iletildi",
            failed === 0
              ? `Fotoğraf ${userIds.length} kişiye iletildi.`
              : `Fotoğraf ${userIds.length - failed}/${userIds.length} kişiye iletildi.`
          );
        }
      });
    });
  }

  async function downloadPhoto(url: string) {
    if (downloading) return;
    setDownloading(true);
    try {
      if (Platform.OS === "web") {
        window.open(url, "_blank");
        return;
      }
      // expo-media-library'nin yeni sinif tabanli API'sinin web karsiligi yok
      // (paket import edilir edilmez native modulu arayip cokuyor) - sadece
      // native'de calisan bu dalda DINAMIK import ediyoruz.
      const MediaLibrary = await import("expo-media-library");
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== "granted") {
        showAlert("İzin gerekli", "Fotoğrafı galerine kaydetmek için fotoğraf iznine ihtiyacımız var.");
        return;
      }
      const downloaded = await File.downloadFileAsync(url, Paths.cache);
      await MediaLibrary.Asset.create(downloaded.uri);
      showAlert("Kaydedildi", "Fotoğraf galerine kaydedildi.");
    } catch (err: any) {
      showAlert("Kaydedilemedi", err?.message || "Fotoğraf kaydedilirken bir hata oluştu, tekrar dene.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Modal visible={!!uri} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {/* Artik fotografin USTUNE binen seffaf bir overlay degil, kendi
            KATI arka planiyla, normal akista (fotografi ASAGI iten) AYRI
            bir cerceve - "Profili Duzenle" ekranindaki editHeader ile
            AYNI yapi/bosluklar (bkz. kullanicinin istegi). */}
        <Animated.View
          style={[styles.topBar, { paddingTop: insets.top + 44, opacity: barsOpacity }]}
          pointerEvents={barsVisible ? "auto" : "none"}
          onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}
        >
          <View style={styles.topBarLeft}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("back")} style={styles.iconBtn} onPress={onClose} hitSlop={10}>
              <View style={{ transform: [{ rotate: "90deg" }] }}>
                <CircleArrowDown size={22} color="#FFFFFF" />
              </View>
            </TouchableOpacity>
            {!!senderName && (
              <View style={styles.senderInfo}>
                {/* Uzun isim "..." ile kesilmez - tek satira sigacak kadar kuculur. */}
                <FitText style={styles.senderName}>{senderName}</FitText>
                <View style={styles.sentTimeRow}>
                  {/* Sayac once, saat sonra - "1/2  11:49" */}
                  {list.length > 1 && (
                    <Text style={styles.pageIndicator}>
                      {currentIndex + 1}/{list.length}
                    </Text>
                  )}
                  {sentAt != null && <Text style={styles.sentTime}>{formatMessageTime(sentAt, i18n.language)}</Text>}
                </View>
              </View>
            )}
            {!senderName && list.length > 1 && (
              <Text style={styles.pageIndicator}>
                {currentIndex + 1}/{list.length}
              </Text>
            )}
          </View>
          <View style={styles.topBarRight}>
            {/* Sureli tek seferlik: kalan sure ust barda duz yazi olarak durur,
                fotografa dokununca barla birlikte gizlenir. */}
            {onceStarted && onceLeft > 0 && (
              <View style={styles.oncePie}>
                <Svg width={26} height={26} viewBox="0 0 32 32">
                  <Circle cx={16} cy={16} r={14} fill="none" stroke="#FFFFFF" strokeWidth={2} />
                  {/* Dolu daire: yaricapinin yarisinda, yaricap kalinliginda
                      bir cizgi = pasta. Cizgi kisaldikca dilim dilim eksilir. */}
                  <AnimatedCircle
                    cx={16}
                    cy={16}
                    r={5.5}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={11}
                    strokeDasharray={`${ONCE_PIE_LEN} ${ONCE_PIE_LEN}`}
                    strokeDashoffset={oncePieAnim.interpolate({ inputRange: [0, 1], outputRange: [0, ONCE_PIE_LEN] })}
                    transform="rotate(-90 16 16)"
                  />
                </Svg>
              </View>
            )}
            {/* FriendsScreen.tsx'teki "Geri Al" kutusunun AYNI ikonu
                (undo-arrow.png, bkz. Icon.tsx "undoArrow") - dogal yonu
                SAGA baktigi icin oldugu gibi Ilet, yatayda TERS cevrilince
                (scaleX: -1) Yanitla olur. Sadece onReply VERILMISSE
                gosterilir - bkz. Props.onReply aciklamasi. */}
            {!!onReply && (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("reply")}
                style={styles.iconBtn}
                onPress={() => {
                  onReply();
                  onClose();
                }}
                hitSlop={10}
              >
                <View style={{ transform: [{ scaleX: -1 }] }}>
                  <Icon name="undoArrow" size={20} color="#FFFFFF" />
                </View>
              </TouchableOpacity>
            )}
            {!hideForward && (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("forward")} style={styles.iconBtn} onPress={() => setForwardVisible(true)} hitSlop={10}>
                <Icon name="undoArrow" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            )}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("more")} style={styles.iconBtn} onPress={() => setMenuVisible(true)} hitSlop={10}>
              <MoreVertical size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </Animated.View>

        <Animated.View
          style={[styles.imageWrap, { opacity: dismissOpacity }]}
          {...panResponder.panHandlers}
        >
          {displayUri && (
            <Animated.Image
              source={{ uri: displayUri }}
              style={[
                styles.image,
                {
                  transform: [
                    { translateX: Animated.add(translateX, pageDragX) },
                    { translateY: Animated.add(translateY, dismissY) },
                    { scale: Animated.multiply(scale, dismissScale) },
                  ],
                },
              ]}
              resizeMode="contain"
              onLoadEnd={() => setLoadedUri(displayUri)}
              onError={() => setLoadedUri(displayUri)}
            />
          )}
          {!!displayUri && loadedUri !== displayUri && (
            <View style={[StyleSheet.absoluteFill, styles.loadingOverlay]} pointerEvents="none">
              <Spinner place="medyaAcilirken" size="large" />
            </View>
          )}
        </Animated.View>

        {/* Alt panel: fotografin yazisi (varsa) + yanit yazma kutusu. Tek
            gonderimlik fotograflarda yazi sohbette gorunmedigi icin burada
            gosterilir. Yanit kutusu yalnizca yanitlanabilen fotograflarda
            (onReply verilmisse) cikar. */}
        {(!!caption || !!onReply) && (
          <Animated.View
            style={[styles.captionBar, { paddingBottom: (emojiOpen ? 0 : insets.bottom) + (onReply ? 15 : 16), opacity: barsOpacity }]}
            pointerEvents={barsVisible ? "auto" : "none"}
          >
            {!!caption && <Text style={[styles.captionText, !!onReply && styles.captionTextAboveReply]}>{caption}</Text>}
            {!!onReply && (
              // Sohbetteki mesaj cubuguyla AYNI gorunum: koyu lacivert hap
              // kutu, icinde yazi alani, sag altinda beyaz gonder tusu.
              <View style={styles.replyPill}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={t("a11y.emoji")}
                  onPress={() => {
                    Keyboard.dismiss();
                    setEmojiOpen((v) => !v);
                  }}
                  hitSlop={6}
                  style={styles.replyEmojiBtn}
                >
                  <Smile size={24} color="#E5E7EB" strokeWidth={1.9} />
                </TouchableOpacity>
                <TextInput
                  style={styles.replyInput}
                  value={replyText}
                  onChangeText={setReplyText}
                  placeholder={`${upper(t("a11y.reply"))}...`}
                  placeholderTextColor={theme.textMuted}
                  multiline
                  maxLength={2000}
                  onFocus={() => setEmojiOpen(false)}
                  // Tarayicida Enter gonderir, Shift+Enter alt satira gecer.
                  onKeyPress={(e) => {
                    const ev = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
                    if (Platform.OS === "web" && ev.key === "Enter" && !ev.shiftKey) {
                      (e as unknown as { preventDefault?: () => void }).preventDefault?.();
                      sendReply();
                    }
                  }}
                  // Web'de cok satirli kutu varsayilan olarak 2 satir acilir.
                  {...(Platform.OS === "web" ? { rows: 1 } : null)}
                />
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={t("a11y.send")}
                  style={[styles.replySendBtn, !replyText.trim() && !justSent && styles.replySendBtnOff]}
                  onPress={sendReply}
                  disabled={!replyText.trim()}
                  hitSlop={8}
                >
                  <View style={{ transform: [{ translateX: -1 }, { translateY: 1 }] }}>
                    {justSent && !replyText.trim() ? (
                      <Check size={22} color="#141210" strokeWidth={2.6} />
                    ) : (
                      <Send size={22} color="#141210" strokeWidth={2.1} />
                    )}
                  </View>
                </TouchableOpacity>
              </View>
            )}
          </Animated.View>
        )}
        {/* Emoji paneli: sohbetteki gibi klavyenin yerine acilir; yanit kutusu
            panelin yuksekligi kadar yukari cikar. */}
        {!!onReply && emojiOpen && <View style={{ height: EMOJI_PANEL_HEIGHT }} />}
        {!!onReply && emojiOpen && (
          <EmojiKeyboardPanel
            emojiOnly
            onClose={() => setEmojiOpen(false)}
            onSelect={(emoji) => setReplyText((v) => v + emoji)}
            onSendSticker={emojiNoop}
            customStickers={emojiNone}
            onCreateSticker={emojiNoop}
            customGifs={emojiNone}
            onCreateGif={emojiNoop}
          />
        )}

        <Modal visible={menuVisible} transparent animationType="fade" onRequestClose={() => setMenuVisible(false)}>
          <TouchableOpacity style={styles.menuOverlay} activeOpacity={1} onPress={() => setMenuVisible(false)}>
            <View style={[styles.menuCard, { top: barHeight }]}>
              {!hideDownload && (
                <TouchableOpacity
                  style={styles.menuRow}
                  disabled={downloading}
                  onPress={() => {
                    setMenuVisible(false);
                    if (displayUri) downloadPhoto(displayUri);
                  }}
                >
                  {downloading ? (
                    <Spinner place="indirme" size="small" />
                  ) : (
                    <CircleArrowDown size={16} color="#FFFFFF" />
                  )}
                  <Text style={styles.menuRowText}>İndir</Text>
                </TouchableOpacity>
              )}
              {!!onShowInChat && (
                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={() => {
                    setMenuVisible(false);
                    onShowInChat();
                    onClose();
                  }}
                >
                  <MessageSquare size={16} color="#FFFFFF" />
                  <Text style={styles.menuRowText}>Sohbette Göster</Text>
                </TouchableOpacity>
              )}
              {!!onReport && (
                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={() => {
                    setMenuVisible(false);
                    onReport();
                    onClose();
                  }}
                >
                  <TriangleAlert size={16} color={theme.danger} />
                  <Text style={[styles.menuRowText, { color: theme.danger }]}>Bildir</Text>
                </TouchableOpacity>
              )}
            </View>
          </TouchableOpacity>
        </Modal>

        {/* "İlet" - VoiceCallScreen.tsx'teki "Arama Ekle" ile AYNI sade
            kisi secici (FriendsScreen.tsx inviteMode + hideInviteExtras:
            "Son Zamanlarda"/"Paylaş" sekmeleri ve "Tümü" butonu olmadan,
            tek basligi "İlet" diyen kendi header'iyla). */}
        <Modal visible={forwardVisible} animationType="slide" onRequestClose={() => setForwardVisible(false)} statusBarTranslucent>
          <FriendsScreen
            onBack={() => setForwardVisible(false)}
            onOpenDM={() => {}}
            onOpenParticipant={() => {}}
            inviteMode
            hideInviteExtras
            headerTitle="İlet"
            confirmButtonLabel={(count) => `İlet (${count})`}
            onSendInvites={forwardToUsers}
          />
        </Modal>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000000" },
  imageWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  image: { width: "100%", height: "100%" },
  loadingOverlay: { alignItems: "center", justifyContent: "center" },
  captionBar: { backgroundColor: "#121212", paddingHorizontal: 10, paddingTop: 10 },
  captionText: { color: "#FFFFFF", fontSize: 14, lineHeight: 20, paddingHorizontal: 6, paddingTop: 4 },
  captionTextAboveReply: { marginBottom: 12 },
  // Olculer ve renkler DMScreen.tsx inputPill / input / barSendBtnAbs ile ayni.
  replyPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#15202B",
    borderRadius: 26,
    minHeight: 52,
    paddingLeft: 5,
    paddingRight: 54,
  },
  replyInput: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 14,
    lineHeight: 20,
    maxHeight: 120,
    paddingTop: 16,
    paddingBottom: 16,
    textAlignVertical: "center",
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  replyEmojiBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center", alignSelf: "flex-end", marginBottom: 5, marginRight: 10 },
  replySendBtn: { position: "absolute", right: 5, bottom: 5, width: 42, height: 42, borderRadius: 21, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  replySendBtnOff: { opacity: 0.45 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 16,
    backgroundColor: "#121212",
  },
  // Sureli tek seferlik geri sayimi: ust barda, sure boyunca eksilen dolu daire.
  oncePie: { width: 26, height: 26, marginRight: 10 },
  topBarLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1, marginRight: 10 },
  topBarRight: { flexDirection: "row", alignItems: "center", gap: 4 },
  iconBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  pageIndicator: { color: "rgba(255,255,255,0.75)", fontSize: 13, fontWeight: "600" },
  senderInfo: { flex: 1, minWidth: 0 },
  senderName: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  sentTimeRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 1 },
  sentTime: { color: "rgba(255,255,255,0.6)", fontSize: 12 },
  menuOverlay: { flex: 1 },
  menuCard: {
    position: "absolute",
    right: 14,
    backgroundColor: "#1E1E1E",
    borderRadius: 12,
    paddingVertical: 6,
    minWidth: 130,
  },
  menuRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  menuRowText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
});

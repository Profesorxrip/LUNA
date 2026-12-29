import { useAndroidBack } from "../utils/androidBack";
import BackIcon from "./BackIcon";
import { s as scalePx } from "../utils/screenScale";
import { a11y } from "../utils/a11y";
import { st } from "../utils/safeTop";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  Dimensions,
  Image,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  Platform,
  TouchableOpacity,
  View,
} from "react-native";
import Spinner from "./Spinner";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import * as WebBrowser from "expo-web-browser";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { PinOff, CircleArrowDown, Music, Clapperboard, ListVideo, PlayCircle, ListPlus, Pin, Trash2, Play, RotateCcw, ChevronLeft, ChevronRight, RotateCw, X, MonitorPlay, Plus } from "../scaled/lucide";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import { getSocket, HistoryItem, SERVER_URL, SourceType } from "../services/socket";
import type { MediaSource } from "../services/socket";
import { supabase } from "../services/supabase";
import { theme } from "../theme";
import { badgeInfoForSource, bareDomain, coverUrlForMedia, EXTERNAL_PLATFORMS, isVideoPageUrl, openPlatformApp, cleanPageTitle, primeDetailId, isPrimeUrl, driveFileId, driveSourceFor, drivePreviewUrl } from "../utils/media";
import RoomCover from "./RoomCover";
import PlatformBadge from "./PlatformBadge";
import { extractYouTubeId, fetchYouTubeMeta, fetchYouTubeDuration } from "../utils/youtube";
import { VIDEO_BRIDGE_JS } from "../utils/videoBridge";
import Icon from "./Icon";
import AppBackground from "./AppBackground";
import { showAlert } from "./CustomAlert";
import { getPinnedEventIds, togglePinnedEvent } from "../utils/pinnedHistory";
import { addToBlankPlaylist, clearBlankPlaylist, getBlankPlaylistUrls } from "../utils/blankPlaylist";
import { clearWatchedMedia, getWatchedMediaUrls } from "../utils/watchedMedia";
import { getLastPlayedMusicUrl, getNextMusicTrackUrl, resetLastPlayedMusicUrl, setLastPlayedMusicUrl } from "../utils/musicPlaylistPosition";
import { timeAgo } from "../utils/timeAgo";
import { locativeSuffix } from "../utils/turkishSuffix";
import { getTopWebVisits, recordWebVisit, updateWebVisitTitle } from "../utils/webVisitHistory";
import { upper } from "../utils/upper";

// Platform secme grid'indeki BEYAZ kartlarda kullanilan gercek renkli marka
// logolari - PlatformLogo.tsx'teki SEFFAF/beyaz-siluet setinden (Discover/
// Stats gibi BASKA yerlerde de kullanildigi icin) BILEREK AYRI tutuluyor, bu
// sayede o setin kullanildigi diger ekranlar ETKILENMIYOR.
const GRID_LOGO_SOURCES: Record<string, any> = {
  youtube: require("../../assets/logos-grid/youtube.png"),
  netflix: require("../../assets/logos-grid/netflix.png"),
  hbomax: require("../../assets/logos-grid/hbomax.png"),
  twitch: require("../../assets/logos-grid/twitch.png"),
  icloud: require("../../assets/logos-grid/icloud.png"),
  disneyplus: require("../../assets/logos-grid/disney-plus.png"),
  primevideo: require("../../assets/logos-grid/prime-video.png"),
  drive: require("../../assets/logos-grid/drive.png"),
  web: require("../../assets/logos-grid/web.png"),
  webText: require("../../assets/logos-grid/web-text.png"),
  spotify: require("../../assets/logos-grid/spotify.png"),
  crunchyroll: require("../../assets/logos-grid/crunchyroll.png"),
  // VK kutucugu vkvideo.ru acar: logo da VK Video (sitenin kendi logosu).
  vk: require("../../assets/logos-grid/vk-video.png"),
};

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelect: (source: MediaSource) => void;
  /** Video dogal olarak bitip oylama acildiginda platform secme ekranini
   * (Netflix/Disney+ logo listesi) hic GOSTERMEDEN dogrudan "yakin/alakali
   * videolar" gorunumune (gercek YouTube'un kendi ilgili video onerileri)
   * gecmek icin - Rave'deki gibi. Bittigi anda gosterilecek videonun
   * YouTube id'si biliniyorsa oradan devam edilir, bilinmiyorsa (harici bir
   * platformdaysak) genel YouTube ana sayfasindan basliyoruz. Kullanici
   * yine de "‹ Geri" ile normal platform listesine donebilir. */
  relatedVideosFor?: string | null;
  /** Verilirse ekran dogrudan uygulama ici YouTube'da BU adresle acilir
   * (orn. oynaticidaki kanal baglantisina / YouTube logosuna dokunulunca). */
  youtubeStartUrl?: string | null;
  /** true ise Modal sarmalayicisi hic kullanilmaz, ic icerik dogrudan
   * (tam ekran bir TAB olarak, orn. "Oluştur" sekmesinde) render edilir -
   * RoomScreen.tsx'teki mevcut Modal kullanimini ETKILEMEZ (orada hic
   * verilmiyor, varsayilan false/undefined). */
  embedded?: boolean;
  /** "Oluştur" sekmesi (CreateRoomScreen.tsx) kucultulmus arama banner'ini
   * SADECE platform secme IZGARASINDAYKEN gostermek, alt ekranlardayken
   * (youtube/weburl/history/liked/external - ust barlari banner'in bindirme
   * bolgesiyle cakisiyor) GIZLEMEK icin - mod her degistiginde cagrilir. */
  onModeChange?: (mode: Mode) => void;
  /** Oda ekranindaki "+" kutusunda secili playlist (bos / muzik / dizi-film).
   * Verilirse ekran her acildiginda alttaki playlist bolumu bu sekmede
   * baslar; kullanici burada sekme degistirirse onPlaylistTabChange ile
   * kutudaki ikon da ayni playliste doner. */
  playlistTabOverride?: PlaylistTab;
  onPlaylistTabChange?: (tab: PlaylistTab) => void;
  /** true ise ekran dogrudan platform izgarasinda (playlist bolumunun
   * oldugu sayfa) acilir - "+" kutusundaki playlist ikonuna basili tutunca. */
  openOnPlaylist?: boolean;
}

export type PlaylistTab = "music" | "seriesFilm" | "empty";

type Mode = "grid" | "youtube" | "weburl" | "history" | "liked" | "external";

// Netflix/Disney+/Prime/HBO Max gibi DRM'li sitelerin bot/cihaz korumasi
// varsayilan WebView kimligini reddedebiliyor - gercek bir Android Chrome
// gibi gorunmek bu ilk engeli asma ihtimalini artirir (bkz.
// DrmWebViewPlayer.tsx AYNI User-Agent, orada da ayni sebeple var).
// ONEMLI: MASAUSTU (Windows) DEGIL, Android Chrome - cihaz GERCEKTEN Android
// oldugu icin Netflix'in web oynaticisi platformu Windows sanirsa masaustune
// ozel bir Widevine saglamlik (robustness) seviyesi istiyor, bu da Android
// WebView'in GERCEKTE sagladigi mobil seviyeyle uyusmayip videonun sonsuza
// kadar "yukleniyor" kalmasina yol acabiliyor - kullanici kendi hesabiyla
// girip Netflix'in NATIVE uygulamasi ayni cihazda sorunsuz oynatirken bile.
const ANDROID_CHROME_USER_AGENT =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

// Masaustu user-agent denemesi ise yaramadi - GERCEK masaustunde bile,
// hesaba girilmemis VE izleme gecmisi yoksa YouTube AYNI "Baslamak icin
// arama yapin" bos ekranini gosteriyor (bu YouTube'un normal, beklenen
// davranisi - mobil/masaustu farki degil). Bu yuzden YouTube WebView'i
// de diger platformlarla AYNI, Android/mobil kimligi (ANDROID_CHROME_USER_AGENT)
// kullaniyor.

// YouTube'un sayfa ICERIGI (WebView'in kendi arkaplani DEGIL, sayfa
// yuklendikten SONRAKI beyaz arkaplan) - YouTube'un pek cok sayfasi
// "Cihaz temasini kullan" (prefers-color-scheme) ayarina gore otomatik
// koyu temaya geciyor; sayfanin kendi scriptleri calismadan ONCE
// matchMedia'yi "koyu tema aktif" donecek sekilde yamaliyoruz, boylece
// YouTube giris yapilmadan da KENDI koyu temasini sececek sekilde
// aciliyor (deneysel - YouTube giris yapilmamis durumda bu ayari
// GORMEZDEN gelirse etkisi olmaz).
const YOUTUBE_DARK_THEME_JS = `
(function () {
  try {
    var mq = "(prefers-color-scheme: dark)";
    var origMatchMedia = window.matchMedia.bind(window);
    window.matchMedia = function (query) {
      var result = origMatchMedia(query);
      if (query === mq || (typeof query === "string" && query.indexOf("prefers-color-scheme") !== -1 && query.indexOf("dark") !== -1)) {
        try { Object.defineProperty(result, "matches", { get: function () { return true; } }); } catch (e) {}
      }
      return result;
    };
    document.cookie = "PREF=f6=40000000&f7=100; domain=.youtube.com; path=/; max-age=31536000";
  } catch (e) {}
})();
true;
`;

// DRM'li platformlarda GERCEK bir <video> etiketi belirene kadar (host
// GERCEKTEN bir seyi oynatmaya baslayana kadar) secim sayilmiyor - bu
// sayede YouTube'daki gibi, host odaya girmeden ONCE TEK BASINA gezinip
// izleyecegi seyi bulabiliyor; gezinme/cerez onay ekranlari ODAYA HIC
// YANSIMIYOR. URL kalibina (orn. "/watch/") GUVENMIYORUZ - her platformun
// kendi, degisebilen bir deseni var, ama hepsi oynatirken GERCEK bir
// <video> etiketi olusturur, bu yuzden platform-bagimsiz ve guvenilir.
// userAgent prop'u SADECE navigator.userAgent string'ini degistiriyor -
// navigator.userAgentData (Client Hints) bu degisiklige dahil DEGIL, cunku
// onu tarayici motorunun KENDISI dolduruyor. Bir site UA string'i tutarli
// gorunse bile userAgentData eksik/tutarsizsa bu "gommulu WebView" sinyali
// olarak algilanip bot korumasina takilabiliyor (bkz. DrmWebViewPlayer.tsx
// AYNI bayrak, ayni sebep - Google'in kendi WebView belgeleri bunu
// dogruluyor) - bu yuzden UA string'iyle TUTARLI bir userAgentData da
// taklit ediyoruz.
const USER_AGENT_DATA_PATCH_JS = `
(function () {
  try {
    if (!navigator.userAgentData && !Object.getOwnPropertyDescriptor(navigator, 'userAgentData')) {
      var brands = [
        { brand: "Chromium", version: "131" },
        { brand: "Google Chrome", version: "131" },
        { brand: "Not_A Brand", version: "24" }
      ];
      var uaData = {
        brands: brands,
        mobile: true,
        platform: "Android",
        toJSON: function () { return { brands: brands, mobile: true, platform: "Android" }; },
        getHighEntropyValues: function () {
          return Promise.resolve({
            brands: brands,
            mobile: true,
            platform: "Android",
            platformVersion: "14.0.0",
            architecture: "",
            model: "Pixel 8 Pro",
            uaFullVersion: "131.0.0.0",
            fullVersionList: brands
          });
        }
      };
      Object.defineProperty(navigator, "userAgentData", { get: function () { return uaData; }, configurable: true });
    }
  } catch (e) {}
})();
`;

// Netflix gibi platformlar userAgentData tutarli olsa BILE ayrica "Netflix
// uygulamayla daha guzel / mobil cihazda izlemek icin uygulama gerekir" diye
// DELIBERATE bir tam ekran tanitim karti gosterebiliyor - bu bir bot/DRM
// kontrolu DEGIL, kozmetik bir "once bunu gor" katmani (cogu sitede boyle
// tanitim kartlari ALTTAKI sayfayi/oynaticiyi engellemez, sadece ustune
// biner, bkz. DrmWebViewPlayer.tsx AYNI script). Bu yuzden bu karta BENZEYEN
// bir eleman bulursak gizleyip altinda gercek bir <video> olusuyor mu diye
// devam ediyoruz - deneysel, cihazda test edilmeli.
const APP_PROMO_DISMISS_JS = `
(function () {
  if (window.__lunaPromoDismiss) return;
  window.__lunaPromoDismiss = true;
  var PHRASES = [
    "daha güzel", "daha guzel", "uygulaması gerekir", "uygulamasi gerekir",
    "uygulamayı aç", "uygulamayi ac", "better in the app", "open the app",
    "get the app", "download the app", "use the app"
  ];
  function textMatches(el) {
    var t = (el.innerText || el.textContent || "").toLowerCase();
    if (!t || t.length > 400) return false;
    return PHRASES.some(function (p) { return t.indexOf(p) !== -1; });
  }
  function coversScreen(el) {
    var r = el.getBoundingClientRect();
    return r.width >= window.innerWidth * 0.8 && r.height >= window.innerHeight * 0.5;
  }
  function findOverlayAncestor(el) {
    var node = el;
    for (var i = 0; i < 6 && node; i++) {
      var style = window.getComputedStyle(node);
      if ((style.position === "fixed" || style.position === "absolute") && coversScreen(node)) return node;
      node = node.parentElement;
    }
    return null;
  }
  function sweep() {
    var all = document.querySelectorAll("div, section, main");
    for (var i = 0; i < all.length; i++) {
      if (!textMatches(all[i])) continue;
      var overlay = findOverlayAncestor(all[i]);
      if (overlay && overlay.style.display !== "none") {
        overlay.style.display = "none";
        document.documentElement.style.overflow = "";
        document.body.style.overflow = "";
      }
    }
  }
  // Sayfanin en basinda <html> henuz olmayabilir: observe() hata verirse
  // ayni metindeki SONRAKI kodlar (video koprusu vb.) hic calismazdi.
  try { sweep(); } catch (e) {}
  try {
    if (document.documentElement) new MutationObserver(function () { try { sweep(); } catch (e) {} }).observe(document.documentElement, { childList: true, subtree: true });
  } catch (e) {}
  setInterval(function () { try { sweep(); } catch (e) {} }, 1500);
  true;
})();
`;

const EXTERNAL_VIDEO_DETECT_JS = `
${USER_AGENT_DATA_PATCH_JS}
${APP_PROMO_DISMISS_JS}
${VIDEO_BRIDGE_JS}
(function () {
  if (window.__lunaVideoDetect) return;
  window.__lunaVideoDetect = true;
  // Akis sayfalarinda (X, VK ana sayfa vb.) videolar kaydirirken SESSIZ ve
  // KENDILIGINDEN oynar - bu "kullanici video secti" demek DEGILDIR. Video
  // ancak sesliyse ya da kullanici az once bir yere DOKUNDUYSA (kaydirma
  // degil) secilmis sayilir. Dokunma ani sayfa degisse de hatirlanir.
  var TAP_KEY = '__lunaLastTap';
  var tapStart = null;
  function markTap() {
    window.__lunaTapAt = Date.now();
    try { sessionStorage.setItem(TAP_KEY, String(window.__lunaTapAt)); } catch (e) {}
  }
  function lastTap() {
    var t = window.__lunaTapAt || 0;
    try { t = Math.max(t, Number(sessionStorage.getItem(TAP_KEY)) || 0); } catch (e) {}
    return t;
  }
  if (window === window.top) {
    document.addEventListener('touchstart', function (e) {
      var p = e.touches && e.touches[0];
      tapStart = p ? { x: p.clientX, y: p.clientY, at: Date.now() } : null;
    }, true);
    document.addEventListener('touchend', function (e) {
      var p = e.changedTouches && e.changedTouches[0];
      if (tapStart && p && Date.now() - tapStart.at < 600 && Math.abs(p.clientX - tapStart.x) < 12 && Math.abs(p.clientY - tapStart.y) < 12) markTap();
      tapStart = null;
    }, true);
    document.addEventListener('click', markTap, true);
  } else {
    // Cerceve icindeki dokunus da sayilir (oynaticinin kendi oynat dugmesi).
    document.addEventListener('click', function () { window.__lunaTapAt = Date.now(); }, true);
  }
  function chosen(v) {
    if (!v.muted && v.volume > 0) return true;
    var t = Math.max(lastTap(), window.__lunaTapAt || 0);
    return Date.now() - t < 10000;
  }
  var timer = setInterval(function () {
    var v = window.__lunaPickVideo();
    if (v && !v.paused && v.currentTime > 0.2 && chosen(v)) {
      clearInterval(timer);
      window.__lunaSendUp(JSON.stringify({ type: 'videoDetected' }));
    }
  }, 500);

  // --- Kapak resmi --------------------------------------------------
  // Kullanici listede bir videoya DOKUNDUGUNDA o kartin kucuk resmi
  // yakalanir (VK gibi siteler video sayfasinda kapak bilgisi vermiyor).
  // Sadece ana sayfada; resim adresi + dokunulan baglanti uygulamaya gider.
  function bgUrl(el) {
    try {
      var m = /url\\(["']?(https?:[^"')]+)["']?\\)/.exec(getComputedStyle(el).backgroundImage || '');
      return m ? m[1] : null;
    } catch (e) { return null; }
  }
  function thumbIn(root) {
    var best = null, bestArea = 0;
    var nodes = [root].concat([].slice.call(root.querySelectorAll('img,video,picture,div,span,a')).slice(0, 80));
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i], src = null;
      if (el.tagName === 'IMG') src = el.currentSrc || el.src;
      else if (el.tagName === 'VIDEO') src = el.poster;
      else src = bgUrl(el);
      if (!src || !/^https?:/i.test(src)) continue;
      var r = el.getBoundingClientRect();
      var area = r.width * r.height;
      // Kucuk kanal resimleri/simgeler kapak degildir.
      if (r.width < 120 || r.height < 60) continue;
      if (area > bestArea) { best = src; bestArea = area; }
    }
    return best;
  }
  window.__lunaThumbFor = function (target) {
    var a = target && target.closest ? target.closest('a[href]') : null;
    var node = a || target;
    for (var i = 0; i < 5 && node && node !== document.body; i++) {
      var t = thumbIn(node);
      if (t) return { url: t, href: a ? a.href : '' };
      node = node.parentElement;
    }
    return null;
  };
  function onTap(e) {
    try {
      var t = window.__lunaThumbFor(e.target);
      if (t) window.__lunaSendUp(JSON.stringify({ type: 'thumb', url: t.url, href: t.href }));
    } catch (err) {}
  }
  if (window === window.top) {
    document.addEventListener('touchstart', onTap, true);
    document.addEventListener('mousedown', onTap, true);
    // Sayfa basligi (video adi icin) - adres ya da baslik degistikce bildirilir.
    setInterval(function () {
      var key = document.title + '|' + location.href;
      if (document.title && window.__lunaLastTitle !== key) {
        window.__lunaLastTitle = key;
        window.__lunaSendUp(JSON.stringify({ type: 'title', title: document.title, page: location.href }));
      }
    }, 500);
    // --- Sayfadaki diger icerikler -----------------------------------
    // Kullanicinin KENDI hesabiyla actigi sayfada GORUNEN kartlar (or. bir
    // dizinin diger bolumleri): baglanti + ad + kucuk resim. Sadece ekranda
    // zaten gosterilen bilgi okunur; secilen icerikle birlikte odaya
    // gonderilir ve secme ekraninda oneri olur.
    function cardTitle(a) {
      var t = a.getAttribute('aria-label') || a.getAttribute('title') || '';
      if (!t) { var im = a.querySelector('img[alt]'); if (im) t = im.getAttribute('alt') || ''; }
      if (!t) t = (a.innerText || '').split('\\n')[0] || '';
      if (!t && a.parentElement) {
        var h = a.parentElement.querySelector('h1,h2,h3,h4,[class*="title" i]');
        if (h) t = (h.innerText || '').split('\\n')[0] || '';
      }
      return t.replace(/\\s+/g, ' ').trim().slice(0, 120);
    }
    window.__lunaCollectRelated = function () {
      var out = [], seen = {};
      var here = location.href.split('#')[0];
      var as = document.querySelectorAll('a[href]');
      for (var i = 0; i < as.length && out.length < 12; i++) {
        var a = as[i], href = a.href || '';
        if (!/^https:/i.test(href) || href.length > 1900) continue;
        var key = href.split('#')[0];
        if (key === here || seen[key]) continue;
        try { if (new URL(href).hostname.split('.').slice(-2).join('.') !== location.hostname.split('.').slice(-2).join('.')) continue; } catch (e) { continue; }
        var cover = thumbIn(a);
        // Resim baglantinin DISINDA, ayni kartin icinde olabilir (kartta tek baglanti varsa).
        if (!cover) {
          var box = a.parentElement;
          for (var k = 0; k < 2 && box && !cover; k++) {
            if (box.querySelectorAll('a[href]').length <= 2) cover = thumbIn(box);
            box = box.parentElement;
          }
        }
        if (!cover || cover.length > 1900) continue;
        var title = cardTitle(a);
        if (!title) continue;
        seen[key] = 1;
        out.push({ url: href, label: title, coverUrl: cover });
      }
      return out;
    };
    setInterval(function () {
      try {
        var items = window.__lunaCollectRelated();
        var key = location.href + '|' + items.length + '|' + (items[0] ? items[0].url : '');
        if (items.length >= 2 && window.__lunaLastRelated !== key) {
          window.__lunaLastRelated = key;
          window.__lunaSendUp(JSON.stringify({ type: 'related', page: location.href, items: items }));
        }
      } catch (err) {}
    }, 2000);
    // Sayfa kendi kapagini veriyorsa (og:image) o da bildirilir.
    setInterval(function () {
      var m = document.querySelector('meta[property="og:image"],meta[name="twitter:image"]');
      var c = m && m.getAttribute('content');
      if (c && /^https?:/i.test(c) && window.__lunaLastOg !== c + location.href) {
        window.__lunaLastOg = c + location.href;
        window.__lunaSendUp(JSON.stringify({ type: 'pageCover', url: c, page: location.href }));
      }
    }, 1000);
    // Sayfaya GOMULU YouTube videosu: ekranda en cok gorunen YouTube
    // cercevesinin video numarasi bildirilir (yoksa bos). Sayfa odaya
    // gonderilirken bu video uygulamanin kendi YouTube oynaticisiyla acilir.
    setInterval(function () {
      var best = '', bestArea = 0;
      var own = false;
      var vs = document.querySelectorAll('video');
      for (var k = 0; k < vs.length; k++) if (vs[k].readyState >= 1 && vs[k].getBoundingClientRect().width >= 200) own = true;
      if (!own) {
        var fs = document.querySelectorAll('iframe[src]');
        for (var i = 0; i < fs.length; i++) {
          var m = /^https?:\\/\\/(?:www\\.)?youtube(?:-nocookie)?\\.com\\/embed\\/([a-zA-Z0-9_-]{11})/.exec(fs[i].src || '');
          if (!m) continue;
          var r = fs[i].getBoundingClientRect();
          var w = Math.min(r.right, window.innerWidth) - Math.max(r.left, 0);
          var h = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
          if (r.width < 200 || w <= 0 || h <= 0) continue;
          if (w * h > bestArea) { bestArea = w * h; best = m[1]; }
        }
      }
      var key = best + '|' + location.href;
      if (window.__lunaLastYt !== key) {
        window.__lunaLastYt = key;
        window.__lunaSendUp(JSON.stringify({ type: 'ytEmbed', id: best, page: location.href }));
      }
    }, 1000);
  }
  true;
})();
`;

interface WebTab {
  id: number;
  sourceUrl: string;
  currentUrl: string;
  title: string | null;
  canGoBack: boolean;
  canGoForward: boolean;
}
const DRIVE_SKIP_CONFIRM_KEY = "drive_skip_share_confirm";
const MAX_WEB_TABS = 5;
const NEW_TAB_URL = "https://www.google.com";

interface GridItem {
  key: string;
  label: string;
  logo: (typeof EXTERNAL_PLATFORMS)[number]["logo"] | "youtube" | "web";
}

const externalItems: GridItem[] = EXTERNAL_PLATFORMS.map((p) => ({ key: p.key, label: p.label, logo: p.logo }));
function ext(key: string): GridItem {
  return externalItems.find((i) => i.key === key)!;
}
// Prime ve Disney+ BILINCLI olarak ayni satirda yan yana - ikisinin de
// yazi govdesi gercekten AYNI HIZADA gorunsun diye kendi gorsellerine
// asimetrik dolgu eklendi (bkz. PlatformLogo.tsx).
// Marka isimleri (YouTube/Web) cevrilmiyor - "Gecmis"/"Begenilenler" ise
// dil degisiminde guncellensin diye bir fonksiyonla (sabit degil) uretiliyor.
function getAllItems(t: (key: string) => string): GridItem[] {
  return [
    { key: "youtube", label: "YouTube", logo: "youtube" },
    // Netflix karti KALDIRILDI: Netflix uygulama ici tarayicida oynatmiyor
    // (telefon kimliginde "uygulama gerekir" duvari; masaustu kimliginde
    // M7121-1957-205064 hatasi ve oturum kapatma - cihazda goruldu).
    // Yerine, cihazda calistigi gorulen Prime Video cekildi.
    ext("prime"),
    ext("hbomax"),
    ext("twitch"),
    ext("disney"),
    { key: "web", label: "Web", logo: "web" },
    ext("drive"),
    // iCloud karti KALDIRILDI: Apple, iCloud'daki videoyu baskalarina
    // izletmenin resmi bir yolunu sunmuyor (Drive baglantisi yalnizca
    // indirtir, ortak album 15 dakikayla sinirli). Yerine VK Video cekildi.
    ext("vk"),
    ext("spotify"),
    ext("crunchyroll"),
    // X icin ayri bir kart YOK - zaten "Web" ile x.com linki yapistirilinca
    // ayni sekilde acilabiliyor (EXTERNAL_PLATFORMS'ta "x" hala duruyor, o
    // sayede Web'den girilen bir X linki de dogru rozet/logo ile eslesiyor,
    // bkz. RoomCard.tsx/RoomPreviewScreen.tsx domain eslestirme).
  ];
}

// Sık Kullanılanlar kutusundaki bir kisayolun ikonu - sunucudan domain'in
// GERCEK (renkli) favicon'unu ceker (bkz. server favicon-raw, faviconBadge.ts
// getRawFavicon); cekilemezse (404/ag hatasi) domain'in ilk harfini notr bir
// rozette gosterir. Kullanici: "yalnızca gerçek site isimleri ve gerçek
// logolar kullanılmalı".
function QuickSiteFavicon({ domain }: { domain: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <View style={styles.quickSiteIcon}>
        <Text style={styles.quickSiteLetter}>{domain[0]?.toUpperCase() || "?"}</Text>
      </View>
    );
  }
  return (
    <View style={styles.quickSiteIcon}>
      <Image
        source={{ uri: `${SERVER_URL}/favicon-raw?domain=${encodeURIComponent(domain)}` }}
        style={styles.quickSiteFaviconImg}
        resizeMode="contain"
        onError={() => setFailed(true)}
      />
    </View>
  );
}

/** Rave'in gercek "ne izlemek istersin" ekranina benzer TAM SAYFA ekran -
 * degrade arka plan + ust arama cubugu + 2 sutunlu marka logosu listesi.
 * Link yapistirma YOK - YouTube secildiginde uygulama icinde GERCEK YouTube
 * gezinilir (WebView), host normal sekilde bir videoya dokunur dokunmaz o
 * videonun basligi otomatik cekilip odanin/kartin ismi olur. Netflix/Prime/
 * Disney+/HBO Max/Twitch gibi DRM'li platformlarda da AYNI mantik: platforma
 * dokununca host odaya HENUZ girmeden, TEK BASINA (kimse gormeden) o
 * platformun GERCEK sitesinde gezinir - cerez onayi/arama/menu gezintisi
 * odaya hic yansimaz. Host GERCEKTEN bir seyi oynatmaya baslayip bir <video>
 * etiketi belirince (bkz. EXTERNAL_VIDEO_DETECT_JS - URL kalibina degil,
 * platform-bagimsiz bu sinyale guveniyoruz) o anki sayfa host'un "secimi"
 * sayilir, oda o noktadan acilir ve SENKRON (play/pause/saniye) oradan
 * itibaren kurulur (bkz. DrmWebViewPlayer.tsx). Isim/kapak sorma adimi hala
 * YOK - DRM'li platformlarda video basligini uygulama icinden GOREMEDIGIMIZ
 * icin (bkz. MediaPlayer.tsx aciklamasi) oda/kart ismi platformun kendi adi
 * olarak kalir. */
export default function MediaPickerSheet({
  visible,
  onClose,
  onSelect,
  relatedVideosFor,
  youtubeStartUrl,
  playlistTabOverride,
  onPlaylistTabChange,
  openOnPlaylist,
  embedded,
  onModeChange,
}: Props) {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>("grid");

  useEffect(() => {
    onModeChange?.(mode);
    // onModeChange KASITLI olarak bagimlilik dizisine eklenmedi - cagiran
    // taraf (CreateRoomScreen.tsx) her render'da YENI bir fonksiyon
    // gecebilir, bu SADECE mod GERCEKTEN degistiginde tetiklenmeli.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);
  const [search, setSearch] = useState("");
  const [webUrlInput, setWebUrlInput] = useState("");
  const [loadingTitle, setLoadingTitle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Kullanici: "tam profesyonel bir mini tarayıcı olmalı" - "Web" artik tek
  // seferlik bir link kutusu DEGIL, host linki yazip GERCEKTEN gezinebilir
  // (WebView), istedigi sayfada durup "Bu Sayfayı Seç" diyebilir. webBrowsing
  // false iken adres cubugu+bos karsilama ekrani, true olunca - kullanici:
  // "Google sayfasının üstünde bunu görmek istemiyorum" (Rave'deki gibi,
  // uzerinde HICBIR cubuk olmadan) - adres cubugu TAMAMEN kalkip SADECE
  // tam ekran WebView + "Bu Sayfayı Seç" gosterilir (youtube/external
  // modlarindaki AYNI sade gorunum).
  const [webBrowsing, setWebBrowsing] = useState(false);
  const [webCurrentUrl, setWebCurrentUrl] = useState<string | null>(null);
  // Tarayici cubugu (geri/ileri/yenile/adres/yukleniyor) - WebView'e verilen
  // adres (webSourceUrl) gezinirken DEGISMEZ; yalnizca kullanici adres
  // cubugundan yeni bir yere gidince degisir. (Gezinilen adresi "source"a
  // geri yazmak sayfayi bir daha yukletir ve geri/ileri gecmisini bozardi.)
  const [webSourceUrl, setWebSourceUrl] = useState<string | null>(null);
  const [webCanGoBack, setWebCanGoBack] = useState(false);
  const [webCanGoForward, setWebCanGoForward] = useState(false);
  const [webLoading, setWebLoading] = useState(false);
  const [webProgress, setWebProgress] = useState(0);
  const [webAddressText, setWebAddressText] = useState("");
  const [webAddressFocused, setWebAddressFocused] = useState(false);
  // Gercek sayfa basligi (navState.title) - oda ismi icin ayrica sunucuya
  // sorup (fetchWebPageTitle) beklemek yerine, zaten yuklenmis olan sayfanin
  // GERCEK <title>'ini dogrudan kullaniyoruz (daha hizli, CORS riski yok).
  const [webPageTitle, setWebPageTitle] = useState<string | null>(null);
  const webViewRef = useRef<WebView<{}>>(null);
  // SEKMELER: acik (gorunen) sekmenin durumu yukaridaki web* degiskenlerinde
  // durur; arka plandaki sekmeler burada saklanir. Her sekmenin kendi
  // WebView'i acik kalir (gizli), boylece sekmeye donunce sayfa bastan
  // yuklenmez. Bellek icin en fazla MAX_WEB_TABS sekme.
  const [bgTabs, setBgTabs] = useState<WebTab[]>([]);
  const [activeTabId, setActiveTabId] = useState(1);
  const [tabsOpen, setTabsOpen] = useState(false);
  const [tabLimitHit, setTabLimitHit] = useState(false);
  const tabSeqRef = useRef(1);
  const tabRefs = useRef<Record<number, WebView<{}> | null>>({});
  const externalWebViewRef = useRef<WebView>(null);
  const detectedVideoRef = useRef<string | null>(null);
  // Secilen DRM'li platform (Netflix/Disney+ vb.) - "external" modunda
  // gezinme WebView'inin hangi adresten baslayacagini ve secim aninda
  // hangi isimle oda acilacagini belirler.
  const [externalPlatform, setExternalPlatform] = useState<{ label: string; url: string } | null>(null);
  // "external" modundaki WebView'in O ANKI adresi - video algilaninca
  // (EXTERNAL_VIDEO_DETECT_JS) secim olarak bu adres kullanilir, platformun
  // genel ana sayfasi degil (host navigasyonunu TAKIP eder).
  const externalCurrentUrlRef = useRef<string | null>(null);
  // Platform sayfasinin gercek basligi (odadaki video adi icin) ve adresten
  // tanima (bkz. isVideoPageUrl) icin bekleyen zamanlayici.
  const externalTitleRef = useRef<string | null>(null);
  const externalListTitleRef = useRef<string | null>(null);
  // Kapak: listede dokunulan kartin resmi ("thumb") ve sayfanin kendi
  // kapagi ("pageCover") - bkz. EXTERNAL_VIDEO_DETECT_JS.
  const tappedThumbRef = useRef<{ url: string; href: string; at: number } | null>(null);
  const pageCoverRef = useRef<{ url: string; page: string } | null>(null);
  const pageTitleRef = useRef<{ title: string; page: string } | null>(null);
  // Prime Video: son gezilen ICERIK sayfasinin adi ve kapagi. Oynatici o
  // sayfanin ustunde acilir (adres degisebilir ya da ayni kalir), bu yuzden
  // ad/kapak adres eslesmesiyle degil icerik kimligiyle hatirlanir.
  const primeInfoRef = useRef<{ id: string; title?: string; cover?: string } | null>(null);
  // Son gezilen sayfada gorunen diger icerikler (bkz. __lunaCollectRelated).
  // Oynatma sayfasinin kendisinde liste olmayabilir (tam ekran oynatici) -
  // o yuzden AYNI sitede en son gorulen liste kullanilir.
  const relatedRef = useRef<{ page: string; items: { url: string; label: string; coverUrl?: string }[] } | null>(null);
  function relatedFor(url: string) {
    const r = relatedRef.current;
    if (!r) return undefined;
    const site = (u: string) => {
      try {
        return new URL(u).hostname.split(".").slice(-2).join(".");
      } catch {
        return "";
      }
    };
    if (!site(url) || site(url) !== site(r.page)) return undefined;
    const items = r.items.filter((x) => x.url.split("#")[0] !== url.split("#")[0]);
    return items.length > 0 ? items : undefined;
  }
  function notePrime(page: string, patch: { title?: string; cover?: string }) {
    const id = primeDetailId(page);
    if (!id) return;
    const cur = primeInfoRef.current;
    primeInfoRef.current = cur && cur.id === id ? { ...cur, ...patch } : { id, ...patch };
  }
  const listTitlesRef = useRef<Set<string>>(new Set());
  const titleWaitRef = useRef(0);
  // Sayfada ekranda gorunen GOMULU YouTube videosu (bkz. EXTERNAL_VIDEO_DETECT_JS).
  const ytEmbedRef = useRef<{ id: string; page: string } | null>(null);
  function embeddedYouTubeFor(url: string): string | null {
    const e = ytEmbedRef.current;
    const base = (u: string) => u.split("#")[0];
    return e && e.id && base(e.page) === base(url) ? e.id : null;
  }
  function handleCoverMessage(data: any) {
    if (data?.type === "related" && Array.isArray(data.items)) {
      const items = data.items
        .filter((x: any) => x && typeof x.url === "string" && typeof x.label === "string" && x.label)
        .slice(0, 12)
        .map((x: any) => ({ url: String(x.url), label: String(x.label).slice(0, 120), coverUrl: typeof x.coverUrl === "string" ? x.coverUrl : undefined }));
      if (items.length >= 2) relatedRef.current = { page: String(data.page || ""), items };
      return;
    }
    if (data?.type === "ytEmbed") {
      ytEmbedRef.current = typeof data.id === "string" && /^[a-zA-Z0-9_-]{11}$/.test(data.id) ? { id: data.id, page: String(data.page || "") } : null;
      return;
    }
    if (data?.type === "title" && typeof data.title === "string") {
      const page = String(data.page || "");
      pageTitleRef.current = { title: data.title, page };
      notePrime(page, { title: data.title });
      // Video sayfasi OLMAYAN sayfalarin basliklari (liste/ana sayfa) video adi degildir.
      if (!isVideoPageUrl(page)) listTitlesRef.current.add(data.title);
      return;
    }
    if (typeof data?.url !== "string" || data.url.length > 1900) return;
    if (data.type === "thumb") tappedThumbRef.current = { url: data.url, href: String(data.href || ""), at: Date.now() };
    else if (data.type === "pageCover") {
      pageCoverRef.current = { url: data.url, page: String(data.page || "") };
      notePrime(String(data.page || ""), { cover: data.url });
    }
  }
  // Secilen sayfa icin kapak: dokunulan kart AYNI videoya gidiyorsa onun
  // resmi (video kimligi/yolu adreste geciyorsa); yoksa sayfanin kendi kapagi.
  function coverForPage(url: string): string | undefined {
    const path = (u: string) => {
      try {
        return new URL(u).pathname;
      } catch {
        return "";
      }
    };
    const thumb = tappedThumbRef.current;
    if (thumb) {
      const p = path(thumb.href);
      const id = /video-?\d+_\d+/.exec(thumb.href)?.[0];
      const same = (id && url.includes(id)) || (p.length > 1 && path(url) === p);
      // Baglantisi okunamayan kart: son 20 sn icinde dokunulduysa kabul.
      if (same || (!thumb.href && Date.now() - thumb.at < 20000)) return thumb.url;
    }
    const pc = pageCoverRef.current;
    if (pc && path(pc.page) === path(url) && path(url).length > 1) return pc.url;
    return undefined;
  }
  const autoPageTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoPageUrlRef = useRef<string | null>(null);
  function cancelAutoPage() {
    if (autoPageTimerRef.current) clearTimeout(autoPageTimerRef.current);
    autoPageTimerRef.current = null;
    autoPageUrlRef.current = null;
    titleWaitRef.current = 0;
  }
  // Video sayfasina gelindi (adresinden tanindi): baslik gelsin diye kisa bir
  // sure bekleyip sayfayi odaya aktarir. Ayni sayfa icin bir kez calisir;
  // sayfa icindeki algilama kodu daha once yakalarsa o kazanir.
  function scheduleAutoPage(url: string, select: () => void) {
    if (!isVideoPageUrl(url) || autoPageUrlRef.current === url) return;
    cancelAutoPage();
    autoPageUrlRef.current = url;
    autoPageTimerRef.current = setTimeout(() => {
      autoPageTimerRef.current = null;
      select();
    }, 1500);
  }
  useEffect(() => cancelAutoPage, []);
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [likedItems, setLikedItems] = useState<HistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  // Grid ekraninin altindaki playlist sekme cubugu (Muzik/Dizi-Film/Bos) -
  // Muzik/Dizi-Film ayni gercek izleme gecmisi verisini (get_user_room_history)
  // media linkine gore sinifllandirarak kullanir - get_user_platform_stats
  // RPC'sindeki ayni domain sezgisiyle (spotify.com = muzik, geri kalani
  // dizi/film). "Bos playlist" ise CIHAZ BAZLI ayri bir url listesi
  // (blankPlaylist.ts) - bir oda acilirken/secilirken SECILEN videonun url'si
  // buraya eklenir, o video dogal olarak bitince (bkz. RoomScreen.tsx
  // room.poll gecisi) kaldirilir, yani "su an kuyrukta/izlenmekte olan"
  // videolari gosterir.
  const [playlistTab, setPlaylistTab] = useState<PlaylistTab>(playlistTabOverride ?? "empty");
  const [playlistHistory, setPlaylistHistory] = useState<HistoryItem[]>([]);
  const [loadingPlaylist, setLoadingPlaylist] = useState(false);
  const [blankPlaylistUrls, setBlankPlaylistUrls] = useState<Set<string>>(new Set());
  // Dizi/Film playlist'inde izlenip BITIRILEN bir video artik "izlenecekler"
  // listesinde gorunmemeli - bkz. RoomScreen.tsx markMediaWatched (ayni
  // room.poll gecis ani, blankPlaylist'ten kaldirmayla AYNI yerde).
  const [watchedMediaUrls, setWatchedMediaUrls] = useState<Set<string>>(new Set());
  // Profildeki Gecmis/Begenilenler kartlarindaki uc nokta menusuyle AYNI
  // davranis (bkz. UserProfileScreen.tsx renderVideoMenu) - "Gorunurluk
  // Degistir" satiri BILEREK YOK (bu ekranda host'un KENDI gecmisi disinda
  // bir sey yok, gorunurluk kavrami gecerli degil). Sabitleme AYNI cihaz
  // bazli depoyu (pinnedHistory.ts) paylasir, boylece profilde sabitlenen
  // bir video burada da sabit gorunur.
  const [pinnedPlaylistEventIds, setPinnedPlaylistEventIds] = useState<Set<string>>(new Set());
  const [playlistMenuTarget, setPlaylistMenuTarget] = useState<string | null>(null);
  const [playlistMenuShowAddTo, setPlaylistMenuShowAddTo] = useState(false);
  // Bir sekmenin ikonuna o sekme ZATEN ACIKKEN tekrar basilinca acilan kucuk
  // kutu - "Playlist'i Oynat" ve "Sifirla" secenekleri. Muzik'te "Oynat" en
  // son kaldigimiz yerden/basa donerek devam eder (bkz.
  // musicPlaylistPosition.ts), "Sifirla" kaldigimiz yeri unutur. Dizi/Film ve
  // Bos'ta "Oynat" listenin ILK ogesini acar, "Sifirla" ise Dizi/Film'de
  // izlenip dusen videolari geri getirir, Bos'ta kuyrugu komple bosaltir.
  const [musicQuickMenuOpen, setMusicQuickMenuOpen] = useState(false);
  const [seriesFilmQuickMenuOpen, setSeriesFilmQuickMenuOpen] = useState(false);
  const [blankQuickMenuOpen, setBlankQuickMenuOpen] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setMyUserId(data.user?.id ?? null));
    getPinnedEventIds().then(setPinnedPlaylistEventIds);
    getBlankPlaylistUrls().then(setBlankPlaylistUrls);
    getWatchedMediaUrls().then(setWatchedMediaUrls);
  }, []);

  useEffect(() => {
    if (!myUserId) return;
    setLoadingPlaylist(true);
    getSocket().emit("user:roomHistory", { userId: myUserId }, (res: any) => {
      setLoadingPlaylist(false);
      if (res?.ok) setPlaylistHistory(res.history);
    });
  }, [myUserId]);

  async function togglePinPlaylistItem(eventId: string) {
    const ids = await togglePinnedEvent(eventId);
    setPinnedPlaylistEventIds(new Set(ids));
  }

  function confirmRemovePlaylistItem(item: HistoryItem) {
    showAlert(t("userProfile.removeFromHistoryTitle"), t("userProfile.removeFromHistoryBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("userProfile.removeFromHistory"),
        style: "destructive",
        onPress: () => setPlaylistHistory((prev) => prev.filter((h) => h.eventId !== item.eventId)),
      },
    ]);
  }


  const musicPlaylist = useMemo(
    () => playlistHistory.filter((item) => (item.mediaUrl || "").toLowerCase().includes("spotify.com")),
    [playlistHistory]
  );
  const seriesFilmPlaylist = useMemo(
    () =>
      playlistHistory.filter(
        (item) => !(item.mediaUrl || "").toLowerCase().includes("spotify.com") && !(item.mediaUrl && watchedMediaUrls.has(item.mediaUrl))
      ),
    [playlistHistory, watchedMediaUrls]
  );
  const blankPlaylist = useMemo(
    () => playlistHistory.filter((item) => !!item.mediaUrl && blankPlaylistUrls.has(item.mediaUrl)),
    [playlistHistory, blankPlaylistUrls]
  );
  const activePlaylistItemsRaw =
    playlistTab === "music" ? musicPlaylist : playlistTab === "seriesFilm" ? seriesFilmPlaylist : blankPlaylist;
  // Sabitlenenler (diger siralamayi BOZMADAN) listenin basina gelir - profildeki
  // historyList/likedHistorySorted ile AYNI desen.
  const activePlaylistItems = [...activePlaylistItemsRaw].sort(
    (a, b) => Number(pinnedPlaylistEventIds.has(b.eventId)) - Number(pinnedPlaylistEventIds.has(a.eventId))
  );

  // "Playlist'i Oynat" - en son kaldigimiz parcadan (bkz.
  // musicPlaylistPosition.ts) bir SONRAKI parcayi, playlist bittiyse (ya da
  // hic calinmamissa) BASTAN baslatir - musicPlaylist'in KENDI sirasi (pin
  // sirasi DEGIL) kullanilir, "playlist sirasi" pinlemeden etkilenmesin diye.
  async function playMusicPlaylist() {
    const orderedUrls = musicPlaylist.map((item) => item.mediaUrl).filter((url): url is string => !!url);
    const lastPlayedUrl = await getLastPlayedMusicUrl();
    const nextUrl = getNextMusicTrackUrl(orderedUrls, lastPlayedUrl);
    if (!nextUrl) return;
    const nextItem = musicPlaylist.find((item) => item.mediaUrl === nextUrl);
    if (nextItem) selectHistoryItem(nextItem);
  }

  async function resetMusicPlaylist() {
    await resetLastPlayedMusicUrl();
  }

  function playSeriesFilmPlaylist() {
    if (seriesFilmPlaylist.length === 0) return;
    selectHistoryItem(seriesFilmPlaylist[0]);
  }

  async function resetSeriesFilmPlaylist() {
    await clearWatchedMedia();
    setWatchedMediaUrls(new Set());
  }

  function playBlankPlaylist() {
    if (blankPlaylist.length === 0) return;
    selectHistoryItem(blankPlaylist[0]);
  }

  async function resetBlankPlaylist() {
    await clearBlankPlaylist();
    setBlankPlaylistUrls(new Set());
  }

  useEffect(() => {
    if (visible && relatedVideosFor !== undefined) {
      // Oylama acikken de buyutec PLATFORM SECME ekranini acar (kullanici
      // istegi) - eskiden dogrudan YouTube aciliyordu. Platformlardan
      // YouTube secilirse biten videonun ilgili videolari yine oradan acilir
      // (bkz. asagida WebView adresi).
      // WebView ilk acilista biten videonun izleme sayfasina gidiyor - bu
      // ilk navigasyonu "secim" sanip hemen ayni videoyu tekrar
      // oylamasin diye zaten "gorulmus" sayiyoruz, sadece GERCEKTEN
      // BASKA bir ilgili videoya dokunulursa secim sayilacak.
      detectedVideoRef.current = relatedVideosFor;
    }
  }, [visible, relatedVideosFor]);

  useEffect(() => {
    if (visible && youtubeStartUrl) {
      setMode("youtube");
      // Acilis adresi bir video sayfasiysa o video "secim" sayilmasin.
      detectedVideoRef.current = youtubeStartUrl.match(/[?&]v=([a-zA-Z0-9_-]{11})/)?.[1] ?? null;
    }
  }, [visible, youtubeStartUrl]);

  useEffect(() => {
    if (!visible) return;
    if (playlistTabOverride) setPlaylistTab(playlistTabOverride);
    if (openOnPlaylist) {
      setMode("grid");
      getBlankPlaylistUrls().then(setBlankPlaylistUrls);
    }
  }, [visible, openOnPlaylist, playlistTabOverride]);

  useEffect(() => {
    if (visible) onPlaylistTabChange?.(playlistTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playlistTab]);

  const visibleItems = useMemo(
    () => getAllItems(t).filter((i) => i.label.toLowerCase().includes(search.trim().toLowerCase())),
    [search, t]
  );
  // Her SUTUN dikey 3 kart; yatay kaydirma sutun sutun ilerler (ekranda 3 sutun, son sutunda en fazla 2 bos hucre).
  const gridColumns = useMemo(() => {
    const columns: GridItem[][] = [];
    for (let i = 0; i < visibleItems.length; i += 3) columns.push(visibleItems.slice(i, i + 3));
    return columns;
  }, [visibleItems]);
  const [gridWidth, setGridWidth] = useState(() => Dimensions.get("window").width - 40);
  const gridColW = gridWidth / 3;

  function reset() {
    setMode("grid");
    setSearch("");
    setWebUrlInput("");
    setLoadingTitle(false);
    setError(null);
    detectedVideoRef.current = null;
    setExternalPlatform(null);
    externalCurrentUrlRef.current = null;
    setWebBrowsing(false);
    setWebCurrentUrl(null);
    setWebPageTitle(null);
  }

  function handleClose() {
    reset();
    onClose();
  }

  function handleBack() {
    cancelAutoPage();
    externalTitleRef.current = null;
    setError(null);
    detectedVideoRef.current = null;
    setExternalPlatform(null);
    externalCurrentUrlRef.current = null;
    setWebBrowsing(false);
    setBgTabs([]);
    setTabsOpen(false);
    setTabLimitHit(false);
    tabRefs.current = {};
    setWebCurrentUrl(null);
    setWebSourceUrl(null);
    setWebCanGoBack(false);
    setWebCanGoForward(false);
    setWebLoading(false);
    setWebAddressFocused(false);
    setWebPageTitle(null);
    setWebUrlInput("");
    setMode("grid");
  }

  // Android GERI tusu ("Olustur" sekmesi): platform ekranindayken baska
  // sekmeye atmak yerine platform listesine doner.
  useAndroidBack(Boolean(embedded) && mode !== "grid", handleBack);

  // DRM'li platformun (Netflix/Disney+ vb.) gezinme WebView'inde GERCEK bir
  // <video> etiketi belirince (bkz. EXTERNAL_VIDEO_DETECT_JS) cagrilir - o an
  // host'un durdugu sayfa (externalCurrentUrlRef, platformun genel ana
  // sayfasi DEGIL) secim olarak kullanilir.
  // "Video adi - VK Video" / "... | RUTUBE" gibi basliklardan site adini atar.
  // Secilen sayfanin video adi: sayfanin KENDI bildirdigi baslik (bkz.
  // EXTERNAL_VIDEO_DETECT_JS "title") o sayfaya aitse ve bir liste/ana sayfa
  // basligi degilse kullanilir.
  function titleForPage(url: string, siteLabel: string): string | null {
    const path = (u: string) => {
      try {
        return new URL(u).pathname;
      } catch {
        return "";
      }
    };
    const pt = pageTitleRef.current;
    if (!pt || path(pt.page) !== path(url) || listTitlesRef.current.has(pt.title)) return null;
    return cleanPageTitle(pt.title, siteLabel);
  }
  function handleExternalVideoDetected() {
    if (!externalPlatform) return;
    cancelAutoPage();
    const url = externalCurrentUrlRef.current || externalPlatform.url;
    if (selectDriveLink(url)) return;
    const yt = embeddedYouTubeFor(url);
    if (yt) {
      void selectYouTubeVideo(yt);
      return;
    }
    // Acik video sitelerinde sayfanin kendi basligi video adidir; DRM'li
    // platformlarda (video sayfasi kalibi yok) platform adi kalir. Baslik
    // adresten biraz sonra degistigi icin kisa sureli birkac kez beklenir.
    // Prime Video: ad ve kapak, son gezilen icerik sayfasindan alinir
    // (oynatilan adres baska bir icerigin sayfasi DEGILSE).
    if (isPrimeUrl(url)) {
      const info = primeInfoRef.current;
      const here = primeDetailId(url);
      const mine = info && (!here || here === info.id) ? info : null;
      titleWaitRef.current = 0;
      onSelect({
        type: "external",
        url,
        label: (mine && cleanPageTitle(mine.title, externalPlatform.label)) || externalPlatform.label,
        coverUrl: mine?.cover || coverForPage(url),
        related: relatedFor(url),
      });
      handleClose();
      return;
    }
    const title = isVideoPageUrl(url) ? titleForPage(url, externalPlatform.label) : null;
    if (!title && isVideoPageUrl(url) && titleWaitRef.current < 5) {
      titleWaitRef.current += 1;
      autoPageTimerRef.current = setTimeout(handleExternalVideoDetected, 500);
      return;
    }
    titleWaitRef.current = 0;
    onSelect({ type: "external", url, label: title || externalPlatform.label, coverUrl: coverForPage(url), related: relatedFor(url) });
    handleClose();
  }

  // YouTube gezinme WebView'i her URL degisiminde bunu cagirir - "izle"
  // sayfasina gelindigi an (host gercekten bir videoya dokundugunda) video
  // ID'sini yakalayip basligini otomatik ceker, host'un link yapistirmasina
  // ya da isim yazmasina hic gerek kalmaz.
  async function handleYouTubeNavigation(url: string) {
    if (loadingTitle) return;
    const videoId = extractYouTubeId(url);
    if (!videoId || videoId === detectedVideoRef.current) return;
    detectedVideoRef.current = videoId;
    await selectYouTubeVideo(videoId);
  }
  async function selectYouTubeVideo(videoId: string) {
    if (loadingTitle) return;
    setLoadingTitle(true);
    const [meta, durationSeconds] = await Promise.all([fetchYouTubeMeta(videoId), fetchYouTubeDuration(videoId)]);
    setLoadingTitle(false);
    onSelect({
      type: "youtube",
      url: videoId,
      label: meta.title || t("mediaPicker.youtubeFallbackTitle"),
      channelName: meta.channelName || undefined,
      durationSeconds: durationSeconds ?? undefined,
    });
    handleClose();
  }

  // Platforma dokununca YouTube'daki gibi ONCE uygulama ICINDE (odaya
  // girmeden) o platformun GERCEK sitesinde gezinilir - isim/kapak sormadan
  // oda ancak host GERCEKTEN bir seyi oynatmaya baslayinca acilir (bkz.
  // handleExternalVideoDetected), oda/kart adi platformun kendi adi olarak
  // kalir (DRM'li platformlarda uygulama icinden gercek video basligini
  // goremedigimiz icin). Netflix/Prime/Disney+/HBO Max (drmLocked) de AYNI
  // gezinmeyi dener artik - gercek bir watch-party uygulamasinin (Rave)
  // ekran goruntuleriyle dogrulandigi uzere bu platformlar bazi cihazlarda
  // GERCEKTEN bir WebView icinde oynayabiliyor (onceki "WebView'de asla
  // oynamiyorlar" varsayimimiz YANLISTI - bkz. DrmWebViewPlayer.tsx
  // USER_AGENT_DATA_PATCH_JS, asil eksik userAgentData/Client Hints
  // tutarsizligiydi). Gezinme sirasinda video hic algilanmazsa host yine de
  // kacis kapisi butonuyla platformun kendi uygulamasina gecebilir (bkz.
  // asagidaki "external" render dalindaki buton).
  // Google Drive'dan video secme: sunucudaki sayfa (server/src/drivePickPage.ts)
  // telefonun tarayicisinda acilir. Kullanici Google ile girer, Google'in
  // kendi penceresinden bir video secer, paylasimi ONAYLAR; sayfa dosyanin
  // kimligi ve adiyla uygulamaya geri doner. Google anahtari uygulamaya da
  // sunucuya da ulasmaz.
  const drivePickingRef = useRef(false);
  async function startDrivePick() {
    if (drivePickingRef.current) return;
    drivePickingRef.current = true;
    try {
      // Expo Go'da uygulamanin adresi "exp://..." olur; gercek uygulamada "luna://".
      const initial = (await Linking.getInitialURL().catch(() => null)) || "";
      const returnUrl = /^exps?:\/\//i.test(initial) ? `${initial.replace(/\/?(--\/.*)?$/, "")}/--/drive-picked` : "luna://drive-picked";
      // "Bir daha sorma" tercihi bu cihazda saklanir; isaretliyse onay ekrani atlanir.
      const skip = (await AsyncStorage.getItem(DRIVE_SKIP_CONFIRM_KEY).catch(() => null)) === "1";
      const pageUrl = `${SERVER_URL}/drive/pick?lang=${encodeURIComponent(i18n.language)}&return=${encodeURIComponent(returnUrl)}${skip ? "&skip=1" : ""}`;
      const result = await WebBrowser.openAuthSessionAsync(pageUrl, returnUrl);
      if (result.type !== "success" || !result.url) return;
      const query = new URLSearchParams(result.url.split("?")[1] || "");
      const id = query.get("id") || "";
      if (!/^[\w-]{20,}$/.test(id)) return;
      if (query.get("dontask") === "1") void AsyncStorage.setItem(DRIVE_SKIP_CONFIRM_KEY, "1").catch(() => {});
      const name = (query.get("name") || "").replace(/\.(mp4|mov|mkv|webm|avi|m4v)$/i, "").trim();
      onSelect({ type: "external", url: drivePreviewUrl(id), label: name.slice(0, 120) || "Google Drive", coverUrl: `https://drive.google.com/thumbnail?id=${id}&sz=w640` });
      handleClose();
    } catch {
      showAlert(t("mediaPicker.driveFailedTitle"), t("mediaPicker.driveFailedBody"));
    } finally {
      drivePickingRef.current = false;
    }
  }

  function selectItem(key: string) {
    if (key === "youtube") {
      setMode("youtube");
      return;
    }
    if (key === "web") {
      setMode("weburl");
      return;
    }
    if (key === "history" || key === "liked") {
      setMode(key);
      loadHistory(key);
      return;
    }
    // Google Drive: uygulama ici pencerede Google girisine izin verilmedigi
    // icin secme islemi telefonun gercek tarayicisinda yapilir.
    if (key === "drive") {
      void startDrivePick();
      return;
    }
    const platform = EXTERNAL_PLATFORMS.find((p) => p.key === key);
    if (!platform) return;
    externalCurrentUrlRef.current = platform.url;
    setExternalPlatform(platform);
    setMode("external");
  }

  // "Geçmiş"/"Beğenilenler" karti acilinca kendi gecmisimizi/begenilerimizi
  // ceker - UserProfileScreen'deki ayni isimli sekmelerle AYNI veri kaynagi
  // (user:roomHistory/user:likedHistory), burada sadece secilip AYNI videoyla
  // yeni bir oda acmak icin kullaniliyor.
  function loadHistory(kind: "history" | "liked") {
    if (!myUserId) return;
    setLoadingHistory(true);
    const event = kind === "history" ? "user:roomHistory" : "user:likedHistory";
    getSocket().emit(event, { userId: myUserId }, (res: any) => {
      setLoadingHistory(false);
      if (!res?.ok) return;
      if (kind === "history") setHistoryItems(res.history);
      else setLikedItems(res.history);
    });
  }

  function selectHistoryItem(item: HistoryItem) {
    if (!item.mediaUrl || !item.mediaType) {
      showAlert(t("userProfile.videoUnavailableTitle"), t("mediaPicker.videoUnavailableBody"));
      return;
    }
    if (playlistTab === "music") setLastPlayedMusicUrl(item.mediaUrl);
    onSelect({
      type: item.mediaType as SourceType,
      url: item.mediaUrl,
      label: item.mediaLabel,
      coverUrl: item.mediaCoverUrl || undefined,
    });
    handleClose();
  }

  // Playlist kartlarindaki uc nokta menusu - artik butonun yanina ACILAN
  // kucuk bir dropdown DEGIL, ortalanmis (yukseklik+genislik) bir Modal:
  // videonun ismi en ustte, kutu disindaki herhangi bir yere (karanlik
  // arka plana) basinca kapanir (kullanicinin acik istegi).
  function renderPlaylistItemMenu(item: HistoryItem) {
    const open = playlistMenuTarget === item.eventId;
    const isPinned = pinnedPlaylistEventIds.has(item.eventId);
    function closeMenu() {
      setPlaylistMenuTarget(null);
      setPlaylistMenuShowAddTo(false);
    }
    return (
      <View style={styles.playlistMenuAnchor}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("more")}
          hitSlop={{ top: scalePx(10), bottom: scalePx(10), left: scalePx(10), right: scalePx(10) }}
          onPress={(e) => {
            e.stopPropagation();
            if (open) {
              closeMenu();
            } else {
              setPlaylistMenuTarget(item.eventId);
              setPlaylistMenuShowAddTo(false);
            }
          }}
        >
          <Icon name="moreHoriz" size={18} color={theme.textMuted} />
        </TouchableOpacity>
        <Modal visible={open} transparent animationType="fade" onRequestClose={closeMenu}>
          <TouchableOpacity style={styles.playlistMenuBackdrop} activeOpacity={1} onPress={closeMenu}>
            <TouchableOpacity style={styles.playlistMenuPopup} activeOpacity={1} onPress={(e) => e.stopPropagation()}>
              <Text style={styles.playlistMenuTitle} numberOfLines={2}>
                {item.mediaLabel}
              </Text>
              {!playlistMenuShowAddTo ? (
              <>
                <TouchableOpacity
                  style={styles.playlistMenuRow}
                  onPress={(e) => {
                    e.stopPropagation();
                    closeMenu();
                    selectHistoryItem(item);
                  }}
                >
                  <PlayCircle size={16} color="#FFFFFF" />
                  <Text style={styles.playlistMenuRowText}>{t("userProfile.openRoom")}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.playlistMenuRow}
                  onPress={(e) => {
                    e.stopPropagation();
                    setPlaylistMenuShowAddTo(true);
                  }}
                >
                  <ListPlus size={16} color="#FFFFFF" />
                  <Text style={styles.playlistMenuRowText}>{t("userProfile.addToPlaylist")}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.playlistMenuRow}
                  onPress={(e) => {
                    e.stopPropagation();
                    closeMenu();
                    togglePinPlaylistItem(item.eventId);
                  }}
                >
                  {isPinned ? <PinOff size={16} color="#FFFFFF" /> : <Pin size={16} color="#FFFFFF" />}
                  <Text style={styles.playlistMenuRowText}>{isPinned ? t("userProfile.unpinRoom") : t("userProfile.pinRoom")}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.playlistMenuRow}
                  onPress={(e) => {
                    e.stopPropagation();
                    closeMenu();
                    confirmRemovePlaylistItem(item);
                  }}
                >
                  <Trash2 size={16} color="#FFFFFF" />
                  <Text style={styles.playlistMenuRowText}>{t("userProfile.removeFromHistory")}</Text>
                </TouchableOpacity>
              </>
            ) : (
              (
                [
                  // Muzik ve Dizi/Film listeleri gecmisten KENDILIGINDEN olusur
                  // (elle eklenemez) - eskiden bu iki satir "Yakinda" diyordu.
                  { key: "blank" as const, label: t("userProfile.playlistBlank"), PlaylistIcon: ListVideo },
                ] as const
              ).map((opt) => (
                <TouchableOpacity
                  key={opt.key}
                  style={styles.playlistMenuRow}
                  onPress={async (e) => {
                    e.stopPropagation();
                    closeMenu();
                    if (!item.mediaUrl) return;
                    const urls = await addToBlankPlaylist(item.mediaUrl);
                    setBlankPlaylistUrls(new Set(urls));
                  }}
                >
                  <opt.PlaylistIcon size={16} color="#FFFFFF" />
                  <Text style={styles.playlistMenuRowText}>{opt.label}</Text>
                </TouchableOpacity>
              ))
            )}
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>
      </View>
    );
  }

  function domainLabelFor(url: string): string {
    return url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split("/")[0];
  }

  // Kullanici: "Varsayılan 15 site diye birşey olmamalı kutu kalmalı içi
  // boş olmalı birde yalnızca gerçek site isimleri ve gerçek logolar
  // kullanılmalı" - sabit/curated bir liste YOK, hic ziyaret yoksa kart
  // bos gorunur (sadece baslikla). En cok ziyaret edilen 15 GERCEK site,
  // gercek basligi ve gercek (sunucudan cekilen renkli) favicon'uyla
  // listelenir (bkz. webVisitHistory.ts, server favicon-raw).
  const [quickSites, setQuickSites] = useState<Array<{ domain: string; url: string; title: string | null }>>([]);

  async function refreshQuickSites() {
    const top = await getTopWebVisits(15);
    setQuickSites(top.map((v) => ({ domain: v.domain, url: v.url, title: v.title })));
  }

  // Her "Web" karsilama ekranina donuste (gezinmeden cikinca) listeyi
  // guncel ziyaret sayilarina gore tazeler.
  useEffect(() => {
    if (mode === "weburl" && !webBrowsing) refreshQuickSites();
  }, [mode, webBrowsing]);

  // Adres bir Drive dosyasiysa onu odaya ekler (true doner).
  function selectDriveLink(url: string): boolean {
    if (!driveFileId(url)) return false;
    cancelAutoPage();
    setLoadingTitle(true);
    void driveSourceFor(url).then((source) => {
      setLoadingTitle(false);
      if (!source) return;
      onSelect(source);
      handleClose();
    });
    return true;
  }
  function activeTabSnapshot(): WebTab {
    return {
      id: activeTabId,
      sourceUrl: webSourceUrl || webCurrentUrl || NEW_TAB_URL,
      currentUrl: webCurrentUrl || webSourceUrl || NEW_TAB_URL,
      title: webPageTitle,
      canGoBack: webCanGoBack,
      canGoForward: webCanGoForward,
    };
  }
  // Bir sekmeyi "gorunen sekme" yapar (web* degiskenlerine yukler).
  function showTab(tab: WebTab) {
    cancelAutoPage();
    setActiveTabId(tab.id);
    setWebSourceUrl(tab.sourceUrl);
    setWebCurrentUrl(tab.currentUrl);
    setWebPageTitle(tab.title);
    setWebCanGoBack(tab.canGoBack);
    setWebCanGoForward(tab.canGoForward);
    setWebLoading(false);
    setWebAddressFocused(false);
    setTabsOpen(false);
    setTabLimitHit(false);
    // Onceki sekmenin kapak/baslik/gomulu video bilgisi bu sekmeye ait degil.
    ytEmbedRef.current = null;
    pageCoverRef.current = null;
    pageTitleRef.current = null;
    primeInfoRef.current = null;
    relatedRef.current = null;
    tappedThumbRef.current = null;
    webViewRef.current = tabRefs.current[tab.id] ?? null;
    // Sayfa bilgilerini (baslik, kapak, gomulu video) yeniden bildirsin.
    tabRefs.current[tab.id]?.injectJavaScript("window.__lunaLastTitle=window.__lunaLastOg=window.__lunaLastYt=null;true;");
  }
  // Arka plana gecen sekmede ses/video calmaya devam etmesin.
  function pauseTabMedia(id: number) {
    tabRefs.current[id]?.injectJavaScript("try{document.querySelectorAll('video,audio').forEach(function(m){m.pause()})}catch(e){}true;");
  }
  function switchToTab(id: number) {
    const tab = bgTabs.find((x) => x.id === id);
    if (!tab) {
      setTabsOpen(false);
      return;
    }
    pauseTabMedia(activeTabId);
    const snap = activeTabSnapshot();
    setBgTabs((prev) => [...prev.filter((x) => x.id !== id), snap]);
    showTab(tab);
  }
  /** Yeni sekme acar. Sinir dolduysa false doner (sekme acilmaz). */
  function openNewTab(url?: string): boolean {
    if (bgTabs.length + 1 >= MAX_WEB_TABS) {
      setTabLimitHit(true);
      return false;
    }
    pauseTabMedia(activeTabId);
    const snap = activeTabSnapshot();
    const target = url && /^https?:/i.test(url) ? url : NEW_TAB_URL;
    tabSeqRef.current += 1;
    setBgTabs((prev) => [...prev, snap]);
    showTab({ id: tabSeqRef.current, sourceUrl: target, currentUrl: target, title: null, canGoBack: false, canGoForward: false });
    return true;
  }
  function closeTab(id: number) {
    setTabLimitHit(false);
    delete tabRefs.current[id];
    if (id !== activeTabId) {
      setBgTabs((prev) => prev.filter((x) => x.id !== id));
      return;
    }
    // Gorunen sekme kapaniyor: en son kullanilan arka plan sekmesine gecilir;
    // baska sekme yoksa tarayicidan cikilir.
    const next = bgTabs[bgTabs.length - 1];
    if (!next) {
      handleBack();
      return;
    }
    setBgTabs((prev) => prev.filter((x) => x.id !== next.id));
    showTab(next);
  }

  function handleQuickSiteOpen(url: string) {
    setError(null);
    setWebUrlInput(url);
    setWebCurrentUrl(url);
    setWebPageTitle(null);
    setWebBrowsing(true);
    recordWebVisit(url);
  }

  // Kullanici: "Search çubuğuna birşey yazdığımda google ile arama yapıyor
  // demi" - HAYIR, oncesinde yazilan her sey dogrudan bir adres sanilip
  // "https://" ile actiliyordu. Gercek tarayicilarin adres cubugu gibi:
  // zaten http(s):// ile basliyorsa veya bosluksuz, en az bir nokta iceren
  // alan-adi-benzeri bir sey ise (orn. "wikipedia.org", "wikipedia.org/wiki/x")
  // GERCEK bir adres sayilir; aksi halde (bosluk var, nokta yok vb. -
  // orn. "pizza tarifi") bir arama cumlesi sayilip Google'da aratilir.
  function looksLikeUrl(input: string): boolean {
    if (/^https?:\/\//i.test(input)) return true;
    if (/\s/.test(input)) return false;
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([/?#].*)?$/i.test(input) || /^localhost(:\d+)?([/?#].*)?$/i.test(input);
  }

  // Adres cubugundaki "Git" - dogrudan bir video dosyasi linkiyse (.mp4/
  // .m3u8) DRM'li bir platform degil, kendi oynaticimizda (HlsPlayer) gercek
  // senkronla oynatilabilir (bunlarda sayfa/baslik/gezinme kavrami yok, ham
  // video verisi) - bu durumda ESKIDEN OLDUGU gibi aninda secilir. Genel bir
  // sayfaysa artik dogrudan secilmiyor, GERCEK gezinme (WebView) baslatiliyor
  // - host istedigi sayfaya gidip orada "Bu Sayfayı Seç" diyebilir.
  function handleWebGo() {
    goToWebAddress(webUrlInput);
  }
  function goToWebAddress(text: string) {
    const trimmed = text.trim();
    if (!trimmed) {
      setError(t("mediaPicker.enterUrlError"));
      return;
    }
    setError(null);
    const normalized = looksLikeUrl(trimmed)
      ? (/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
      : `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
    // Google Drive paylasim baglantisi: dogrudan odaya eklenir.
    if (selectDriveLink(normalized)) return;
    const pathname = normalized.replace(/[?#].*$/, "");
    if (/\.m3u8$/i.test(pathname)) {
      onSelect({ type: "hls", url: normalized, label: domainLabelFor(normalized) });
      handleClose();
      return;
    }
    if (/\.mp4$/i.test(pathname)) {
      onSelect({ type: "mp4", url: normalized, label: domainLabelFor(normalized) });
      handleClose();
      return;
    }
    setWebUrlInput(normalized);
    // Ayni adres tekrar yazildiysa "source" degismez - sayfayi elle yenile.
    if (webBrowsing && normalized === webSourceUrl) webViewRef.current?.reload();
    setWebSourceUrl(normalized);
    setWebCurrentUrl(normalized);
    setWebPageTitle(null);
    setWebBrowsing(true);
    recordWebVisit(normalized);
  }

  // Gezinme sirasinda WebView her navigasyonda cagirir - adres cubugu artik
  // gosterilmedigi icin (bkz. yukarisi) sadece o anki GERCEK URL'i ve
  // (secim aninda kullanilacak) GERCEK sayfa basligini (navState.title)
  // arka planda takip eder.
  function handleWebNavChange(navState: { url: string; title?: string; canGoBack?: boolean; canGoForward?: boolean; loading?: boolean }) {
    setWebCurrentUrl(navState.url);
    setWebCanGoBack(!!navState.canGoBack);
    setWebCanGoForward(!!navState.canGoForward);
    setWebLoading(!!navState.loading);
    scheduleAutoPage(navState.url, () => webSelectRef.current());
    if (navState.title) {
      setWebPageTitle(navState.title);
      // Kullanici: "yalnızca gerçek site isimleri ... kullanılmalı" -
      // Sık Kullanılanlar'daki etiket WebView'in GERCEKTEN yukledigi
      // sayfa basligiyla (domain degil) guncellenir.
      updateWebVisitTitle(navState.url, navState.title);
    }
  }

  // "Bu Sayfayı Seç" - host gezinme sirasinda durdugu SAYFAYI (platform
  // listesindeki digerleri gibi "external" turunde) odanin icerigi yapar.
  // Sayfa basligi icin ayrica sunucuya sorup beklemiyoruz (bkz. yukarisi) -
  // WebView zaten o sayfayi tamamen yuklemis durumda, navState.title GERCEK
  // <title>'i veriyor.
  function handleWebSelectCurrentPage() {
    cancelAutoPage();
    if (!webCurrentUrl) return;
    // Sayfadaki video gomulu bir YouTube videosuysa uygulamanin kendi
    // YouTube oynaticisiyla acilir (senkron ve kontroller orada hazir).
    if (selectDriveLink(webCurrentUrl)) return;
    const yt = embeddedYouTubeFor(webCurrentUrl);
    if (yt) {
      void selectYouTubeVideo(yt);
      return;
    }
    onSelect({ type: "external", url: webCurrentUrl, label: titleForPage(webCurrentUrl, domainLabelFor(webCurrentUrl)) || webPageTitle || domainLabelFor(webCurrentUrl), coverUrl: coverForPage(webCurrentUrl) });
    handleClose();
  }

  // Zamanlayici her zaman EN GUNCEL adres/baslikla secsin diye.
  const webSelectRef = useRef(handleWebSelectCurrentPage);
  webSelectRef.current = handleWebSelectCurrentPage;

  // "Oluştur" sekmesinde (embedded) grid ekraninda geri/kapatma icin
  // gidilecek bir ust ekran YOK (bu sekmenin kendisi kalici) - o durumda
  // geri oku yerine sag taraftakiyle AYNI gorunmez bosluk gosterilir, logo
  // yine ortalanmis kalir. Alt modlardaysa (youtube/weburl/history/liked/
  // external) embedded'da da geri oku grid'e donmeye devam eder.
  const showBackButton = !(embedded && mode === "grid");
  // "Oluştur" sekmesinde (embedded) grid ekraninda ustbar TAMAMEN
  // gorunmez bir yer kaplayiciydi (showBackButton=false) - ustteki
  // paddingTop (insets.top'a bagli) + bu gorunmez satirin yuksekligi,
  // DMListScreen/DiscoverScreen/FriendsScreen'in arama cubugundaki SABIT
  // "marginTop: 50" ile AYNI toplam bosluğu VERMIYORDU (kullanici: "arkadaslar
  // ekranindaki gibi duz dursun, bu nicin asagida/yukarida kalmis"). Bu
  // durumda satiri TAMAMEN kaldirip, digerleriyle BIREBIR AYNI "50"
  // boşluğunu doğrudan veriyoruz - insets.top'a bagli hesaba hic girmeden.
  const hideTopBarRow = !showBackButton;

  // Platform alt ekranlarinda (youtube/weburl/history/liked/external)
  // "Oluştur" sekmesinde (embedded) ustbar da insets.top'a bagliydi -
  // tablette bu, UserProfileScreen.tsx'teki "Gönderi Oluştur" basligiyla
  // (composerHeaderRow, SABIT paddingTop:54 - bu dosyadaki topBarTall'in
  // KENDI referansi, yukaridaki Turkce yorumda da belirtiliyor) AYNI
  // hizada durmuyordu (kullanici: "platform ekranlarındaki üstbar hala
  // fazla aşşağıda"). embedded'daki TUM alt ekranlarda da artik insets.top
  // yerine SABIT bir deger kullaniliyor - topBarTall(paddingTop:14) +
  // backButton(marginTop:10) ile toplamda AYNI "54"e denk gelsin diye 30.
  const embeddedFlatTopPadding = 14;

  const content = (
      <View
        style={[
          styles.screen,
          // Oda icinden acilan (Modal) halde ust bosluk fazlaydi (kullanici:
          // "ustbosluk ne kadar fazla") - durum cubugunun hemen altindan baslar.
          // Platform secme ekrani (grid) eski boslugunda kalir (kullanici: "1 ve 4 iyi").
          { paddingTop: hideTopBarRow ? 20 : embedded ? embeddedFlatTopPadding : insets.top + (mode === "grid" ? 21 : 2) },
        ]}
      >
        {/* Grid (ana platform listesi) ekraninda da ayni ustbar - geri
            okuna basinca grid'den bir ALT ekrandaysak (youtube/weburl/
            history/liked) grid'e, grid'in KENDISINDEYSEK sheet'i kapatiyor
            (artik "ARA" cubugunun solunda kapatma icin TEK dokunulacak yer
            buydu, oncesinde hicbir ikon yoktu). */}
        {!hideTopBarRow && (
          <View
            style={[
              styles.topBar,
              mode !== "grid" && styles.topBarTallEmbedded,
            ]}
          >
            {showBackButton ? (
              // Kullanici: "Geri ikonu bizim yuvarlak içindeki sola bakan ok
              // ikonumuz olsun" - uygulamadaki standart geri dugmesi (bkz.
              // DMScreen.tsx/GroupChatScreen.tsx onBack) CircleArrowDown'in
              // 90 derece dondurulmus hali - duz ChevronLeft yerine ONA
              // uyumlu hale getirildi.
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("back")} style={styles.backButton} onPress={mode === "grid" ? handleClose : handleBack} hitSlop={10}>
                <BackIcon color="#FFFFFF" />
              </TouchableOpacity>
            ) : (
              <View style={styles.backButton} />
            )}
            {/* Tarayici cubugu - YALNIZCA "Web" tarayicisinda gezinirken ve
                zaten var olan ust satirin ICINDE (sayfanin ustune ek bir
                cubuk eklenmez): adres, geri, ileri, yenile/durdur. */}
            {mode === "weburl" && webBrowsing && (
              <View style={styles.webToolbar}>
                <View style={styles.webAddressPill}>
                  <TextInput
                    style={styles.webAddressInput}
                    value={webAddressFocused ? webAddressText : bareDomain(webCurrentUrl || "")}
                    onChangeText={setWebAddressText}
                    onFocus={() => {
                      setWebAddressText(webCurrentUrl || "");
                      setWebAddressFocused(true);
                    }}
                    onBlur={() => setWebAddressFocused(false)}
                    onSubmitEditing={() => {
                      setWebAddressFocused(false);
                      goToWebAddress(webAddressText);
                    }}
                    accessibilityLabel={a11y("webAddress")}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    returnKeyType="go"
                    selectTextOnFocus
                  />
                </View>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("webBack")} disabled={!webCanGoBack} style={[styles.webToolBtn, !webCanGoBack && styles.webToolBtnOff]} onPress={() => webViewRef.current?.goBack()} hitSlop={6}>
                  <BackIcon color="#FFFFFF" />
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("webForward")} disabled={!webCanGoForward} style={[styles.webToolBtn, !webCanGoForward && styles.webToolBtnOff]} onPress={() => webViewRef.current?.goForward()} hitSlop={6}>
                  <ChevronRight size={24} color="#FFFFFF" />
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y(webLoading ? "webStop" : "webReload")} style={styles.webToolBtn} onPress={() => (webLoading ? webViewRef.current?.stopLoading() : webViewRef.current?.reload())} hitSlop={6}>
                  {webLoading ? <X size={21} color="#FFFFFF" /> : <RotateCw size={19} color="#FFFFFF" />}
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("webTabs")} style={styles.webToolBtn} onPress={() => setTabsOpen((v) => !v)}>
                  <View style={styles.webTabCount}>
                    <Text style={styles.webTabCountText}>{bgTabs.length + 1}</Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("sendPageToRoom")} style={styles.webToolBtn} onPress={handleWebSelectCurrentPage} hitSlop={6}>
                  <MonitorPlay size={21} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            )}
            {/* Yedek: video kendiliginden algilanmazsa bulunulan sayfa elle
                odaya aktarilir (platform sayfalari). */}
            {mode === "external" && externalPlatform && (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("sendPageToRoom")} style={styles.backButton} onPress={handleExternalVideoDetected} hitSlop={10}>
                <MonitorPlay size={24} color="#FFFFFF" />
              </TouchableOpacity>
            )}
          </View>
        )}
        {/* Yukleniyor cizgisi - sayfa yuklenirken ust satirin hemen altinda. */}
        {mode === "weburl" && webBrowsing && webLoading && (
          <View style={styles.webProgressTrack}>
            <View style={[styles.webProgressFill, { width: `${Math.max(8, Math.round(webProgress * 100))}%` }]} />
          </View>
        )}

        {mode === "grid" ? (
          // Kullanici: "hepsi birlikte kaymasın önceki kayması iyiydi" -
          // arama cubugu/platform izgarasi SABIT kalir, SADECE en alttaki
          // playlist icerigi (asagida) kendi ScrollView'inde bagimsiz kayar.
          <View style={styles.gridScreen}>
            <View
              style={[
                styles.gridInset,
                !embedded && { paddingTop: scalePx(5) },
                // DMListScreen/DiscoverScreen/FriendsScreen'deki arama
                // cubuguyla (searchRow) AYNI "50" bosluğu - yukarida
                // hideTopBarRow icin kaldirilan ustbar satirinin yerini
                // (screen.paddingTop(20) - gridScreen.marginTop(-20) = 0
                // sonrasi) dogrudan bu alir.
                hideTopBarRow && { marginTop: st(50) },
                (musicQuickMenuOpen || seriesFilmQuickMenuOpen || blankQuickMenuOpen) && { zIndex: 20 },
              ]}
            >
            <LinearGradient
              colors={["#FFFFFF", "#38BDF8"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.searchBarBorder}
            >
              <LinearGradient
                colors={["#0c1a28", "#13293f", "#1b3752"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.searchBar}
              >
                <Icon name="search" size={18} color="#FFFFFF" />
                <TextInput
                  style={styles.searchInput}
                  placeholder={t("friends.searchPlaceholder")}
                  placeholderTextColor="rgba(186,214,235,0.45)"
                  value={search}
                  onChangeText={setSearch}
                />
              </LinearGradient>
            </LinearGradient>
            <ScrollView
              horizontal
              snapToInterval={gridColW}
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
            >
              {gridColumns.map((column, columnIndex) => (
                <View key={columnIndex} style={{ width: gridColW }}>
              {column.map((item, index) => {
                const row = index;
                return (
                  <TouchableOpacity
                    key={item.key}
                    style={[
                      styles.listItem,
                      { width: gridColW },
                      { paddingTop: row === 0 ? 1 : 4.5, paddingBottom: row === 2 ? 6 : 4.5 },
                    ]}
                    onPress={() => selectItem(item.key)}
                    // Kullanici: "basarken beyaz karemiz grimsileşiyor, hala
                    // beyaz kalmaya devam etse" - TouchableOpacity varsayilan
                    // olarak basilinca %20 opaklige dusuyor, beyaz kartin
                    // arkasindaki koyu arkaplanin sizmasina (gri gorunum)
                    // sebep oluyordu. activeOpacity={1} ile basili haldede
                    // tamamen opak/beyaz kaliyor.
                    activeOpacity={1}
                  >
                    <View style={styles.listItemLogo}>
                      {item.key === "web" ? (
                        <View style={styles.webLogoRow}>
                          <Image
                            source={GRID_LOGO_SOURCES.web}
                            style={styles.webLogoIcon}
                            resizeMode="contain"
                          />
                          <Image
                            source={GRID_LOGO_SOURCES.webText}
                            style={styles.webLogoTextImage}
                            resizeMode="contain"
                          />
                        </View>
                      ) : (
                        !!GRID_LOGO_SOURCES[item.logo] && (
                          <Image
                            source={GRID_LOGO_SOURCES[item.logo]}
                            style={[
                              styles.listItemLogoImage,
                              item.key === "prime" && { width: "97%", height: "97%", transform: [{ translateY: 3 }] },
                              item.key === "disney" && { transform: [{ translateY: -3 }] },
                            ]}
                            resizeMode="contain"
                          />
                        )
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
                </View>
              ))}
            </ScrollView>

            <View
              style={[
                styles.playlistTabBar,
                (musicQuickMenuOpen || seriesFilmQuickMenuOpen || blankQuickMenuOpen) && { zIndex: 20 },
              ]}
            >
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("music")}
                style={[styles.playlistTabBtn, { transform: [{ translateX: 3 }] }]}
                onPress={() => {
                  if (playlistTab === "music") {
                    setMusicQuickMenuOpen((open) => !open);
                  } else {
                    setPlaylistTab("music");
                    setMusicQuickMenuOpen(false);
                  }
                }}
                hitSlop={8}
              >
                <View style={{ opacity: playlistTab === "music" ? 1 : 0.35 }}>
                  <Music size={22} color="#FFFFFF" strokeWidth={2.2} />
                </View>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("shows")}
                style={styles.playlistTabBtn}
                onPress={() => {
                  if (playlistTab === "seriesFilm") {
                    setSeriesFilmQuickMenuOpen((open) => !open);
                  } else {
                    setPlaylistTab("seriesFilm");
                    setSeriesFilmQuickMenuOpen(false);
                  }
                }}
                hitSlop={8}
              >
                <View style={{ opacity: playlistTab === "seriesFilm" ? 1 : 0.35 }}>
                  <Clapperboard size={22} color="#FFFFFF" strokeWidth={2.2} />
                </View>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("playlist")}
                style={[styles.playlistTabBtn, { transform: [{ translateX: -3 }] }]}
                onPress={() => {
                  if (playlistTab === "empty") {
                    setBlankQuickMenuOpen((open) => !open);
                  } else {
                    setPlaylistTab("empty");
                    setBlankQuickMenuOpen(false);
                  }
                }}
                hitSlop={8}
              >
                <View style={{ opacity: playlistTab === "empty" ? 1 : 0.35 }}>
                  <ListVideo size={22} color="#FFFFFF" strokeWidth={2.2} />
                </View>
              </TouchableOpacity>

              {musicQuickMenuOpen && (
                <View style={styles.playlistMenuPopupLeft}>
                  <TouchableOpacity
                    style={styles.playlistMenuRow}
                    onPress={() => {
                      setMusicQuickMenuOpen(false);
                      playMusicPlaylist();
                    }}
                  >
                    <Play size={16} color="#FFFFFF" fill="#FFFFFF" />
                    <Text style={styles.playlistMenuRowText}>{t("mediaPicker.playPlaylist")}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.playlistMenuRow}
                    onPress={() => {
                      setMusicQuickMenuOpen(false);
                      resetMusicPlaylist();
                    }}
                  >
                    <RotateCcw size={16} color="#FFFFFF" />
                    <Text style={styles.playlistMenuRowText}>{t("mediaPicker.resetPlaylist")}</Text>
                  </TouchableOpacity>
                </View>
              )}
              {seriesFilmQuickMenuOpen && (
                <View style={styles.playlistMenuPopupCenter}>
                  <TouchableOpacity
                    style={styles.playlistMenuRow}
                    onPress={() => {
                      setSeriesFilmQuickMenuOpen(false);
                      playSeriesFilmPlaylist();
                    }}
                  >
                    <Play size={16} color="#FFFFFF" fill="#FFFFFF" />
                    <Text style={styles.playlistMenuRowText}>{t("mediaPicker.playPlaylist")}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.playlistMenuRow}
                    onPress={() => {
                      setSeriesFilmQuickMenuOpen(false);
                      resetSeriesFilmPlaylist();
                    }}
                  >
                    <RotateCcw size={16} color="#FFFFFF" />
                    <Text style={styles.playlistMenuRowText}>{t("mediaPicker.resetPlaylist")}</Text>
                  </TouchableOpacity>
                </View>
              )}
              {blankQuickMenuOpen && (
                <View style={styles.playlistMenuPopup}>
                  <TouchableOpacity
                    style={styles.playlistMenuRow}
                    onPress={() => {
                      setBlankQuickMenuOpen(false);
                      playBlankPlaylist();
                    }}
                  >
                    <Play size={16} color="#FFFFFF" fill="#FFFFFF" />
                    <Text style={styles.playlistMenuRowText}>{t("mediaPicker.playPlaylist")}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.playlistMenuRow}
                    onPress={() => {
                      setBlankQuickMenuOpen(false);
                      resetBlankPlaylist();
                    }}
                  >
                      <RotateCcw size={16} color="#FFFFFF" />
                      <Text style={styles.playlistMenuRowText}>{t("mediaPicker.resetPlaylist")}</Text>
                    </TouchableOpacity>
                  </View>
                )}
            </View>
            </View>
            <LinearGradient
              colors={["#FFFFFF", "#38BDF8"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.playlistTabDivider}
            />
            <ScrollView
              style={styles.playlistScroll}
              contentContainerStyle={[styles.gridInset, styles.playlistContent]}
              showsVerticalScrollIndicator={false}
            >
              {loadingPlaylist ? (
                <Spinner place="medyaAcilirken" size="small" style={styles.historyLoading} />
              ) : activePlaylistItems.length === 0 ? (
                <Text style={styles.historyEmptyText}>{t("mediaPicker.noPlaylistVideos")}</Text>
              ) : (
                <View>
                  {activePlaylistItems.map((item, index) => {
                    const badge =
                      item.mediaType && item.mediaUrl
                        ? badgeInfoForSource({ type: item.mediaType as SourceType, url: item.mediaUrl, coverUrl: item.mediaCoverUrl || undefined })
                        : null;
                    // mediaCoverUrl sadece host'un ELLE yapistirdigi bir
                    // kapaksa doluyor (bkz. MediaSource.coverUrl) - YouTube
                    // videolarinda ise bu HIC gerekmez, YouTube'un KENDI
                    // herkese acik thumbnail'i video id'den (mediaUrl)
                    // dogrudan URETILEBILIR (RoomScreen.tsx'teki "su an
                    // oynatiliyor" kapagiyla AYNI kaynak/desen). Sadece
                    // gercekten hicbir kapagin mumkun olmadigi DRM'li
                    // platformlarda (Netflix/Disney+/HBO Max vb.) platformun
                    // kendi rozeti gosteriliyor.
                    const coverUrl = coverUrlForMedia(item.mediaType, item.mediaUrl, item.mediaCoverUrl);
                    return (
                      <Fragment key={item.eventId}>
                        {index > 0 && <View style={styles.playlistVideoDivider} />}
                        <TouchableOpacity
                          style={[styles.playlistVideoCard, playlistMenuTarget === item.eventId && { zIndex: 20 }]}
                          onPress={() => selectHistoryItem(item)}
                        >
                          <View style={styles.playlistVideoThumb}>
                            {coverUrl ? (
                              <RoomCover coverUrl={coverUrl} style={StyleSheet.absoluteFill} logoWidth={64} />
                            ) : (
                              !!badge && <PlatformBadge platform={badge.key} faviconUrl={badge.faviconUrl} size={36} />
                            )}
                          </View>
                          <View style={styles.playlistVideoInfo}>
                            <View style={styles.playlistVideoTitleRow}>
                              <Text style={styles.playlistVideoTitle} numberOfLines={2}>
                                {item.mediaLabel}
                              </Text>
                              {pinnedPlaylistEventIds.has(item.eventId) && <Pin size={12} color={theme.textMuted} fill={theme.textMuted} />}
                            </View>
                            {!!badge && (
                              <View style={styles.playlistVideoPlatformRow}>
                                <PlatformBadge platform={badge.key} faviconUrl={badge.faviconUrl} size={14} />
                                <Text style={styles.playlistVideoPlatformText}>{badge.label}</Text>
                              </View>
                            )}
                            <Text style={styles.playlistVideoMeta}>{timeAgo(item.createdAt, t, i18n.language)}</Text>
                          </View>
                          {renderPlaylistItemMenu(item)}
                        </TouchableOpacity>
                      </Fragment>
                    );
                  })}
                </View>
              )}
            </ScrollView>
          </View>
        ) : mode === "history" || mode === "liked" ? (
          <ScrollView style={styles.historyScreen} showsVerticalScrollIndicator={false}>
            <Text style={styles.title}>{mode === "liked" ? t("userProfile.tabLiked") : t("userProfile.tabHistory")}</Text>
            {loadingHistory ? (
              <Spinner place="medyaAcilirken" size="large" style={styles.historyLoading} />
            ) : (mode === "liked" ? likedItems : historyItems).length === 0 ? (
              <Text style={styles.historyEmptyText}>
                {mode === "liked" ? t("mediaPicker.noLikedVideos") : t("mediaPicker.noHistoryVideos")}
              </Text>
            ) : (
              <View style={styles.historyGrid}>
                {(mode === "liked" ? likedItems : historyItems).map((item) => (
                  <TouchableOpacity key={item.eventId} style={styles.historyCard} onPress={() => selectHistoryItem(item)}>
                    <View style={styles.historyThumb}>
                      {/* Profildeki gecmis/begenilerle AYNI: YouTube'da videonun kendi
                          kapagi, kapak yoksa/yuklenemezse LUNA kapagi (bkz. RoomCover). */}
                      <RoomCover coverUrl={coverUrlForMedia(item.mediaType, item.mediaUrl, item.mediaCoverUrl)} style={StyleSheet.absoluteFill} logoWidth={64} />
                    </View>
                    <Text style={styles.historyTitle} numberOfLines={2}>
                      {item.mediaLabel}
                    </Text>
                    <Text style={styles.historyMeta}>{t("userProfile.peopleCount", { count: item.participantCount })}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </ScrollView>
        ) : mode === "youtube" ? (
          <View style={styles.youtubeContainer}>
            <WebView
              source={{
                uri: youtubeStartUrl
                  ? youtubeStartUrl
                  : relatedVideosFor
                    ? `https://www.youtube.com/watch?v=${relatedVideosFor}`
                    : "https://www.youtube.com",
              }}
              userAgent={ANDROID_CHROME_USER_AGENT}
              injectedJavaScriptBeforeContentLoaded={YOUTUBE_DARK_THEME_JS}
              style={styles.webview}
              onNavigationStateChange={(navState) => handleYouTubeNavigation(navState.url)}
              javaScriptEnabled
              domStorageEnabled
            />
            {loadingTitle && (
              <View style={styles.youtubeLoadingOverlay}>
                <Spinner place="medyaAcilirken" size="large" />
                <Text style={styles.youtubeLoadingText}>{t("mediaPicker.loadingVideo")}</Text>
              </View>
            )}
          </View>
        ) : mode === "external" && externalPlatform ? (
          <View style={styles.youtubeContainer}>
            <WebView<{}>
              source={{ uri: externalPlatform.url }}
              style={styles.webview}
              userAgent={ANDROID_CHROME_USER_AGENT}
              ref={externalWebViewRef}
              injectedJavaScriptBeforeContentLoaded={EXTERNAL_VIDEO_DETECT_JS}
              injectedJavaScriptBeforeContentLoadedForMainFrameOnly={false}
              // Android'de sayfa basi kodu kaybolabiliyor (bkz. DrmWebViewPlayer
              // "reinject") - yuklenirken ve bitince yeniden gonderilir.
              injectedJavaScript={EXTERNAL_VIDEO_DETECT_JS}
              injectedJavaScriptForMainFrameOnly={false}
              onLoadProgress={() => externalWebViewRef.current?.injectJavaScript(EXTERNAL_VIDEO_DETECT_JS)}
              onNavigationStateChange={(navState) => {
                externalCurrentUrlRef.current = navState.url;
                if (navState.title) externalTitleRef.current = navState.title;
                // Liste/ana sayfanin basligi video adi DEGILDIR: video sayfasina
                // gecildiginde baslik henuz degismemisse kullanilmaz.
                if (navState.title && !isVideoPageUrl(navState.url)) externalListTitleRef.current = navState.title;
                scheduleAutoPage(navState.url, handleExternalVideoDetected);
              }}
              onMessage={(event) => {
                try {
                  const data = JSON.parse(event.nativeEvent.data);
                  if (data.type === "videoDetected") handleExternalVideoDetected();
                  else handleCoverMessage(data);
                } catch {
                  // yoksay - beklenmeyen mesaj formati
                }
              }}
              javaScriptEnabled
              domStorageEnabled
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              // Android'de VARSAYILAN false - kapaliyken Netflix/Disney+ gibi
              // DRM'li (Widevine) video hic baslamaz (sonsuza kadar
              // "yukleniyor" kalir) - bkz. DrmWebViewPlayer.tsx AYNI bayrak,
              // ayni sebep. Burada ayrica onemli: host bu gezinme asamasinda
              // GERCEKTEN oynatmaya baslamazsa (bkz. EXTERNAL_VIDEO_DETECT_JS)
              // secim hic tetiklenmez.
              allowsProtectedMedia
            />
            {/* Kullanici: "platformlarda hicbirinde kacis tusu olmasin" -
                eskiden burada duran "X'de ac" dugmesi kaldirildi. */}
          </View>
        ) : webBrowsing ? (
          // Kullanici: "Google sayfasının üstünde bunu görmek istemiyorum",
          // "Bak ravede nasıl" - gezinme BASLAYINCA adres cubugu/geri-ileri
          // TAMAMEN kalkar, youtube/external modlarindaki AYNI sade gorunum.
          // Kullanici: "Bu sayfayı seç butonunu kaldır ordan bir videoyu
          // oynatma tuşuna bastığımızda onu seçmeli veya açmalı odada" -
          // artik manuel buton YOK, DRM'li platformlarla (Netflix/Disney+
          // vb.) AYNI mekanizma (EXTERNAL_VIDEO_DETECT_JS): host sayfada
          // GERCEKTEN bir <video> etiketi belirince (oynat tusuna basinca)
          // o an durulan sayfa otomatik secilir.
          <View style={styles.browserWebviewWrap}>
            {/* Her sekmenin kendi WebView'i: gorunen sekme tam islevli,
                arka plandakiler gizli ama ACIK kalir (sayfa korunur). */}
            {[...bgTabs.map((x) => ({ id: x.id, uri: x.sourceUrl })), { id: activeTabId, uri: (webSourceUrl || webCurrentUrl)! }]
              .sort((a, b) => a.id - b.id)
              .map((tab) =>
                tab.id === activeTabId ? (
                  <WebView<{}>
                    key={tab.id}
                    ref={(r) => {
                      tabRefs.current[tab.id] = r;
                      webViewRef.current = r;
                    }}
                    source={{ uri: tab.uri }}
                    // Yeni pencerede acilmak istenen baglanti yeni sekmede
                    // acilir; sekme siniri dolduysa bu sekmede acilir.
                    onOpenWindow={(e) => {
                      const target = e.nativeEvent.targetUrl;
                      if (!target || !/^https?:/i.test(target)) return;
                      if (!openNewTab(target)) goToWebAddress(target);
                    }}
                  onLoadProgress={(e) => {
                    setWebProgress(e.nativeEvent.progress);
                    webViewRef.current?.injectJavaScript(EXTERNAL_VIDEO_DETECT_JS);
                  }}
                  injectedJavaScript={EXTERNAL_VIDEO_DETECT_JS}
                  injectedJavaScriptForMainFrameOnly={false}
                  onLoadStart={() => setWebLoading(true)}
                  onLoadEnd={() => setWebLoading(false)}
                  style={styles.webview}
                  injectedJavaScriptBeforeContentLoaded={EXTERNAL_VIDEO_DETECT_JS}
                  injectedJavaScriptBeforeContentLoadedForMainFrameOnly={false}
                  onNavigationStateChange={handleWebNavChange}
                  onMessage={(event) => {
                    try {
                      const data = JSON.parse(event.nativeEvent.data);
                      if (data.type === "videoDetected") handleWebSelectCurrentPage();
                      else handleCoverMessage(data);
                    } catch {
                      // yoksay - beklenmeyen mesaj formati
                    }
                  }}
                  javaScriptEnabled
                  domStorageEnabled
                  allowsInlineMediaPlayback
                  mediaPlaybackRequiresUserAction={false}
                  />
                ) : (
                  <WebView<{}>
                    key={tab.id}
                    ref={(r) => {
                      tabRefs.current[tab.id] = r;
                    }}
                    source={{ uri: tab.uri }}
                    style={styles.webviewHidden}
                    injectedJavaScript={EXTERNAL_VIDEO_DETECT_JS}
                    injectedJavaScriptForMainFrameOnly={false}
                    javaScriptEnabled
                    domStorageEnabled
                    allowsInlineMediaPlayback
                    mediaPlaybackRequiresUserAction
                  />
                ),
              )}
            {tabsOpen && (
              <View style={styles.webTabsPanel}>
                {[...bgTabs, activeTabSnapshot()]
                  .sort((a, b) => a.id - b.id)
                  .map((tab) => (
                    <View key={tab.id} style={[styles.webTabRow, tab.id === activeTabId && styles.webTabRowActive]}>
                      <TouchableOpacity accessibilityRole="button" style={styles.webTabRowMain} onPress={() => (tab.id === activeTabId ? setTabsOpen(false) : switchToTab(tab.id))}>
                        <Text style={styles.webTabTitle} numberOfLines={1}>
                          {tab.title || bareDomain(tab.currentUrl)}
                        </Text>
                        <Text style={styles.webTabDomain} numberOfLines={1}>
                          {bareDomain(tab.currentUrl)}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("webCloseTab")} style={styles.webTabClose} onPress={() => closeTab(tab.id)} hitSlop={8}>
                        <X size={18} color="#FFFFFF" />
                      </TouchableOpacity>
                    </View>
                  ))}
                <TouchableOpacity accessibilityRole="button" style={styles.webTabNew} onPress={() => openNewTab()}>
                  <Plus size={18} color="#FFFFFF" />
                  <Text style={styles.webTabNewText}>{t("mediaPicker.newTab")}</Text>
                </TouchableOpacity>
                {tabLimitHit && <Text style={styles.webTabLimit}>{t("mediaPicker.tabLimit", { count: MAX_WEB_TABS })}</Text>}
              </View>
            )}
          </View>
        ) : (
          <View style={styles.browserContainer}>
            <View style={styles.browserEmptyState}>
              <View style={styles.browserGlobeIcon}>
                <Image
                  source={require("../../assets/logos/google-wordmark-white.png")}
                  style={{ width: scalePx(280), height: 280 / (2796 / 916), marginTop: scalePx(146) }}
                  resizeMode="contain"
                />
              </View>
              <View style={styles.addressBarPill}>
                <Icon name="search" size={18} color="#6B7280" />
                <TextInput
                  style={styles.addressBarInput}
                  placeholder={t("friends.searchPlaceholder")}
                  placeholderTextColor="#6B7280"
                  value={webUrlInput}
                  onChangeText={setWebUrlInput}
                  onSubmitEditing={handleWebGo}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  returnKeyType="go"
                  selectTextOnFocus
                  autoFocus
                />
              </View>
              <View style={styles.quickSitesCard}>
                <Text style={styles.quickSitesTitle}>{upper(t("mediaPicker.quickSitesTitle"))}</Text>
                <View style={styles.quickSitesRow}>
                  {quickSites.map((site) => (
                    <TouchableOpacity
                      key={site.domain}
                      style={styles.quickSiteItem}
                      onPress={() => handleQuickSiteOpen(site.url)}
                      hitSlop={4}
                    >
                      <QuickSiteFavicon domain={site.domain} />
                      <Text style={styles.quickSiteLabel} numberOfLines={1}>
                        {site.title || site.domain}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
              {error && <Text style={[styles.error, styles.browserError]}>{error}</Text>}
            </View>
          </View>
        )}
      </View>
  );

  if (embedded) return content;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose} statusBarTranslucent>
      <AppBackground />
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  // paddingTop statusBarTranslucent nedeniyle inline veriliyor (insets.top +
  // ekstra boşluk) - arama çubuğu durum çubuğunun/çentiğin altında kalmasın.
  // Arkaplan artik duz bir renk degil, Modal'in KENDI icine konan
  // AppBackground'in (bkz. yukarida) lacivert->siyah degradesi - bu yuzden
  // transparent (bkz. EmojiPickerSheet.tsx'teki ayni duzen).
  screen: { flex: 1, backgroundColor: "transparent", padding: 20 },
  // "flex-end" (alttan hizali) - geri ikonu (backButton, 38x38) ile logo
  // FARKLI yukseklikte (30) oldugu icin "center" ile ortalanirlarsa gorsel
  // olarak ayni hizada DURMUYORLARDI (bkz. topBarLogo). SABIT "height: 38"
  // KALDIRILDI - logo'nun gorsel tabanini ikonlarla hizalamak icin asagida
  // eklenen marginBottom, satirin yuksekligini kendi (30+marginBottom)
  // toplamindan DAHA FAZLA gerektiriyordu, sabit 38'lik yukseklikte bu
  // tasma/kirpilma riski yaratiyordu (logo kucuk/kirpilmis GORUNEBILIYORDU).
  // Yukseklik artik en uzun cocuga (en buyuk ihtiyaca) gore KENDILIGINDEN
  // hesaplaniyor.
  topBar: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 12 },
  // Kullanici: "Üstbarın yüksekliğini arttırıp biraz geri ikonunu aşağı
  // kaydırsan gönderi oluştur ekranı gibi" - SADECE platform ALT
  // ekranlarinda (YouTube/Web/Netflix/vb., mode !== "grid") uygulanir, ana
  // platform secme ekraninin KENDISI (grid) kullanici "ben platform
  // ekranlarindan bahsediyorum" diyerek bunun DISINDA tuttu. UserProfileScreen.tsx'teki
  // "Gönderi Oluştur" basligiyla (composerHeaderRow) AYNI ek dikey bosluk.
  topBarTall: { paddingTop: 14, paddingBottom: 14, marginBottom: 6 },
  // Kullanici: "Üstbar biraz küçülmüş ama hala çok yüksek, yüksekliğini
  // biraz daha küçültelim" - SADECE embedded ("Oluştur" sekmesi) alt
  // ekranlarinda topBarTall yerine bu daha kompakt hali kullaniliyor,
  // Modal/sheet (RoomScreen icindeki) kullanimi ETKILENMIYOR.
  // Kullanici: "üstbarının yüksekliğini arttırmadan geri ikonunu 5px daha
  // aşağı kaydır" - paddingBottom zaten 3'te (0'in altina inemez), bu
  // yuzden paddingTop'a eklenen 5'in 3'u paddingBottom'dan, kalan 2'si
  // marginBottom'dan dusuldu - TOPLAM (paddingTop+paddingBottom+marginBottom,
  // yani bir sonraki icerigin baslangic noktasi) TIPATIP AYNI (14) kaliyor,
  // sadece ikonun KENDI konumu asagi kayiyor.
  topBarTallEmbedded: { paddingTop: 12, paddingBottom: 0, marginBottom: 2 },
  backButton: { width: 38, height: 38, justifyContent: "center", alignItems: "center", marginTop: 10 },
  webToolbar: { flex: 1, flexDirection: "row", alignItems: "center", height: 38, marginLeft: 6, gap: 2 },
  webAddressPill: { flex: 1, height: 34, borderRadius: 17, backgroundColor: "rgba(255,255,255,0.10)", justifyContent: "center", paddingHorizontal: 14, marginRight: 4 },
  webAddressInput: { color: "#FFFFFF", fontSize: 14, padding: 0, ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : null) },
  webToolBtn: { width: 34, height: 38, justifyContent: "center", alignItems: "center" },
  webToolBtnOff: { opacity: 0.3 },
  webProgressTrack: { height: 2, marginHorizontal: -20, marginTop: -2, backgroundColor: "rgba(255,255,255,0.08)" },
  webProgressFill: { height: 2, backgroundColor: "#4FC3F7" },
  // topBar "flex-end" (alttan hizali) - ama geri ikonu kendi 38x38 kutusunun
  // icinde tabanindan boslukluyken logo PNG'sindeki "LUNA" yazisi kendi
  // kutusunun neredeyse tabanina kadar uzaniyor - kutular alttan hizlansa
  // bile yazi daha asagida GORUNUYORDU (piksel olculdu). marginBottom bunu
  // yukari kaydirip gercek GORSEL tabanlari esitliyor.
  searchBarBorder: {
    borderRadius: 27,
    padding: 2,
    marginBottom: 24,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    height: 48,
    borderRadius: 26,
    paddingHorizontal: 18,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 15,
    paddingVertical: 0,
    includeFontPadding: false,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  // marginBottom: altbarin ARKASINDAN video gecsin istegi (bkz. DiscoverScreen
  // ile ayni davranis) - negatif deger, playlist scroll kutusunun GERCEK
  // ekran altina (y=915, viewport sonu) kadar uzanmasini sagliyor - DAHA
  // FAZLASI (orn. -150) denendi ama o zaman kutu viewport'un da DISINA
  // tasiyordu, son video o zaman tamamen gorunmez oluyordu (ekranin
  // disina cikan kismi hic cizilmiyordu). -88 ile kutunun alt kenari TAM
  // viewport sonuna denk geliyor (DOM olcumuyle dogrulandi: rectBottom=915),
  // boylece son video hala ULASILABILIR/GORUNUR kaliyor, sadece altbarin
  // KAPATTIGI kisim (Discover'daki oda kartlariyla AYNI sekilde) gizleniyor.
  gridScreen: { flex: 1, marginTop: -20, marginHorizontal: -20, marginBottom: -88 },
  gridInset: { paddingHorizontal: 20 },
  playlistScroll: { flex: 1 },
  list: { flexDirection: "row", flexWrap: "wrap" },
  playlistTabBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 6,
    paddingBottom: 6,
  },
  playlistTabDivider: { height: 1 },
  playlistTabBtn: { padding: 6 },
  // paddingBottom: 80 - gridScreen'in marginBottom:-88 ile viewport sonuna
  // (altbarin GERISINE) kadar uzatilmasi, playlist'in EN SONUNA kadar
  // kaydirildiginda SON videonun altbarin arkasinda SIKISIP KALMASINA
  // (hic tam gorunememesine) sebep oluyordu - bu ekstra bosluk, scroll'un
  // altbarin yuksekligi (~68px) kadar DAHA ILERI gidebilmesini saglayip son
  // videonun da tam, kesilmeden gorunebilmesini (Discover'daki gibi
  // ulasilabilir kalmasini) sagliyor.
  playlistContent: { paddingTop: 4, paddingBottom: 80 },
  playlistVideoCard: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 10 },
  playlistVideoThumb: {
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
  playlistVideoThumbImage: { width: "100%", height: "100%" },
  playlistVideoInfo: { flex: 1, minWidth: 0, marginTop: 10 },
  playlistVideoTitleRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  playlistVideoTitle: { color: "#F5F0E6", fontSize: 13, fontWeight: "600", flexShrink: 1 },
  playlistVideoPlatformRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 },
  playlistVideoPlatformText: { color: "#9A8F80", fontSize: 11, fontWeight: "700" },
  playlistVideoMeta: { color: "#9A8F80", fontSize: 11, fontWeight: "700", marginTop: 2 },
  playlistVideoDivider: { height: 1, backgroundColor: "#141414", marginVertical: 4, marginHorizontal: -20 },
  playlistMenuAnchor: { position: "relative" },
  // Kullanici: "kutu dışında herhangi bir yere bastığımızda kaybolmalı" -
  // tam ekrani kaplayip disina basinca kapatiyor (bkz. renderPlaylistItemMenu
  // - Modal icindeki backdrop), icerigi hem yatayda hem dikeyde ortalar.
  // Kullanici: "kararmasaydı ekran dahada güzel olurdu" - arka plan
  // KARARTILMIYOR, tamamen saydam (ekranin geri kalani aynen gorunuyor).
  playlistMenuBackdrop: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  // Artik butona ANKRAJLI bir dropdown DEGIL - ekranin ortasinda duran,
  // kendi icerigine gore boyutlanan (yukseklik+genislik) bir kutu.
  playlistMenuPopup: {
    backgroundColor: "#15202B",
    borderRadius: 14,
    paddingVertical: 4,
    minWidth: 220,
    maxWidth: "80%",
    overflow: "hidden",
  },
  // Kullanici: "üstünde videonun ismi de yazmalı".
  playlistMenuTitle: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  // Muzik sekmesi ikonu EKRANIN SOLUNA yakin dursun diye - sag kenara
  // yaslanan playlistMenuPopup burada EKRAN DISINA taserdi, bu yuzden
  // soldan hizalanan ayri bir varyant.
  playlistMenuPopupLeft: {
    position: "absolute",
    top: "100%",
    left: 0,
    marginTop: 8,
    backgroundColor: "#15202B",
    borderRadius: 14,
    paddingVertical: 4,
    minWidth: 190,
    zIndex: 10,
    overflow: "hidden",
  },
  // Dizi/Film sekmesi tam ORTADA - kutusu da ekranin tam ortasina gelsin diye
  // (Muzik solda/Bos sagda duran kutularla GORSEL OLARAK dengeli dursun).
  playlistMenuPopupCenter: {
    position: "absolute",
    top: "100%",
    left: "50%",
    marginLeft: -95,
    marginTop: 8,
    backgroundColor: "#15202B",
    borderRadius: 14,
    paddingVertical: 4,
    minWidth: 190,
    zIndex: 10,
    overflow: "hidden",
  },
  playlistMenuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginHorizontal: 6,
    borderRadius: 12,
  },
  playlistMenuRowText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
  listItem: { width: "33.333%", paddingHorizontal: 1 },
  listItemLogo: {
    aspectRatio: 2,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
    padding: 10,
  },
  listItemLogoImage: { width: "100%", height: "100%" },
  webLogoRow: { flexDirection: "row", alignItems: "center", gap: 9 },
  webLogoIcon: { width: 32, height: 32 },
  webLogoTextImage: { width: 55, height: 17 },
  title: { color: theme.text, fontSize: 22, fontWeight: "700" },
  historyScreen: { flex: 1 },
  historyLoading: { marginTop: 60 },
  historyEmptyText: { color: theme.textMuted, fontSize: 14, marginTop: 40, textAlign: "center" },
  historyGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", marginTop: 20 },
  historyCard: { width: "48%", marginBottom: 20 },
  historyThumb: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: 10,
    backgroundColor: "#15151a",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    marginBottom: 8,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  historyThumbImage: { width: "100%", height: "100%" },
  historyTitle: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
  historyMeta: { color: theme.textMuted, fontSize: 11, fontWeight: "600", marginTop: 3 },
  // Kullanici: "tam profesyonel bir mini tarayıcı olmalı" - gercek bir
  // mobil tarayicinin (Chrome/Safari) ust cubugunu taklit eden adres
  // cubugu + geri/ileri/yenile + ilerleme cubugu + canli WebView.
  browserContainer: { flex: 1, marginTop: 4 },
  // Kullanici: "Search çubuğunu beyaz yap ve yüksekliğini arttır sonra
  // dünya ikonunun altına koy" - artik ayri bir ust satir DEGIL, karsilama
  // ekranindaki buyuk dunya ikonunun HEMEN altinda, kendi genisligini
  // ebeveyninden (browserEmptyState) alan beyaz/yuksek bir cubuk.
  addressBarPill: {
    alignSelf: "stretch",
    // Kullanici: "Globeyi niye indirdin search çubuğu demiştim" - globe
    // ESKI konumuna donduruldu (browserEmptyState paddingTop tekrar 4),
    // SADECE arama cubugu kendi marginTop'uyla asagi kaydiriliyor.
    // Kullanici: "Şimdi search çubuğunu bunun üstüne al" - search cubugu
    // artik globe'un hemen altinda degil, dogrudan kartin USTUNDE.
    // Kullanici: "Search çubuğu ve sık kullanılanlar kutusunun yerini
    // değiştirmeden logoyu aşşağı doğru baya bi kaydır" - logo marginTop'u
    // arttirildiginda (160px) buradan ayni miktar DUSULEREK search
    // cubugunun/kartin konumu SABIT tutuluyor.
    marginTop: 82,
    // Kullanici: "Bu search çubuğunun genişliği discover ekranındakiyle
    // aynı olsun" - DiscoverScreen.tsx'teki arama cubugu (searchBarBorder)
    // ekranin GERCEK kenarindan 16px bosluklu; burada ekran (screen
    // padding:20) + browserEmptyState (paddingHorizontal:32) toplam 52px
    // ic bosluk biriktirdigi icin, 16px'e inmek icin -36 negatif kenar
    // boslugu gerekiyor (20+32-36=16).
    marginHorizontal: -36,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 44,
    borderRadius: 22,
    paddingHorizontal: 18,
    backgroundColor: "#FFFFFF",
  },
  addressBarInput: {
    flex: 1,
    color: "#111111",
    fontSize: 15,
    paddingVertical: 0,
    includeFontPadding: false,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  browserGlobeIcon: {},
  // Kullanici: "Search çubuğunun altına kompakt bir sık kullanılan siteler
  // alanı yapalım" - 4 kisa yol, tek satirda, kucuk harf rozetleri +
  // etiket.
  // Kullanici: ekran goruntusu gonderip "kuyu düzeni gibi birşey
  // yapsaydık" dedi - referanstaki gibi KOYU bir KART icinde, beyaz
  // yuvarlak-kare ikon rozetleri + altlarinda etiket. Baslik/"Tümünü
  // Gör" YOK, dogrudan search cubugunun altina siraliyor.
  // Kullanici: "Kutunun içinde sol üstte olucak" - baslik artik kartin
  // ICINDE, sol ust kosede (kartin kendi ic paddingini kullaniyor).
  quickSitesTitle: {
    alignSelf: "flex-start",
    marginLeft: 10,
    marginBottom: 14,
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  quickSitesCard: {
    alignSelf: "stretch",
    marginHorizontal: -36,
    marginTop: 20,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    borderRadius: 24,
    paddingVertical: 18,
    paddingHorizontal: 16,
  },
  // Kullanici: "kutu hep aynı boyutunda kalmalıydı henüz ziyaret edilen
  // site olmasada" - 0 ile 15 site arasinda (3 dolu satir kadar) HER
  // ZAMAN ayni minimum yukseklik, kutu boyutu site sayisina gore
  // kuculup buyumuyor.
  quickSitesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignContent: "flex-start",
    rowGap: 20,
    minHeight: 240,
  },
  // Kullanici: "Her bir satırda 4 değil 5 site olmalı" - rozet/etiket
  // kuculdu ki 5'i tek satira sigsin.
  quickSiteItem: { alignItems: "center", gap: 6, width: 58 },
  quickSiteIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  quickSiteFaviconImg: { width: 28, height: 28 },
  quickSiteLetter: { fontSize: 18, fontWeight: "800", color: theme.textMuted },
  quickSiteLabel: { color: theme.textMuted, fontSize: 10, fontWeight: "600" },
  browserError: { marginTop: 10 },
  // Kullanici: "search çubuğu ve web ikonu yukarı kaydı onlar aynı
  // yerinde dursa kutucuk alta doğru uzasa" - ARTIK ortalanmiyor:
  // globe+search sabit bir ust bosluktan baslayip orada SABIT kalıyor,
  // alttaki kart (quickSitesCard) satir eklendikce sadece asagiya dogru
  // buyuyor, yukaridakileri YERINDEN OYNATMIYOR.
  browserEmptyState: {
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 32,
    paddingTop: 4,
  },
  browserWebviewWrap: { flex: 1, marginTop: 12, marginHorizontal: -20, marginBottom: -20 },
  youtubeContainer: { flex: 1, marginHorizontal: -20, marginBottom: -20, backgroundColor: theme.bg },
  // backgroundColor: WebView sayfa icerigini CIZMEDEN once (sayfa yuklenirken)
  // varsayilan olarak BEYAZ gosteriyordu - bizim koyu temamizla uyusmayip
  // goze batan bir yanip sonme/flash yaratiyordu.
  webview: { flex: 1, backgroundColor: theme.bg },
  webviewHidden: { position: "absolute", width: 0, height: 0, opacity: 0 },
  webTabCount: { width: 21, height: 21, borderRadius: 6, borderWidth: 1.8, borderColor: "#FFFFFF", justifyContent: "center", alignItems: "center" },
  webTabCountText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  webTabsPanel: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: "#16161D", paddingHorizontal: 14, paddingTop: 8, paddingBottom: 12, borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  webTabRow: { flexDirection: "row", alignItems: "center", height: 52, borderRadius: 12, paddingLeft: 12, marginBottom: 6, backgroundColor: "rgba(255,255,255,0.06)" },
  webTabRowActive: { backgroundColor: "rgba(255,255,255,0.16)" },
  webTabRowMain: { flex: 1, justifyContent: "center", height: 52 },
  webTabTitle: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
  webTabDomain: { color: "rgba(255,255,255,0.55)", fontSize: 12, marginTop: 2 },
  webTabClose: { width: 44, height: 52, justifyContent: "center", alignItems: "center" },
  webTabNew: { flexDirection: "row", alignItems: "center", justifyContent: "center", height: 44, borderRadius: 12, gap: 8, backgroundColor: "rgba(255,255,255,0.10)" },
  webTabNewText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
  webTabLimit: { color: "rgba(255,255,255,0.7)", fontSize: 12, textAlign: "center", marginTop: 8 },
  youtubeLoadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.8)",
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  youtubeLoadingText: { color: "#FFFFFF", fontSize: 15 },
  externalEscapeBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  externalEscapeBtnText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  error: { color: theme.danger, fontSize: 13 },
  primaryButton: { backgroundColor: theme.accent, borderRadius: 10, paddingVertical: 14, alignItems: "center" },
  primaryButtonText: { color: "#04140D", fontWeight: "700", fontSize: 16 },
});

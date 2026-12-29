import { forwardRef, useImperativeHandle, useMemo, useRef, useState, useCallback, useEffect } from "react";
import { StyleSheet, View, Text, TouchableOpacity } from "react-native";
import Spinner from "./Spinner";
import RoomCover from "./RoomCover";
import { WebView, WebViewMessageEvent } from "react-native-webview";
import { VIDEO_BRIDGE_JS } from "../utils/videoBridge";
import { RELATED_CARDS_JS } from "../utils/relatedCards";
import { rememberMyRelated } from "../utils/myRelated";
import { bareDomain, openPlatformApp, platformForUrl } from "../utils/media";
import { Modal } from "react-native";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BackIcon from "./BackIcon";
import { Globe } from "../scaled/lucide";
import { s as scalePx } from "../utils/screenScale";

export interface DrmWebViewPlayerHandle {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  loadVideo: (url: string, startSeconds?: number) => void;
  getCurrentTime: () => number | undefined;
  // Bu oynaticida anlamsiz (gercek ses/kalite/altyazi kontrolu Netflix'in
  // KENDI arayuzunde, bizim erisemedigimiz bir yerde) - MediaPlayer.tsx'in
  // ortak arayuzunu bozmamak icin no-op olarak duruyorlar.
  setVolume: (volume: number) => void;
  setPlaybackRate: (rate: number) => void;
  setSubtitlesEnabled: (enabled: boolean) => void;
  setDubTrack: (index: number) => void;
}

interface Props {
  url: string | null;
  // Kacis kapisi butonunda ("↗ Netflix'de aç") gosterilir.
  label?: string;
  // Varsa (odaya kapak verilmisse) video oturana kadar bu gosterilir.
  coverUrl?: string | null;
  onStateChange?: (isPlaying: boolean, currentTime: number) => void;
  onBuffering?: (isBuffering: boolean) => void;
  onDuration?: (seconds: number) => void;
  onEnded?: () => void;
  // Host, uygulama ICI tarayicida Netflix/Disney+ vb. icinde BASKA bir
  // basliga/filme gecince (orn. anasayfadan bir diziye tiklayinca) URL
  // degisir - bunu RoomScreen'e bildiriyoruz ki yeni "source.url" sunucuya
  // gonderilsin ve TAKIPCILERIN kendi WebView'i de ayni sayfaya gitsin
  // (bkz. RoomScreen.tsx appliedSourceUrlRef - syncable oldugu icin source
  // degisince otomatik loadVideo() cagrilir).
  onUrlChange?: (url: string, title?: string, cover?: string) => void;
  fullscreen?: boolean;
}

// Masaustu tarayici eklentimizdeki (extension/src/content.js) AYNI teknik:
// sayfadaki GERCEK <video> etiketini bulup oynat/durdur/saniye bilgisini
// yakalamak. Fark: orada bir Socket.IO baglantisi WebView'in kendi
// JS'inin icinde tutuluyordu (ayri bir tarayici sekmesi oldugu icin) -
// burada ise React Native tarafi ZATEN bir soket tutuyor (services/socket.ts),
// bu yuzden enjekte edilen script sadece postMessage ile DISARI bildiriyor/
// disaridan gelen komutlari uyguluyor, kendi agini kurmuyor.
// UA string'i "userAgent" prop'uyla degistirmek SADECE navigator.userAgent VE
// HTTP User-Agent basligini degistiriyor - navigator.userAgentData (Client
// Hints) bu degisiklige dahil DEGIL, cunku onu tarayici motorunun KENDISI
// (gercek Chromium surumune gore) dolduruyor. Bir site UA string'ine "Android
// Chrome 131" yazsa bile userAgentData tutarsiz/eksikse (orn. WebView'in
// kendi kimligini belli etmesi) bu bir "gommulu WebView" sinyali olarak
// algilanip bot/cihaz korumasina (Netflix'in "uygulamayi indir" engeli gibi)
// takilabiliyor - Google'in kendi WebView belgeleri bunun GERCEKTEN boyle
// kontrol edildigini dogruluyor. Bu yuzden UA string'iyle TUTARLI bir
// userAgentData nesnesini de JS tarafinda taklit ediyoruz (HTTP Client Hints
// basliklarini native kod olmadan degistiremiyoruz ama cogu tespit scripti
// once bu JS nesnesine bakiyor).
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
// biner). Bu yuzden bu karta BENZEYEN (bilinen Turkce/Ingilizce metinleri
// iceren, ekranin buyuk kismini kaplayan sabit/mutlak konumlu) bir eleman
// bulursak gizleyip altinda gercek bir <video> olusuyor mu diye devam
// ediyoruz - deneysel bir sezgisel yontem, Netflix'in GERCEK DOM yapisini
// bu sandbox'tan goremedigimiz icin kesin degil, cihazda test edilmeli.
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

const INJECTED_JS = `
${USER_AGENT_DATA_PATCH_JS}
${APP_PROMO_DISMISS_JS}
${VIDEO_BRIDGE_JS}
${RELATED_CARDS_JS}
(function () {
  if (window.__lunaInstalled) return;
  window.__lunaInstalled = true;

  function post(msg) {
    window.__lunaSendUp(msg);
  }

  // ---- GOOGLE DRIVE ----
  // Drive'in onizleme sayfasinda video, Drive'in kendi ic oynaticisinda
  // (ayri bir cerceve) durur; Android'de o cerceveye kod giremez. Bu yuzden
  // oynaticiya SAYFANIN ICINDEN, YouTube'un resmi gomme komutlariyla
  // (postMessage: playVideo/pauseVideo/seekTo/setPlaybackRate) komut verilir
  // ve durum (saniye, sure, oynuyor mu) ayni yoldan okunur. Ekranda yalnizca
  // video kalir; dugmeler LUNA'nin kendi dugmeleridir (bkz. RoomScreen).
  if (window !== window.top && location.hostname === "youtube.googleapis.com" && location.search.indexOf("ps=docs") !== -1) return;
  if (window === window.top && location.hostname === "drive.google.com" && location.pathname.indexOf("/file/d/") === 0) {
    (function () {
      var frame = null, info = {}, heard = false, wasPlaying = false, sentDuration = 0, lastEmit = 0, endedSent = false, filledOk = false;
      function send(o) {
        try { if (frame && frame.contentWindow) frame.contentWindow.postMessage(JSON.stringify(o), "*"); } catch (e) {}
      }
      function cmd(func, args) { send({ event: "command", func: func, args: args || [], id: 1, channel: "widget" }); }
      function fillFrame() {
        if (!document.getElementById("__lunaDriveStyle")) {
          var st = document.createElement("style");
          st.id = "__lunaDriveStyle";
          st.textContent = "html,body{background:#000!important;overflow:hidden!important}body *{visibility:hidden!important}iframe.__lunaDrive{visibility:visible!important;position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;border:0!important;z-index:2147483647!important;transform:none!important}";
          (document.head || document.documentElement).appendChild(st);
        }
        frame.classList.add("__lunaDrive");
        // Ust ogelerdeki "transform" sabit konumu bozar - kaldirilir.
        for (var a = frame.parentElement; a && a !== document.documentElement; a = a.parentElement) {
          var cs = window.getComputedStyle(a);
          if (cs.transform !== "none" || cs.filter !== "none" || cs.perspective !== "none") {
            a.style.setProperty("transform", "none", "important");
            a.style.setProperty("filter", "none", "important");
            a.style.setProperty("perspective", "none", "important");
          }
        }
        var r = frame.getBoundingClientRect();
        if (Math.abs(r.width - window.innerWidth) < 3 && Math.abs(r.height - window.innerHeight) < 3 && !filledOk) {
          filledOk = true;
          post({ type: "filled" });
        }
      }
      function emit(force) {
        var s = info.playerState;
        if (s === undefined) return;
        // 1 oynuyor, 2 durdu, 3 yukleniyor (onceki durumu korur), 0 bitti.
        var playing = s === 1 || (s === 3 && wasPlaying);
        var now = Date.now();
        if (!force && now - lastEmit < 500) return;
        lastEmit = now;
        wasPlaying = playing;
        post({ type: "state", isPlaying: playing, currentTime: Number(info.currentTime) || 0, rate: Number(info.playbackRate) || 1, live: false });
      }
      window.addEventListener("message", function (e) {
        if (!frame || e.source !== frame.contentWindow) return;
        var d = e.data;
        try { if (typeof d === "string") d = JSON.parse(d); } catch (err) { return; }
        if (!d || !d.event) return;
        heard = true;
        var before = info.playerState;
        if (d.info && typeof d.info === "object") {
          for (var k in d.info) info[k] = d.info[k];
        } else if (d.event === "onStateChange" && typeof d.info === "number") {
          info.playerState = d.info;
        }
        var dur = Number(info.duration);
        if (dur > 0 && isFinite(dur) && Math.abs(dur - sentDuration) > 0.5) {
          sentDuration = dur;
          post({ type: "duration", seconds: dur });
        }
        if (info.playerState !== before) {
          post({ type: "buffering", isBuffering: info.playerState === 3 });
          if (info.playerState === 0) {
            if (!endedSent) { endedSent = true; post({ type: "ended" }); }
          } else if (info.playerState === 1) endedSent = false;
          emit(true);
        } else emit(false);
      });
      function onCmd(e) {
        var c;
        try { c = JSON.parse(e.data); } catch (err) { return; }
        if (!c || !frame) return;
        if (c.type === "play") cmd("playVideo");
        else if (c.type === "pause") cmd("pauseVideo");
        else if (c.type === "seek" && c.seconds >= 0) { info.currentTime = c.seconds; cmd("seekTo", [c.seconds, true]); }
        else if (c.type === "rate" && c.rate > 0) cmd("setPlaybackRate", [c.rate]);
      }
      document.addEventListener("message", onCmd); // Android
      window.addEventListener("message", onCmd); // iOS
      window.__lunaPing = function () {
        post({ type: "ready" });
        if (filledOk) post({ type: "filled" });
      };
      setInterval(function () {
        var f = document.querySelector('iframe[src*="youtube.googleapis.com/embed"]');
        if (f && f !== frame) { frame = f; heard = false; filledOk = false; info = {}; }
        if (!frame) return;
        fillFrame();
        // Oynatici "dinliyorum" mesajini alana kadar tekrar gonderilir.
        if (!heard) send({ event: "listening", id: 1, channel: "widget" });
      }, 500);
      post({ type: "ready" });
    })();
    return;
  }

  var video = null;
  var heartbeatTimer = null;
  // REKLAM videosu mu? Siteler reklami ayri bir video ogesinde, reklam
  // kutusunun icinde oynatir (Google IMA: "ima_slot", "ad-container" vb.).
  // Reklam oynarken: sarma ve hiz komutu UYGULANMAZ (reklam atlanmasin),
  // saniye/sure/"bitti" bilgisi odaya BILDIRILMEZ (reklamin saniyesi videonun
  // saniyesi degildir). Reklam bitince asil video kaldigi yerden esitlenir.
  var AD_WORDS = { ima: 1, ad: 1, ads: 1, advert: 1, adverts: 1, advertisement: 1, preroll: 1, midroll: 1, vast: 1, adslot: 1, adcontainer: 1, adplayer: 1 };
  function isAdVideo(v) {
    var n = v;
    for (var i = 0; i < 7 && n && n !== document.body; i++) {
      var words = (String(n.className && n.className.baseVal !== undefined ? n.className.baseVal : n.className || "") + " " + (n.id || "")).toLowerCase().split(/[^a-z0-9]+/);
      for (var w = 0; w < words.length; w++) if (AD_WORDS[words[w]] === 1) return true;
      n = n.parentElement || (n.getRootNode && n.getRootNode().host) || null;
    }
    return false;
  }
  // Canli yayin: sure sonsuz, ya da (Twitch gibi) iki gunden uzun bir sayi.
  function isLive(v) {
    return !!v && v.readyState >= 1 && (!isFinite(v.duration) || v.duration > 172800);
  }

  function attach(v) {
    if (v === video) return;
    video = v;
    video.addEventListener("play", emitState);
    video.addEventListener("pause", emitState);
    video.addEventListener("seeked", emitState);
    // Bazi siteler asil videodan once 1 saniyelik bos bir video oynatir (OK.ru):
    // onun bitisi "video bitti" sayilmaz.
    // Reklam da ayni video ogesinde oynar (Dailymotion): reklam bitince
    // "ended" gelir ama hemen ardindan asil video baslar. Bu yuzden kisa bir
    // sure beklenir; video hala bitmis durumdaysa "video bitti" denir.
    video.addEventListener("ended", function () {
      if (video.duration < 3 || isAdVideo(video)) return;
      var v0 = video;
      setTimeout(function () {
        if (video === v0 && v0.ended && v0.paused) post({ type: "ended" });
      }, 1500);
    });
    // Sure bilgisi: video, bu kod ona baglanmadan ONCE yuklenmis olabilir
    // (o zaman "loadedmetadata" bir daha gelmez) - bu yuzden baglanir
    // baglanmaz da bildirilir; sure sonradan degisirse (canli/HLS) tekrar.
    function emitDuration() {
      // Canli yayinda sure yoktur (sonsuz ya da anlamsiz buyuk sayi) - bildirilmez.
      if (!isAdVideo(video) && isFinite(video.duration) && video.duration > 0 && video.duration <= 172800) post({ type: "duration", seconds: video.duration });
    }
    video.addEventListener("loadedmetadata", emitDuration);
    video.addEventListener("durationchange", emitDuration);
    emitDuration();
    video.addEventListener("waiting", function () { post({ type: "buffering", isBuffering: true }); });
    video.addEventListener("playing", function () { post({ type: "buffering", isBuffering: false }); });
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    // Hassas senkron icin sik bildirim (uygulama aradaki sureyi hizla carparak tahmin eder).
    heartbeatTimer = setInterval(function () {
      if (!video.paused) emitState();
    }, 500);
    emitState();
  }

  function emitState() {
    if (!video || isAdVideo(video)) return;
    post({ type: "state", isPlaying: !video.paused && !video.ended, currentTime: video.currentTime, rate: video.playbackRate || 1, live: isLive(video) });
  }

  // --- Videoyu video alanina oturtma ---------------------------------
  // Odada sayfanin TAMAMI degil yalnizca OYNATICI gorunsun: oynatici kutusu
  // (video + sitenin kendi dugmeleri) ekrana sabitlenip alani doldurur.
  // Video bir ic cercevedeyse, ust sayfa o cerceveyi ayni sekilde sabitler.
  // DRM'li platformlara (kendi tam sayfa oynaticilari var) dokunulmaz.
  var installedAt = Date.now();
  var NO_FILL = /(^|\\.)(netflix|primevideo|amazon|disneyplus|max|hbomax|crunchyroll)\\./i.test(location.hostname);
  var FILL_CLASS = "__lunaFill";
  function ensureFillStyle() {
    if (document.getElementById("__lunaFillStyle")) return;
    var st = document.createElement("style");
    st.id = "__lunaFillStyle";
    st.textContent =
      "." + FILL_CLASS + "{position:fixed!important;top:0!important;left:0!important;right:0!important;bottom:0!important;" +
      "width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;min-width:0!important;min-height:0!important;" +
      "margin:0!important;padding:0!important;border:0!important;transform:none!important;z-index:2147483646!important;background:#000!important;}" +
      "video." + FILL_CLASS + ",." + FILL_CLASS + " video{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:contain!important;}" +
      "html.__lunaFillRoot,html.__lunaFillRoot body{overflow:hidden!important;background:#000!important;}" +
      // Video kutusunda YALNIZCA oynatici gorunsun: sayfanin geri kalani
      // (menuler, cerez kutusu, "uygulamada ac" seritleri) gizlenir.
      "html.__lunaFillRoot body *{visibility:hidden!important;}" +
      "html.__lunaFillRoot ." + FILL_CLASS + ",html.__lunaFillRoot ." + FILL_CLASS + " *{visibility:visible!important;}" +
      // Ust kapsayicilar sabitlemeyi bozmasin (transform/filter icindeki
      // "fixed" ekrana degil o kapsayiciya gore yerlesir).
      ".__lunaFillPath{transform:none!important;filter:none!important;perspective:none!important;contain:none!important;" +
      "will-change:auto!important;overflow:visible!important;z-index:auto!important;opacity:1!important;}";
    (document.head || document.documentElement).appendChild(st);
  }
  var filled = null;
  function fill(el) {
    if (NO_FILL || !el || el === filled) return;
    ensureFillStyle();
    if (filled) filled.classList.remove(FILL_CLASS);
    var old = document.querySelectorAll(".__lunaFillPath");
    for (var k = 0; k < old.length; k++) old[k].classList.remove("__lunaFillPath");
    filled = el;
    el.classList.add(FILL_CLASS);
    // Uygulama, oynatici oturana kadar sayfanin ustunu kapak resmiyle orter.
    post({ type: "filled" });
    for (var a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) a.classList.add("__lunaFillPath");
    document.documentElement.classList.add("__lunaFillRoot");
  }
  // Oynatici kutusu: videoyla HEMEN HEMEN ayni boyuttaki en ustteki kapsayici
  // (sitenin oynat/sure cubugu gibi dugmeleri bunun icindedir).
  function playerBox(v) {
    var r = v.getBoundingClientRect();
    if (r.width < 40 || r.height < 40) return v;
    var best = v;
    var node = v.parentElement;
    for (var i = 0; i < 8 && node && node !== document.body && node !== document.documentElement; i++) {
      var b = node.getBoundingClientRect();
      // Siki esik: videonun ustundeki baslik satiri (profil resmi, kullanici
      // adi - orn. X gonderisi) kutuya DAHIL olmasin.
      if (b.width > r.width * 1.06 || b.height > r.height * 1.12) break;
      best = node;
      node = node.parentElement;
    }
    return best;
  }
  // Oynatici sayfanin "kapali bolmesinde" (shadow DOM - orn. VK'nin telefon
  // surumu) ise sayfanin stil kurallari iceri ULASMAZ: bolmenin SAHIBI olan
  // dis oge sabitlenir, iceride videoya kadar olan kutular da satir ici
  // stille %100 yapilir.
  function shadowHostOf(el) {
    var root = el.getRootNode && el.getRootNode();
    return root && root.host ? root.host : null;
  }
  function stretchInside(v) {
    for (var n = v; n; n = n.parentElement) {
      n.style.setProperty("width", "100%", "important");
      n.style.setProperty("height", "100%", "important");
      n.style.setProperty("max-width", "none", "important");
      n.style.setProperty("max-height", "none", "important");
      if (n === v) n.style.setProperty("object-fit", "contain", "important");
    }
  }
  // Oturdu mu? Video ekranin enini ya da boyunu (neredeyse) dolduruyor ve
  // ekranin icinde kaliyorsa evet.
  function fitsViewport(v) {
    var r = v.getBoundingClientRect();
    var W = window.innerWidth, H = window.innerHeight;
    if (r.width < 2 || r.height < 2) return false;
    var inside = r.left >= -2 && r.top >= -2 && r.right <= W + 2 && r.bottom <= H + 2;
    return inside && (r.width >= W * 0.9 || r.height >= H * 0.9);
  }
  // Sinif kurallari yetmediyse (site, videoyu oran kutulari / mutlak konumlu
  // ara kutularla sariyorsa - orn. X): videodan oynatici kutusuna kadar HER
  // ara kutu satir ici stille ekrana sabitlenir. Ara kutularin icindeki
  // sitenin kendi dugmeleri yerlerini korur.
  function pin(el, isVideo) {
    var st = el.style;
    var set = function (k, val) { st.setProperty(k, val, "important"); };
    set("position", "fixed"); set("top", "0"); set("left", "0"); set("right", "0"); set("bottom", "0");
    set("width", "100vw"); set("height", "100vh");
    set("max-width", "none"); set("max-height", "none"); set("min-width", "0"); set("min-height", "0");
    set("margin", "0"); set("padding", "0"); set("transform", "none"); set("border", "0"); set("border-radius", "0");
    if (isVideo) { set("object-fit", "contain"); set("background", "#000"); }
  }
  // Kutunun icinde olup videonun USTUNE gelmeyen komsular (baslik satiri,
  // metin) gizlenir; videonun ustundekiler (sitenin dugmeleri) kalir.
  function hideOutside(node, vr) {
    var par = node.parentElement;
    if (!par) return;
    for (var i = 0; i < par.children.length; i++) {
      var sib = par.children[i];
      if (sib === node) continue;
      var b = sib.getBoundingClientRect();
      var overlaps = b.width > 0 && b.height > 0 && b.left < vr.right - 2 && b.right > vr.left + 2 && b.top < vr.bottom - 2 && b.bottom > vr.top + 2;
      // "visibility" yetmez: kutu icindeki her sey sinif kuraliyla gorunur yapiliyor.
      if (!overlaps) sib.style.setProperty("display", "none", "important");
    }
  }
  function forceFit() {
    if (!video || !filled) return;
    var vr = video.getBoundingClientRect();
    var chain = [];
    for (var c = video; c; c = c.parentElement) {
      chain.push(c);
      if (c === filled) break;
    }
    // Once olc/gizle (konumlar degismeden), sonra sabitle.
    for (var h = 0; h < chain.length; h++) if (chain[h] !== filled) hideOutside(chain[h], vr);
    for (var n = video; n; n = n.parentElement) {
      pin(n, n === video);
      if (n === filled) return;
    }
    // Video kapali bolmedeyse: bolme sahiplerinden kutuya kadar devam et.
    var host = shadowHostOf(video);
    while (host) {
      for (var m = host; m; m = m.parentElement) {
        pin(m, false);
        if (m === filled) return;
      }
      host = shadowHostOf(host);
    }
  }
  var filledFor = null;
  var filledAt = 0;
  var forced = null;
  function fillVideo() {
    if (NO_FILL || !video) return;
    if (filledFor === video && filled && filled.isConnected) {
      // Oturtmadan 1 sn sonra hala oturmadiysa zorla (video basina bir kez).
      if (forced !== video && Date.now() - filledAt > 1000 && !fitsViewport(video)) {
        forced = video;
        forceFit();
      }
      return;
    }
    // Yuklenmemis video: once gercek (yuklenmis) videoyu bekle; 6 sn icinde
    // gelmezse (site videoyu dokunmadan yuklemiyorsa) gorunur buyuk kutuyu oturt.
    if (video.readyState < 1 && video.paused) {
      var vr = video.getBoundingClientRect();
      if (Date.now() - installedAt < 6000 || vr.width < 200 || vr.height < 100) return;
    }
    var target = null;
    var inner = video;
    var host = shadowHostOf(inner);
    while (host) {
      stretchInside(inner);
      inner = host;
      target = host;
      host = shadowHostOf(inner);
    }
    filledFor = video;
    filledAt = Date.now();
    fill(target ? playerBox(target) : playerBox(video));
  }
  // Alt cerceveden video bilgisi geldiyse o cerceveyi sabitle.
  window.addEventListener("message", function (e) {
    if (NO_FILL || typeof e.data !== "string" || e.data.indexOf("__luna:") !== 0) return;
    if (e.data.indexOf('"type":"state"') === -1) return;
    var frames = document.querySelectorAll("iframe");
    for (var i = 0; i < frames.length; i++) {
      if (frames[i].contentWindow === e.source) { fill(frames[i]); break; }
    }
  });

  // --- Gomulu cerceveye gecis (Android) -----------------------------
  // Android'de bu kod YALNIZCA ana sayfaya eklenebiliyor, baska siteden
  // gomulu cercevelerin (iframe) icine giremiyor: video oradaysa ne
  // algilanir ne de komut alir. Cozum: ana sayfada video yoksa ve cerceveden
  // de ses gelmiyorsa (iOS'ta cerceve "buradayim" der, bkz. frameAlive),
  // sayfadaki OYNATICI cercevesinin adresi dogrudan acilir - video artik ana
  // sayfadadir, her sey normal calisir. Her kullanicinin kendi cihazinda
  // olur; odanin adresi DEGISMEZ (tam sayfa gecisi "urlChange" gondermez).
  var childAlive = false;
  var everHadVideo = false;
  window.addEventListener("message", function (e) {
    if (typeof e.data === "string" && e.data.indexOf("__luna:") === 0) childAlive = true;
  });
  var HOP_SKIP = /doubleclick|googlesyndication|googleadservices|adservice|adsystem|\\/ads?[\\/.?]|recaptcha|captcha|challenges\\.cloudflare|accounts\\.google|facebook\\.com\\/plugins|platform\\.twitter|disqus|googletagmanager|imasdk|googleapis|gstatic|google\\.com|about:blank/i;
  function playerFrame() {
    var frames = document.querySelectorAll("iframe[src]");
    var best = null, bestArea = 0;
    for (var i = 0; i < frames.length; i++) {
      var f = frames[i];
      var src = f.src || "";
      if (!/^https?:/i.test(src) || HOP_SKIP.test(src)) continue;
      var r = f.getBoundingClientRect();
      if (r.width < 240 || r.height < 135) continue;
      var ratio = r.width / r.height;
      if (ratio < 1.1 || ratio > 2.6) continue;
      var st = window.getComputedStyle(f);
      if (st.display === "none" || st.visibility === "hidden") continue;
      var area = r.width * r.height;
      if (area > bestArea) { best = f; bestArea = area; }
    }
    return best;
  }
  function maybeHopToFrame() {
    if (window !== window.top || NO_FILL || childAlive) return;
    // Bu sayfada bir kez bile gercek video gorulduyse gecis YAPILMAZ: reklam
    // arasinda video kisa sure kaybolur ve sayfadaki reklam cercevesi
    // (Dailymotion'da denendi) oynatici sanilip aciliyordu.
    if (video && (video.readyState >= 1 || !video.paused)) everHadVideo = true;
    if (everHadVideo) return;
    if (Date.now() - installedAt < 5000) return;
    // Ayni gezinmede en fazla bir gecis (pencere adi sayfalar arasi kalir).
    var m = /^__lunaHop:(\\d+)$/.exec(window.name || "");
    if (m && Date.now() - Number(m[1]) < 20000) return;
    if (video) {
      var vr = video.getBoundingClientRect();
      if (video.readyState >= 1 || !video.paused || (vr.width >= 200 && vr.height >= 100)) return;
    }
    var f = playerFrame();
    if (!f) return;
    var target = f.src;
    // Dailymotion: cercevenin adresinde video numarasi YOK (sayfa onu ayrica
    // iletiyor) - dogrudan acilinca oynatici bos kalir. Numara sayfa
    // adresinden alinip eklenir.
    if (target.indexOf("dailymotion.com/player") !== -1 && target.indexOf("video=") === -1) {
      var dm = (location.pathname.split("/video/")[1] || "").split("/")[0].split("?")[0];
      if (dm) target += (target.indexOf("?") === -1 ? "?" : target.charAt(target.length - 1) === "?" ? "" : "&") + "video=" + encodeURIComponent(dm);
    }
    window.name = "__lunaHop:" + Date.now();
    location.replace(target);
  }

  // --- Sitenin "otomatik sonraki video" anahtari ----------------------
  // Aciksa video bitince site KENDILIGINDEN baska videoya gecer; odada herkes
  // farkli yere gider. Anahtar kapatilir ve gizlenir (sonraki videoyu oda
  // belirler). Kapali bolmelerin (shadow DOM) icine de bakilir.
  var AUTO_NEXT = ['[data-testid="autoplay-next-toggle"]'];
  function deepFind(root, sel, out, depth) {
    var hit = root.querySelectorAll(sel);
    for (var i = 0; i < hit.length; i++) out.push(hit[i]);
    if (depth > 3) return out;
    var all = root.querySelectorAll("*");
    for (var j = 0; j < all.length; j++) {
      if (all[j].shadowRoot) deepFind(all[j].shadowRoot, sel, out, depth + 1);
    }
    return out;
  }
  function disableAutoNext() {
    for (var s = 0; s < AUTO_NEXT.length; s++) {
      var els = deepFind(document, AUTO_NEXT[s], [], 0);
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (el.getAttribute("aria-checked") === "true" && !el.__lunaClickedAt) {
          el.__lunaClickedAt = Date.now();
          el.click();
        } else if (el.getAttribute("aria-checked") === "true" && Date.now() - el.__lunaClickedAt > 3000) {
          // Ilk tiklama tutmadiysa bir kez daha dene.
          el.__lunaClickedAt = Date.now();
          el.click();
        }
        el.style.setProperty("display", "none", "important");
      }
    }
  }

  function scan() {
    maybeHopToFrame();
    try { disableAutoNext(); } catch (e) {}
    var found = window.__lunaPickVideo();
    // Elimizdeki video hala sayfadaysa ve yukluyse, duraklatildi diye
    // sayfadaki baska bir (bos/onizleme) videoya GECILMEZ.
    var keep = video && video.isConnected && video.readyState >= 1 && (found === video || !found || found.paused || found.readyState < 1);
    if (found && found !== video && !keep) attach(found);
    fillVideo();
  }
  scan();
  setInterval(scan, 1000);

  if (window === window.top) {
    var lastUrl = location.href;
    setInterval(function () {
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        // Baslik adresten biraz sonra degisir: kisa bir sure bekleyip yeni
        // sayfanin basligiyla birlikte bildir (arada adres yine degistiyse
        // en son adres gecerlidir).
        var sentFor = lastUrl;
        setTimeout(function () {
          if (location.href !== sentFor) return;
          var om = document.querySelector('meta[property="og:image"],meta[name="og:image"],meta[name="twitter:image"]');
          var oc = om && om.getAttribute("content");
          post({ type: "urlChange", url: sentFor, title: document.title || "", cover: oc && /^https?:/i.test(oc) ? oc : "" });
        }, 1500);
      }
    }, 1000);
    // Uygulama "hazir misin / oturdun mu" diye sorar: sayfa YENIDEN
    // yuklenmeden ayni adrese gecildiginde (site ici gecis) "ready/filled"
    // bir daha gelmez ve yukleme halkasi/kapak takili kalirdi.
    window.__lunaPing = function () {
      post({ type: "ready" });
      if (NO_FILL || (filled && filled.isConnected)) post({ type: "filled" });
    };
  }

  // --- Kucuk video kutusunda oynatici dugmeleri ---------------------------
  // Sifreli platformlarin (Prime Video vb.) oynaticisi sayfayi OLDUGU GIBI
  // gosterir; dugmeleri telefon genisligine gore cizildigi icin odanin kucuk
  // video kutusunda videoyu kapliyordu. Video oynarken ve tam ekran DEGILKEN
  // sayfaya "ekranin yatay genisligi kadar genissin" denir (viewport) ve
  // tarayici onu kutuya sigacak kadar kucultur: dugmeler tam ekrandaki
  // oranlarinda gorunur. Tam ekranda sayfanin kendi ayari geri gelir.
  // Icerige/DRM'e dokunulmaz; yalnizca sayfanin olcegi degisir.
  if (window === window.top && NO_FILL) {
    var vpOriginal = null;
    var vpApplied = "";
    window.__lunaDocked = window.__lunaDocked !== false;
    window.__lunaViewport = function () {
      try {
        var metas = document.querySelectorAll('meta[name="viewport"]');
        var want = window.__lunaDocked && video && video.isConnected && video.readyState >= 1;
        if (want) {
          if (!metas.length) {
            var mm = document.createElement("meta");
            mm.setAttribute("name", "viewport");
            mm.setAttribute("content", "width=device-width, initial-scale=1");
            (document.head || document.documentElement).appendChild(mm);
            metas = [mm];
          }
          // Kutunun genisligi = ekranin KISA kenari, hedef = UZUN kenari.
          // Sayfanin o anki genisligi (innerWidth) KULLANILMAZ: tam ekrandan
          // cikarken ekran henuz donmemisken olculunce yanlis deger hafizada
          // kaliyor ve kucultme bir daha uygulanmiyordu.
          var wide = Math.max(screen.width, screen.height);
          var base = Math.min(screen.width, screen.height);
          if (!(base > 0 && wide > base * 1.2)) return;
          if (vpOriginal === null) {
            var cur = metas[0].getAttribute("content") || "";
            vpOriginal = { content: cur && cur.indexOf("user-scalable=no") === -1 ? cur : "width=device-width, initial-scale=1" };
          }
          var sc = Math.round((base / wide) * 1000) / 1000;
          var content = "width=" + wide + ", initial-scale=" + sc + ", minimum-scale=" + sc + ", maximum-scale=" + sc + ", user-scalable=no";
          for (var i = 0; i < metas.length; i++) if (metas[i].getAttribute("content") !== content) metas[i].setAttribute("content", content);
          vpApplied = content;
        } else if (vpApplied && vpOriginal) {
          for (var j = 0; j < metas.length; j++) if (metas[j].getAttribute("content") === vpApplied) metas[j].setAttribute("content", vpOriginal.content);
          vpApplied = "";
          vpOriginal = null;
        }
      } catch (e) {}
    };
    setInterval(window.__lunaViewport, 1000);
  }

  // --- Prime Video: odayi bozan dugmeler ISLEVSIZ ------------------------
  // Soldaki "X" oynaticiyi kapatip odadaki videoyu sonlandiriyor; "Sahnede"
  // (X-Ray: oyuncu kartlari) ise videonun ustunu kaplayan paneller aciyor.
  // Ikisi de GORUNUR kalir ama dokunuslari sayfaya ULASMAZ (yakalama
  // asamasinda durdurulur). Oynat/duraklat, sarma, altyazi, ses ve ilerleme
  // cubuguna dokunulmaz. Prime'in sinif adlari tahmin edilemedigi icin
  // dugmeler ADLA degil, YAZILARINA ve EKRANDAKI YERLERINE gore taninir;
  // yalnizca video acikken uygulanir (gezinme sayfalari etkilenmez).
  if (/(^|\\.)(primevideo|amazon)\\./i.test(location.hostname)) {
    var CLOSE_RE = /close|kapat|schlie|cerrar|fermer|chiudi|fechar|закры/i;
    var XRAY_RE = /x-?ray/i;
    var SCENE_RE = /^(sahnede|in scene|in der szene|en escena|dans la sc[eè]ne|in scena|em cena|в сцене|x-?ray)$/i;
    function attrText(n) {
      var out = "";
      try {
        out += " " + (typeof n.className === "string" ? n.className : n.getAttribute("class") || "");
        out += " " + (n.id || "") + " " + (n.getAttribute("aria-label") || "") + " " + (n.getAttribute("title") || "") + " " + (n.getAttribute("data-testid") || "");
      } catch (e) {}
      return out;
    }
    // "Sahnede" yazisini tasiyan en kucuk oge (yoksa null).
    function sceneLabel() {
      try {
        var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
        var t;
        while ((t = w.nextNode())) {
          var v = (t.nodeValue || "").trim();
          if (v.length < 2 || v.length > 20 || !SCENE_RE.test(v)) continue;
          var el = t.parentElement;
          var r = el && el.getBoundingClientRect();
          if (!(r && r.width > 0 && r.height > 0)) continue;
          // Yazinin icinde durdugu DUGMEYE cik (kucuk kutu oldugu surece).
          var vw0 = window.innerWidth, vh0 = window.innerHeight;
          while (el.parentElement && el.parentElement !== document.body) {
            var pr = el.parentElement.getBoundingClientRect();
            if (pr.width > vw0 * 0.35 || pr.height > vh0 * 0.3) break;
            el = el.parentElement;
          }
          return el;
        }
      } catch (e) {}
      return null;
    }
    var deadTap = function (e) {
      try {
        // Yalnizca oynatici acikken.
        if (!(video && video.isConnected)) return;
        var vw = window.innerWidth, vh = window.innerHeight;
        var label = sceneLabel();
        var lr = label ? label.getBoundingClientRect() : null;
        var lineY = lr ? lr.top + lr.height / 2 : -1;
        var first = true;
        for (var n = e.target; n && n !== document && n.nodeType === 1 && n !== document.body && n !== document.documentElement; n = n.parentElement) {
          var r = n.getBoundingClientRect();
          var a = attrText(n);
          var small = r.width <= vw * 0.2 && r.height <= vh * 0.4;
          // 1) X: adinda/etiketinde "kapat" gecen kucuk dugme, ya da sol ust
          //    kosedeki kucuk dugme.
          var isClose = small && (CLOSE_RE.test(a) || (r.right <= vw * 0.16 && r.bottom <= vh * 0.32 && r.width >= 12 && r.height >= 12));
          // 2) Sahnede / X-Ray: adinda x-ray gecen oge, ya da "Sahnede"
          //    yazisiyla AYNI satirda duran oge (yazinin kendisi, yanindaki
          //    oyuncu karti ve ok).
          var isXray = XRAY_RE.test(a) && !(first && n.children && n.children.length > 0 && r.height > vh * 0.5);
          var inRow = lr && r.top <= lineY && r.bottom >= lineY && r.height <= lr.height * 2.2 && r.width < vw * 0.98;
          if (isClose || isXray || inRow) {
            e.stopImmediatePropagation();
            e.preventDefault();
            return;
          }
          first = false;
        }
      } catch (err) {}
    };
    ["click", "mousedown", "mouseup", "pointerdown", "pointerup", "touchstart", "touchend"].forEach(function (ev) {
      window.addEventListener(ev, deadTap, { capture: true, passive: false });
    });
  }

  // RN tarafindan "window.postMessage" ile gonderilen uzaktan komutlari
  // uygula (play/pause/seek) - bkz. asagidaki injectJavaScript cagrilari.
  document.addEventListener("message", onRNMessage); // Android
  window.addEventListener("message", onRNMessage); // iOS
  function onRNMessage(e) {
    try {
      var cmd = JSON.parse(e.data);
      if (!video) return;
      if (cmd.type === "play") video.play().catch(function () {});
      else if (cmd.type === "pause") video.pause();
      // Canli yayinda "su saniyeye git" anlamsizdir ve yayini bozar (Twitch'te
      // denendi: yayin duruyor, tekrar baslamiyor) - yok sayilir.
      else if (cmd.type === "seek") { if (!isLive(video) && !isAdVideo(video)) video.currentTime = cmd.seconds; }
      // Senkron icin kisa sureli hiz ayari (canli yayinda uygulanmaz).
      else if (cmd.type === "rate") { if (!isLive(video) && !isAdVideo(video) && cmd.rate > 0) video.playbackRate = cmd.rate; }
    } catch (err) {}
  }

  // Cerceve icindeysek (iOS) ust sayfaya "buradayim" de - gecis yapilmasin.
  if (window !== window.top) post({ type: "frameAlive" });
  if (window === window.top) {
    post({ type: "ready" });
    // Oturtma yapilmayan (DRM'li) platformlarda sayfa oldugu gibi gorunur.
    if (NO_FILL) post({ type: "filled" });
    // Sayfanin kendi kapak resmi (varsa) - video oturana kadar gosterilir.
    var coverTries = 0;
    var coverTimer = setInterval(function () {
      coverTries++;
      var m = document.querySelector('meta[property="og:image"],meta[name="og:image"],meta[name="twitter:image"]');
      var c = m && m.getAttribute("content");
      if (c && /^https?:/i.test(c)) {
        clearInterval(coverTimer);
        post({ type: "meta", cover: c });
      } else if (coverTries > 20) clearInterval(coverTimer);
    }, 500);
  }
  true;
})();
`;

/** Netflix/Disney+/Prime Video/HBO Max gibi DRM'li platformlar icin -
 * KENDI uygulama hesabina degil, uygulama ICINDEKI bu WebView'e (Rave'in
 * de yaptigi gibi, bkz. extension/README tartismasi) actigimiz icin video
 * GERCEKTEN bizim erisebildigimiz bir <video> etiketi olarak var olur ve
 * oynat/durdur/saniye bilgisini (DRM'e hic dokunmadan) yakalayip
 * paylasabiliriz - digerleri AYNI senkron protokolunu (playback:update)
 * masaustu tarayici eklentisiyle birebir paylasir. */
const DrmWebViewPlayer = forwardRef<DrmWebViewPlayerHandle, Props>(
  ({ url, label, coverUrl, onStateChange, onBuffering, onDuration, onEnded, onUrlChange, fullscreen }, ref) => {
    const webviewRef = useRef<WebView>(null);
    const [loading, setLoading] = useState(true);
    // HlsPlayer.tsx'teki AYNI kural: "url" prop'u degisince WebView'i
    // KENDILIGINDEN yeniden yonlendirmiyoruz - bunu yapan tek yer asagidaki
    // imperative loadVideo() metodu, aksi halde prop-degisimi efekti ile
    // dogrudan loadVideo() cagrisi AYNI ANDA iki ayri navigasyon baslatip
    // birbirini yarisirdi. "currentUri" SADECE loadVideo() ile degisir.
    const [currentUri, setCurrentUri] = useState(url);
    const lastKnownRef = useRef({ isPlaying: false, currentTime: 0, updatedAtMs: Date.now() });
    // Sayfanin bildirdigi oynatma hizi ve "canli yayin mi" bilgisi.
    const rateRef = useRef(1);
    const liveRef = useRef(false);
    const estimateNow = () => {
      const last = lastKnownRef.current;
      if (!last.isPlaying) return last.currentTime;
      return last.currentTime + ((Date.now() - last.updatedAtMs) / 1000) * rateRef.current;
    };
    // loadVideo(url, startSeconds) cagrildiginda video HENUZ yok (sayfa
    // daha yeni yonlendi) - bu yuzden hedef saniyeyi burada bekletip, video
    // GERCEKTEN ortaya cikip ilk "state" mesaji gelince uyguluyoruz.
    const pendingSeekRef = useRef<number | null>(null);
    const callbacksRef = useRef({ onStateChange, onBuffering, onDuration, onEnded, onUrlChange });
    callbacksRef.current = { onStateChange, onBuffering, onDuration, onEnded, onUrlChange };

    function sendCommand(cmd: object) {
      const js = `window.postMessage(${JSON.stringify(JSON.stringify(cmd))}, "*"); true;`;
      webviewRef.current?.injectJavaScript(js);
    }

    // ANDROID: "sayfa basinda calistir" kodu yalnizca sayfa yuklenmeye
    // BASLARKEN bir kez gonderilir; yonlendirmeli sitelerde (orn. VK) bu an
    // eski/bos belgeye denk gelip KAYBOLUR - kod hic calismaz (yukleme
    // halkasi kalir, video oturmaz, komutlar gitmez). Bu yuzden kod sayfa
    // yuklenirken ve sonrasinda araliklarla YENIDEN gonderilir; kodun kendi
    // korumasi (window.__lunaInstalled) iki kez kurulmasini engeller.
    // Oynatici video alanina oturana kadar sayfanin kendisi (basliklar,
    // menuler) GORUNMESIN: ustune kapak resmi cekilir. Sayfa "oturdu" deyince
    // kalkar; hic demezse (video bulunamadi / giris gerekiyor) 12 sn sonra
    // kalkar ki kullanici sayfaya ulasabilsin.
    const [covered, setCovered] = useState(true);
    const [pageCover, setPageCover] = useState<string | null>(null);
    // Kullanici: platforma giris yapmamis kisi icin videonun ustunde
    // "[Platform]'a git" tusu; basinca platform LUNA'nin ICINDE tam ekran
    // acilir, kisi girisini yapar, donunce video yeniden yuklenir.
    // Video 12 sn icinde oturmadiysa (ve oynadigina dair bir isaret de
    // gelmediyse) buyuk ihtimalle giris gerekiyordur: sayfanin kendisi
    // (giris formu) kucuk video kutusunda GOSTERILMEZ, kapak durur ve
    // ustunde bu tus cikar. Video sonradan oturur/oynarsa tus kendiliginden kalkar.
    const [needsVisit, setNeedsVisit] = useState(false);
    const [visitOpen, setVisitOpen] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);
    const playingSeenRef = useRef(false);
    useEffect(() => {
      setCovered(true);
      setPageCover(null);
      setNeedsVisit(false);
      playingSeenRef.current = false;
      const id = setTimeout(() => {
        if (!playingSeenRef.current) setNeedsVisit(true);
        else setCovered(false);
      }, 12000);
      return () => clearTimeout(id);
    }, [currentUri, reloadKey]);
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    // "X'de ac" kacis dugmesi yalnizca sifreli (DRM) platformlarda durur:
    // orada uygulama ici oynatma takilabilir ve baska cikis yoktur. Acik
    // sitelerde (VK, Rutube, Twitch...) video kutusunda videodan baska bir
    // sey olmaz. Liste, sayfa kodundaki NO_FILL ile AYNI.
    const pendingRef = useRef(true);
    const reinject = useCallback(() => {
      webviewRef.current?.injectJavaScript(
        `window.__lunaDocked=${fullscreenRef.current ? "false" : "true"};` +
        (pendingRef.current ? INJECTED_JS + "\n;try{window.__lunaPing&&window.__lunaPing();}catch(e){};true;" : INJECTED_JS)
      );
    }, []);
    useEffect(() => {
      const id = setInterval(reinject, 2000);
      return () => clearInterval(id);
    }, [reinject]);

    pendingRef.current = loading || covered;
    // Tam ekran / normal ekran bilgisini sayfaya bildir (bkz. __lunaViewport).
    const fullscreenRef = useRef(!!fullscreen);
    fullscreenRef.current = !!fullscreen;
    useEffect(() => {
      webviewRef.current?.injectJavaScript(`window.__lunaDocked=${fullscreen ? "false" : "true"};try{window.__lunaViewport&&window.__lunaViewport();}catch(e){};true;`);
    }, [fullscreen]);
    // Yeni videoya gecilince beklemeden bir kez sor (bkz. __lunaPing).
    useEffect(() => {
      const id = setTimeout(reinject, 400);
      return () => clearTimeout(id);
    }, [currentUri, reinject]);

    function handleMessage(e: WebViewMessageEvent) {
      let msg: any;
      try {
        msg = JSON.parse(e.nativeEvent.data);
      } catch {
        return;
      }
      if (msg.type === "ready") {
        setLoading(false);
      } else if (msg.type === "filled") {
        setCovered(false);
        setNeedsVisit(false);
      } else if (msg.type === "related" && Array.isArray(msg.items)) {
        // Bu kisinin KENDI hesabiyla gordugu diger icerikler (bkz. myRelated.ts).
        rememberMyRelated(
          currentUri,
          msg.items
            .filter((x: any) => x && typeof x.url === "string" && typeof x.label === "string")
            .map((x: any) => ({ url: x.url, label: String(x.label).slice(0, 120), coverUrl: typeof x.coverUrl === "string" ? x.coverUrl : undefined }))
        );
      } else if (msg.type === "meta") {
        if (typeof msg.cover === "string") setPageCover(msg.cover);
      } else if (msg.type === "state") {
        if (pendingSeekRef.current !== null) {
          const target = pendingSeekRef.current;
          pendingSeekRef.current = null;
          sendCommand({ type: "seek", seconds: target });
          lastKnownRef.current = { isPlaying: msg.isPlaying, currentTime: target, updatedAtMs: Date.now() };
          return;
        }
        lastKnownRef.current = { isPlaying: msg.isPlaying, currentTime: msg.currentTime, updatedAtMs: Date.now() };
        if (typeof msg.rate === "number" && msg.rate > 0) rateRef.current = msg.rate;
        liveRef.current = msg.live === true;
        if (msg.isPlaying && msg.currentTime > 0.5) {
          playingSeenRef.current = true;
          if (needsVisit) {
            setNeedsVisit(false);
            setCovered(false);
          }
        }
        callbacksRef.current.onStateChange?.(msg.isPlaying, msg.currentTime);
      } else if (msg.type === "buffering") {
        callbacksRef.current.onBuffering?.(msg.isBuffering);
      } else if (msg.type === "duration") {
        callbacksRef.current.onDuration?.(msg.seconds);
      } else if (msg.type === "ended") {
        callbacksRef.current.onEnded?.();
      } else if (msg.type === "urlChange") {
        callbacksRef.current.onUrlChange?.(msg.url, typeof msg.title === "string" ? msg.title : undefined, typeof msg.cover === "string" && msg.cover ? msg.cover : undefined);
      }
    }

    useImperativeHandle(ref, () => ({
      play: () => sendCommand({ type: "play" }),
      pause: () => sendCommand({ type: "pause" }),
      seekTo: (seconds: number) => {
        lastKnownRef.current = { ...lastKnownRef.current, currentTime: seconds, updatedAtMs: Date.now() };
        sendCommand({ type: "seek", seconds });
      },
      loadVideo: (nextUrl: string, startSeconds?: number) => {
        if (nextUrl === currentUri) return;
        setLoading(true);
        lastKnownRef.current = { isPlaying: false, currentTime: startSeconds || 0, updatedAtMs: Date.now() };
        pendingSeekRef.current = startSeconds || null;
        setCurrentUri(nextUrl);
      },
      // WebView'den gelen son durumu (oynatiliyor/durduruldu + o andaki
      // saniye) her "state" mesajinda onbelleklyoruz - RoomScreen'in surukleme
      // (drift) kontrolu her birkac saniyede bir bunu sorguladigi icin,
      // HER cagriya WebView icine gidip gelen bir round-trip yaptirmak
      // yerine, oynatiliyorsa gecen sureyi EKLEYEREK aninda tahmin donuyoruz
      // (sunucunun kendi currentPlaybackPosition'iyla AYNI yontem).
      // Canli yayinda "saniye" anlamsizdir: undefined donulur, oda konum
      // duzeltmesi yapmaz (oynat/duraklat yine uygulanir).
      getCurrentTime: () => (liveRef.current ? undefined : estimateNow()),
      setVolume: () => {},
      setPlaybackRate: (rate: number) => {
        // Tahmin dogru kalsin diye once o anki saniyeyi sabitle, sonra hizi degistir.
        lastKnownRef.current = { ...lastKnownRef.current, currentTime: estimateNow(), updatedAtMs: Date.now() };
        rateRef.current = rate;
        sendCommand({ type: "rate", rate });
      },
      setSubtitlesEnabled: () => {},
      setDubTrack: () => {},
    }));

    // "source" nesnesi satir icinde yazilsaydi (source={{uri:currentUri}})
    // RoomScreen'in HER yeniden render'inda (orn. host'un birkac saniyede
    // bir pozisyon bildirdigi kalp atisi) YENI bir nesne olusur, react-
    // native-webview bunu "kaynak degisti" sanip sayfayi BASTAN yukler -
    // YouTubePlayer.tsx'te ayni sebeple videonun basa sarmasina yol acan
    // AYNI hata. useMemo ile sadece currentUri GERCEKTEN degisince yeni
    // nesne olusturuyoruz. (Erken "return null"dan ONCE cagirilmali - React
    // hook kurali: hook cagrilari sartli olamaz.)
    const source = useMemo(() => (currentUri ? { uri: currentUri } : null), [currentUri]);

    if (!currentUri || !source) return null;
    const platformName = platformForUrl(currentUri)?.label || label || bareDomain(currentUri);
    function closeVisit() {
      setVisitOpen(false);
      // Giris yapildiysa video artik acilabilir: oynatici bastan yuklenir.
      setLoading(true);
      setReloadKey((k) => k + 1);
    }

    return (
      <View style={[styles.container, fullscreen && styles.containerFullscreen]}>
        <WebView<{}>
          ref={webviewRef}
          key={reloadKey}
          source={source}
          injectedJavaScriptBeforeContentLoaded={INJECTED_JS}
          injectedJavaScriptBeforeContentLoadedForMainFrameOnly={false}
          injectedJavaScript={INJECTED_JS}
          injectedJavaScriptForMainFrameOnly={false}
          onLoadProgress={reinject}
          onLoadEnd={reinject}
          onMessage={handleMessage}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          // Netflix/Disney+ gibi platformlar varsayilan WebView kimligini
          // "desteklenmeyen tarayici" diye reddedip siteyi hic ACMAYABILIYOR
          // (bot/cihaz korumasi) - gercek bir Android Chrome gibi gorunmek bu
          // ilk engeli asma ihtimalini artirir. MASAUSTU (Windows) DEGIL,
          // Android Chrome kullaniyoruz: cihaz GERCEKTEN Android oldugu icin
          // Netflix'in web oynaticisi platformu Windows sanirsa masaustune
          // ozel bir Widevine saglamlik (robustness) seviyesi ister, bu da
          // Android WebView'in GERCEKTE sagladigi mobil seviyeyle uyusmayip
          // videonun sonsuza kadar "yukleniyor" kalmasina yol acabiliyor -
          // kullanici kendi hesabiyla girip Netflix'in NATIVE uygulamasi ayni
          // cihazda sorunsuz oynatirken bile.
          userAgent="Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
          // Android'de VARSAYILAN false - kapaliyken Netflix/Disney+ gibi
          // DRM'li (Widevine) video sonsuza kadar "yukleniyor" kalirdi,
          // cunku WebView'in kendisi lisans isteginde bulunmaya/izin vermeye
          // yetkili DEGILDI (kullanicinin kendi hesabiyla girip VIDEOYA
          // basmasina ragmen oynatma hic baslamiyordu - bkz. react-native-
          // webview'in android/.../RNCWebChromeClient.java
          // onPermissionRequest'i, RESOURCE_PROTECTED_MEDIA_ID sadece bu
          // bayrak acikken otomatik veriliyor). Sadece Android'de etkili
          // (iOS'ta WKWebView DRM'i farkli ele aliyor, bu prop @platform
          // android olarak belgeleniyor).
          allowsProtectedMedia
          style={styles.webview}
        />
        {covered && (
          <View style={styles.coverOverlay} pointerEvents="none">
            <RoomCover coverUrl={coverUrl || pageCover} style={StyleSheet.absoluteFill} logoWidth={110} />
          </View>
        )}
        {needsVisit && (
          <View style={styles.visitOverlay}>
            <Globe size={30} color="#FFFFFF" strokeWidth={1.8} />
            <Text style={styles.visitText} numberOfLines={2}>
              {t("room.platformLoginNeeded", { platform: platformName })}
            </Text>
            <TouchableOpacity accessibilityRole="button" style={styles.visitButton} activeOpacity={0.85} onPress={() => setVisitOpen(true)}>
              <Text style={styles.visitButtonText} numberOfLines={1}>
                {t("room.platformLoginButton", { platform: platformName })}
              </Text>
            </TouchableOpacity>
          </View>
        )}
        {/* Platformun kendi sayfasi LUNA'nin icinde TAM EKRAN: kisi girisini
            burada yapar. Cerezler uygulamadaki butun sayfalarda ortaktir;
            kapaninca oynatici yeniden yuklenir ve video oturur. */}
        <Modal visible={visitOpen} animationType="slide" onRequestClose={closeVisit} statusBarTranslucent>
          <View style={[styles.visitPage, { paddingTop: insets.top }]}>
            <View style={styles.visitHeader}>
              <TouchableOpacity accessibilityRole="button" onPress={closeVisit} hitSlop={12} style={styles.visitHeaderSide}>
                <BackIcon color="#FFFFFF" />
              </TouchableOpacity>
              <Text style={styles.visitHeaderTitle} numberOfLines={1}>
                {platformName}
              </Text>
              <TouchableOpacity accessibilityRole="button" onPress={closeVisit} hitSlop={12} style={styles.visitDone}>
                <Text style={styles.visitDoneText}>{t("room.platformLoginDone")}</Text>
              </TouchableOpacity>
            </View>
            {visitOpen && (
              <WebView<{}>
                source={source}
                javaScriptEnabled
                domStorageEnabled
                sharedCookiesEnabled
                thirdPartyCookiesEnabled
                userAgent="Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
                mediaPlaybackRequiresUserAction
                style={styles.webview}
              />
            )}
          </View>
        </Modal>
        {/* Kullanici: "her yerden kaldir" - videonun ustundeki LUNA yukleme
            halkasi artik hicbir platformda gosterilmez (YouTube'da zaten
            yoktu). Yuklenirken yalnizca kapak gorunur. */}
        {/* Kullanici: "sitelerde, platformlarda hicbirinde kacis tusu
            olmasin" - eskiden burada duran "X'de ac" dugmesi kaldirildi.
            Video kutusunda videodan baska bir sey durmaz. */}
      </View>
    );
  }
);

export default DrmWebViewPlayer;

const styles = StyleSheet.create({
  // flex:1 - genislik/aspectRatio hesabina GUVENMIYORUZ artik, parent
  // (mediaSection) zaten kesin piksel 16:9 boyutunda (bkz. RoomScreen.tsx) -
  // bu kutu sadece onu doldursun yeter.
  container: { flex: 1, backgroundColor: "#000" },
  containerFullscreen: { flex: 1 },
  webview: { flex: 1, backgroundColor: "#000" },
  coverOverlay: { ...StyleSheet.absoluteFill, backgroundColor: "#000" },
  visitOverlay: { ...StyleSheet.absoluteFill, backgroundColor: "#0B1220", alignItems: "center", justifyContent: "center", paddingHorizontal: 24, gap: 10 },
  visitText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600", textAlign: "center" },
  visitButton: { backgroundColor: "#FFFFFF", borderRadius: 999, paddingVertical: 10, paddingHorizontal: 22 },
  visitButtonText: { color: "#0B1220", fontSize: 14, fontWeight: "800" },
  visitPage: { flex: 1, backgroundColor: "#0B1220" },
  visitHeader: { height: 52, flexDirection: "row", alignItems: "center", paddingHorizontal: 12 },
  visitHeaderSide: { width: 44, height: 44, alignItems: "flex-start", justifyContent: "center" },
  visitHeaderTitle: { flex: 1, color: "#FFFFFF", fontSize: 16, fontWeight: "700", textAlign: "center" },
  visitDone: { minWidth: 44, height: 44, alignItems: "flex-end", justifyContent: "center" },
  visitDoneText: { color: "#38BDF8", fontSize: 15, fontWeight: "700" },
  loadingOverlay: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  // "bottom" DEGIL "top" - altta RoomScreen'in kendi NowPlayingBar'i
  // (kucuk "simdi oynatiliyor" karti) videonun alt kismiyla ORTUSUYOR,
  // bu butonu orada koyarsak o kartin ALTINDA kalip gorunmezdi.
  openExternalBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  openExternalBtnText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
});

import React, { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Linking, Platform, StyleSheet } from "react-native";
import { WebView } from "react-native-webview";

export interface YouTubePlayerHandle {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  loadVideo: (videoId: string, startSeconds?: number) => void;
  getCurrentTime: () => Promise<number>;
  // volume: 0..1 - YouTube IFrame API 0-100 bekledigi icin icerde *100 yapilir.
  setVolume: (volume: number) => void;
  setPlaybackRate: (rate: number) => void;
  // Hassas senkron: videoyu KESMEDEN deltaSeconds kadar ileri (+) / geri (-) kaydirir.
  // step: odanin hizina eklenecek/cikarilacak hiz farki (0.25 / 0.5 / 1).
  nudge: (deltaSeconds: number, roomRate: number, step: number) => void;
  // quality: "default"(Otomatik)/"hd1080"/"hd720"/"large"(480p)/"medium"(360p) -
  // bkz. VideoSettingsSheet.tsx QUALITY_OPTIONS. YouTube, video icin o kalite
  // mevcut degilse sessizce yoksayar (resmi IFrame API davranisi).
  setQuality: (quality: string) => void;
  // Videonun GERCEKTEN altyazisi yoksa hicbir gorsel etkisi olmaz (YouTube
  // IFrame API'nin captions modulu boyle calisir) - bu bizim kontrolumuzde degil.
  setSubtitlesEnabled: (enabled: boolean) => void;
  // index: onDubTracksChange ile bildirilen listedeki sira. "multiaudio"
  // modulu YouTube'un RESMI IFrame API dokumantasyonunda YOK - native
  // uygulamadaki "Ses Parçası" ozelligiyle ayni sey ama BELGELENMEMIS bir
  // ic modul uzerinden deneniyor (bkz. asagidaki onApiChange). Calismazsa
  // sessizce hicbir etkisi olmaz.
  setDubTrack: (index: number) => void;
}

interface Props {
  videoId: string | null;
  onStateChange?: (isPlaying: boolean, currentTime: number) => void;
  onBuffering?: (isBuffering: boolean) => void;
  onDuration?: (seconds: number) => void;
  // Videonun ne kadarinin yuklendigi (0..1) - sure cubugunda gosterilir.
  onLoadedFraction?: (fraction: number) => void;
  onEnded?: () => void;
  // YouTube videoyu oynatamadiginda (kaldirilmis, gizli, baska sitelerde
  // oynatilmasi kapatilmis vb.) resmi hata koduyla cagrilir.
  onError?: (code: number) => void;
  // Oynatma hizi degisince (YouTube'un kendi ayar carkindan da olabilir).
  onRateChange?: (rate: number) => void;
  // Oynaticinin icindeki "daha fazla video" onerilerinden BASKA bir videoya
  // dokunuldu. Verilirse YouTube uygulamasi ACILMAZ; oda bu videoyu oneri/oy
  // olarak isler.
  onPickOtherVideo?: (videoId: string) => void;
  // Oynaticidaki YouTube logosu / video adi / kanal baglantisina dokunuldu.
  // Verilirse YouTube uygulamasi ACILMAZ; adres buraya iletilir.
  onOpenYouTubeUrl?: (url: string) => void;
  fullscreen?: boolean;
  // Bu SPESIFIK videonun GERCEKTEN altyazi track'i var mi - VideoSettingsSheet
  // "Altyazılar" satirini sadece bu true oldugunda gosterebilsin diye
  // (bkz. asagidaki onApiChange/captions tracklist sorgusu).
  onCaptionsAvailabilityChange?: (available: boolean) => void;
  // Bu videoda gercekten BIRDEN FAZLA ses parcasi (dublaj) varsa dil
  // etiketlerinin listesi - bkz. setDubTrack yorumu, BELGELENMEMIS API.
  onDubTracksChange?: (labels: string[]) => void;
}

// YouTube IFrame API'sini yukleyip play/pause/seekTo komutlarini
// React Native tarafindan postMessage ile kontrol edebilecegimiz basit bir
// HTML sayfasi. player durumu degistiginde (oynat/durdur) React Native'e
// geri mesaj gonderiyor.
//
// DIKKAT: ilk video artik buraya DOGRUDAN (sablonla) gomuluyor, RN'den
// postMessage ile "loadVideo" beklemiyor. Eskiden WebView'in "onLoadEnd"i
// (HTML belgesinin kendisi hazir oldugunda) ateslenir ateslenmez RN hemen
// postMessage ile ilk videoyu gondermeye calisiyordu - ama o an disaridaki
// "https://www.youtube.com/iframe_api" script'i HENUZ inip calismamis
// olabiliyordu (onYouTubeIframeAPIReady henuz hic cagrilmamis, "player"
// degiskeni hala undefined), bu durumda handleMessage'daki "if (!player)
// return" o ilk mesaji SESSIZCE cope atiyordu - video HICBIR ZAMAN
// acilmiyordu (ekranda duz siyah kalirdi). videoId'yi dogrudan player
// constructor'ina gomerek bu yarisi tamamen ortadan kaldiriyoruz - oynatici
// HAZIR oldugu anda zaten DOGRU videoyla olusuyor.
function buildPlayerHtml(initialVideoId: string | null): string {
  return `
<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>
  html,body{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;}
  #player{width:100%;height:100%;}
</style></head>
<body>
  <div id="player"></div>
  <script src="https://www.youtube.com/iframe_api"></script>
  <script>
    var player;
    // Hassas senkron: YouTube'un bildirdigi saniye seyrek guncellenir (saniyede
    // birkac kez). Degerin DEGISTIGI ani yakalayip aradaki sureyi hizla
    // carparak "tam su anki" saniye hesaplanir (bkz. getCurrentTime cevabi).
    var __lunaTime = { v: -1, at: 0 };
    setInterval(function () {
      try {
        if (!player || !player.getCurrentTime) return;
        var v = player.getCurrentTime();
        if (v !== __lunaTime.v) __lunaTime = { v: v, at: Date.now() };
      } catch (e) {}
    }, 20);
    function __lunaNow() {
      var v = player.getCurrentTime();
      var playing = player.getPlayerState() === 1;
      var rate = player.getPlaybackRate() || 1;
      if (playing && v === __lunaTime.v) {
        var age = (Date.now() - __lunaTime.at) / 1000;
        if (age > 0 && age < 1) v += age * rate;
      }
      return { v: v, playing: playing, rate: rate };
    }
    // Hassas senkron "hiz darbesi": video KESILMEDEN, cok kisa bir sure
    // 0.25 daha hizli/yavas oynatilip odanin hizina donulur; boylece video
    // istenen kadar (orn. 0.03 sn) ileri/geri kayar. Sure SAYFANIN ICINDE
    // sayilir (uygulama-sayfa arasi mesaj gecikmesi karismaz). Hiz degisimi
    // kendi basina da kucuk bir kayma yaratir; her darbeden sonra gercekte
    // ne kadar kayildigi olculup bu pay ogrenilir (__lunaPulse.bias).
    var __lunaPulse = { active: false, bias: -0.015, quietUntil: 0 };
    function __lunaNudge(delta, roomRate, stepAbs) {
      if (__lunaPulse.active || !player || player.getPlayerState() !== 1) return;
      var step = (stepAbs || 0.25) * (delta > 0 ? 1 : -1);
      var rate = roomRate + step;
      if (rate < 0.25 || rate > 2) return;
      var ms = ((delta - __lunaPulse.bias) / step) * 1000;
      if (!(ms >= 20)) return;
      if (ms > 8000) ms = 8000;
      var a = __lunaNow();
      var aAt = Date.now();
      __lunaPulse.active = true;
      __lunaPulse.quietUntil = Date.now() + ms + 1500;
      player.setPlaybackRate(rate);
      setTimeout(function () {
        player.setPlaybackRate(roomRate);
        setTimeout(function () {
          __lunaPulse.active = false;
          try {
            if (player.getPlayerState() !== 1) return;
            var c = __lunaNow();
            var achieved = (c.v - a.v) - ((Date.now() - aAt) / 1000) * roomRate;
            var extra = achieved - (step * ms) / 1000;
            // Araya takilma/sarma girdiyse olcum anlamsizdir.
            if (Math.abs(extra) < 0.08) __lunaPulse.bias = __lunaPulse.bias * 0.6 + extra * 0.4;
          } catch (e) {}
        }, 700);
      }, ms);
    }
    var dubTracks = [];
    function onYouTubeIframeAPIReady() {
      player = new YT.Player('player', {
        height: '100%',
        width: '100%',
        videoId: ${JSON.stringify(initialVideoId || "")},
        // controls:0 - YouTube'un kendi oynat/duraklat/sarma cubugu YERINE
        // artik RoomScreen'deki ozel VideoControlsOverlay kullaniliyor
        // (Rave'deki gibi) - iki ayri kontrol seti ust uste gorunmesin diye.
        // iv_load_policy:3 - eski "annotations" (yillar once eklenmis metin
        // kutulari) icin resmi kapatma parametresi - ama "cards" (sag-ust
        // "i" ikonu) ve YouTube logosu icin BOYLE bir resmi parametre YOK
        // (arastirildi) - oynama SIRASINDA da, sadece duraklatinca degil,
        // herhangi bir anda cikabiliyorlar. rel:0 - video bitince onerilen
        // videolari SADECE ayni kanaldan gosterir. Bunlari KALDIRAN resmi
        // bir yol yok; koseleri orten koyu golgeler kullanici istegiyle
        // kaldirildi (video oynarken cirkin duruyordu).
        // disablekb/fs:0 - klavye kisayollari ve YouTube'un kendi tam ekran
        // dugmesi LUNA kontrolleriyle cakismasin. origin - sayfanin adresiyle
        // AYNI olmali (bkz. baseUrl), YouTube gomulu oynaticiyi buna gore tanir.
        // controls:1 - YouTube'un kendi alt cubugu (oynat, ilerleme, ses, AYARLAR
        // carki) ACIK. Kalite yalnizca YouTube'un kendi carkindan degisebiliyor
        // (setPlaybackQuality artik etkisiz), o yuzden cubuk gerekli.
        playerVars: { playsinline: 1, controls: 1, iv_load_policy: 3, rel: 0, disablekb: 1, fs: 0, origin: 'https://luna.app' },
        events: {
          onReady: function () {
            var lastLoaded = -1;
            setInterval(function () {
              try {
                var f = player.getVideoLoadedFraction();
                if (typeof f === 'number' && Math.abs(f - lastLoaded) > 0.004) {
                  lastLoaded = f;
                  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'loaded', fraction: f }));
                }
              } catch (e) {}
            }, 1000);
            // YT.Player olusurken ({height:'100%',width:'100%'}) kendi
            // ic iframe'ini #player div'inin O ANKI boyutuna gore olusturuyor -
            // WebView'in RN tarafindan verilen GERCEK boyutu (ozellikle
            // kucuk/normal ekrandaki 16:9 kutuda) henuz oturmamisken
            // olusturulursa, iframe KUCUK/YANLIS bir boyutta KALICI olarak
            // takiliyor, kutu sonradan buyuse bile kendiliginden tekrar
            // boyutlanmiyordu (video gorunmuyormus gibi duruyordu, aslinda
            // kucuk bir alanda cizilmisti). setSize()'i hem hemen hem de
            // her pencere boyutu degisiminde (fullscreen/rotation gecisleri
            // dahil) tekrar cagirarak GERCEK boyuta zorluyoruz.
            function syncPlayerSize() {
              try { player.setSize(window.innerWidth, window.innerHeight); } catch (e) {}
            }
            syncPlayerSize();
            // videoId constructor'a verilince oynatici "CUED" (yuklendi ama
            // BASLAMADI) durumunda kaliyordu - RoomScreen hicbir yerde ayrica
            // "oynat" komutu gondermiyordu (host'un ilk secimi her zaman
            // oynuyor VARSAYILIYOR, bkz. selectSource isPlaying:true), bu
            // yuzden video GORUNSE bile sayac hep 0'da kalip hic ilerlemiyordu.
            player.playVideo();
            window.addEventListener('resize', syncPlayerSize);
            setTimeout(syncPlayerSize, 300);
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'duration', seconds: player.getDuration() }));
            // Altyazi modulunu SESSIZCE yukluyoruz - bu bir track'i GOSTERMEZ,
            // sadece onApiChange'in tracklist'i sorgulayabilmesi icin gerekli
            // (bkz. onApiChange asagida).
            player.loadModule('captions');
            // "multiaudio" RESMI dokumante edilmemis bir modul - varsa
            // (video gercekten birden fazla ses parcasiyla yuklenmisse)
            // onApiChange'de tracklist doluyor, yoksa try/catch sessizce
            // yutuyor ve dublaj hep "Kullanılamıyor" kaliyor.
            try {
              player.loadModule('multiaudio');
            } catch (e) {}
          },
          onApiChange: function () {
            try {
              var tracks = player.getOption('captions', 'tracklist') || [];
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'captionsAvailable', available: tracks.length > 0 }));
            } catch (e) {}
            try {
              dubTracks = player.getOption('multiaudio', 'tracklist') || [];
              var labels = dubTracks.map(function (t, i) {
                return (t && (t.languageName || t.languageCode)) || ('Dil ' + (i + 1));
              });
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'dubTracksAvailable', labels: labels }));
            } catch (e) {}
          },
          onPlaybackRateChange: function (e) {
            // Hassas senkronun kisa hiz darbeleri kullanicinin hiz secimi degildir.
            if (Date.now() < __lunaPulse.quietUntil) return;
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'rateChange', rate: e.data }));
          },
          onError: function (e) {
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error', code: e.data }));
          },
          onStateChange: function (e) {
            if (e.data === YT.PlayerState.BUFFERING) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'buffering', isBuffering: true }));
              return;
            }
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'buffering', isBuffering: false }));
            if (e.data === YT.PlayerState.PLAYING || e.data === YT.PlayerState.PAUSED) {
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'stateChange', isPlaying: e.data === YT.PlayerState.PLAYING, currentTime: player.getCurrentTime(),
              }));
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'duration', seconds: player.getDuration() }));
            }
            if (e.data === YT.PlayerState.ENDED) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ended' }));
            }
          },
        },
      });
    }
    document.addEventListener('message', handleMessage);
    window.addEventListener('message', handleMessage);
    function handleMessage(event) {
      var msg = JSON.parse(event.data);
      if (!player) return;
      if (msg.type === 'play') player.playVideo();
      if (msg.type === 'pause') player.pauseVideo();
      if (msg.type === 'seekTo') player.seekTo(msg.seconds, true);
      if (msg.type === 'loadVideo') {
        player.loadVideoById(msg.videoId, msg.startSeconds || 0);
        // Yeni video - eski videonun altyazi/dublaj durumunu hemen temizleyip
        // yeni video icin tekrar sorguluyoruz (bkz. onApiChange).
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'captionsAvailable', available: false }));
        dubTracks = [];
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'dubTracksAvailable', labels: [] }));
        player.loadModule('captions');
        try {
          player.loadModule('multiaudio');
        } catch (e) {}
      }
      if (msg.type === 'setDubTrack') {
        try {
          if (dubTracks[msg.index]) player.setOption('multiaudio', 'audioTrack', dubTracks[msg.index]);
        } catch (e) {}
      }
      if (msg.type === 'setVolume') player.setVolume(msg.volume);
      if (msg.type === 'setPlaybackRate') player.setPlaybackRate(msg.rate);
      if (msg.type === 'nudge') __lunaNudge(msg.delta, msg.roomRate, msg.step);
      if (msg.type === 'setQuality') player.setPlaybackQuality(msg.quality);
      if (msg.type === 'setSubtitles') {
        if (msg.enabled) {
          // loadModule('captions') SADECE modulu yukler (tracklist
          // sorgulanabilsin diye, bkz. onReady) - altyazi GORUNMEZ. Gercekten
          // EKRANDA GOSTERMEK icin setOption('captions','track', {}) GEREKLI
          // (bos obje = varsayilan/otomatik track'i secer) - bu olmadan
          // "Altyazilar" anahtari hicbir gorsel etki yapmiyordu.
          player.loadModule('captions');
          player.setOption('captions', 'track', {});
        } else {
          player.unloadModule('captions');
        }
      }
      if (msg.type === 'getCurrentTime') {
        var now = __lunaNow();
        window.ReactNativeWebView.postMessage(JSON.stringify({
          // Olcumun alindigi an + o andaki durum: cevap uygulamaya ulasana
          // kadar gecen surede video ilerler, uygulama bunu hesaba katar.
          type: 'currentTime', requestId: msg.requestId, currentTime: now.v,
          at: Date.now(), playing: now.playing, rate: now.rate,
        }));
      }
    }
  </script>
</body>
</html>
`;
}

const YouTubePlayer = forwardRef<YouTubePlayerHandle, Props>(
  (
    { videoId, onStateChange, onBuffering, onDuration, onLoadedFraction, onEnded, onError, onRateChange, onPickOtherVideo, onOpenYouTubeUrl, fullscreen, onCaptionsAvailabilityChange, onDubTracksChange },
    ref
  ) => {
  const webviewRef = useRef<WebView>(null);
  const pendingRequests = useRef(new Map<string, (time: number) => void>());
  const currentVideoIdRef = useRef(videoId);
  currentVideoIdRef.current = videoId;
  const onPickOtherVideoRef = useRef(onPickOtherVideo);
  onPickOtherVideoRef.current = onPickOtherVideo;
  const onOpenYouTubeUrlRef = useRef(onOpenYouTubeUrl);
  onOpenYouTubeUrlRef.current = onOpenYouTubeUrl;
  // Sadece ILK videoId'yi HTML'e gomuyoruz (bkz. buildPlayerHtml yorumu) -
  // sonraki video degisiklikleri DrmWebViewPlayer.tsx'teki currentUri ile
  // AYNI mantikla, WebView'i yeniden mount etmeden postMessage/loadVideo
  // uzerinden yapiliyor, bu yuzden state tek sefer (lazy initializer)
  // hesaplaniyor, videoId prop'u sonradan degisse bile HTML yeniden
  // uretilmiyor.
  //
  // "source" nesnesinin KENDISI de (sadece HTML string'i degil) tek sefer
  // hesaplanip sabit tutuluyor - "source={{ html: ..., baseUrl: ... }}"
  // SATIR ICINDE yazilsaydi, RoomScreen'in her yeniden render'inda (orn.
  // host'un 5 saniyede bir pozisyon bildirdigi kalp atisi - bkz.
  // HOST_HEARTBEAT_INTERVAL_MS) YENI bir nesne olusurdu; react-native-webview
  // bunu "kaynak degisti" sanip WebView'i sessizce BASTAN YUKLUYORDU - video
  // birkac saniyede bir basa sariyordu. Ayni nesne referansi korununca
  // WebView bir daha yeniden yuklenmiyor.
  const [playerSource, setPlayerSource] = useState(() => ({ html: buildPlayerHtml(videoId), baseUrl: "https://luna.app" }));
  // Guvenlik agi: oynatici sayfasi her seye ragmen baska bir sayfaya giderse
  // (bkz. onNavigationStateChange) oynatici SIFIRDAN kurulur.
  const [playerKey, setPlayerKey] = useState(0);
  const remountTimesRef = useRef<number[]>([]);
  // Su an oynaticiya YUKLENMIS gercek video - ilk video zaten HTML'e gomulu
  // oldugu icin buradan basliyor. RoomScreen.tsx'teki hem selectSource()'un
  // DOGRUDAN cagrisi HEM de reaktif efekt (appliedSourceUrlRef) AYNI videoyu
  // birbirinden habersiz iki kez yukleyebiliyordu - biri baslatiyor, bir an
  // sonra digeri ayniyi tekrar "loadVideoById" ile SIFIRDAN baslatiyordu
  // (video 2-3sn oynayip basa sariyormus gibi gorunuyordu). DrmWebViewPlayer.
  // tsx'teki "currentUri" ile AYNI korunma: zaten yuklu olan videoyu TEKRAR
  // istenirse sessizce yoksayiyoruz.
  const loadedVideoIdRef = useRef(videoId);

  function postToPlayer(message: object) {
    webviewRef.current?.postMessage(JSON.stringify(message));
  }

  useImperativeHandle(ref, () => ({
    play: () => {
      postToPlayer({ type: "play" });
    },
    pause: () => {
      postToPlayer({ type: "pause" });
    },
    seekTo: (seconds: number) => {
      postToPlayer({ type: "seekTo", seconds });
    },
    loadVideo: (id: string, startSeconds = 0) => {
      if (id === loadedVideoIdRef.current) return;
      loadedVideoIdRef.current = id;
      postToPlayer({ type: "loadVideo", videoId: id, startSeconds });
    },
    setVolume: (volume: number) => postToPlayer({ type: "setVolume", volume: Math.round(volume * 100) }),
    setPlaybackRate: (rate: number) => postToPlayer({ type: "setPlaybackRate", rate }),
    nudge: (deltaSeconds: number, roomRate: number, step: number) => postToPlayer({ type: "nudge", delta: deltaSeconds, roomRate, step }),
    setQuality: (quality: string) => postToPlayer({ type: "setQuality", quality }),
    setSubtitlesEnabled: (enabled: boolean) => postToPlayer({ type: "setSubtitles", enabled }),
    setDubTrack: (index: number) => postToPlayer({ type: "setDubTrack", index }),
    getCurrentTime: () =>
      new Promise<number>((resolve, reject) => {
        const requestId = Math.random().toString(36).slice(2);
        pendingRequests.current.set(requestId, resolve);
        postToPlayer({ type: "getCurrentTime", requestId });
        // 2sn icinde cevap gelmezse 0 ile COZMUYORUZ artik - bu sahte "0"
        // degeri, RoomScreen.tsx'teki host kalp atisi tarafindan GERCEK bir
        // olcummus gibi sunucuya "positionSeconds: 0" diye yayinlaniyordu,
        // bu da (bazi durumlarda) videonun basa sarmis GIBI gorunmesine yol
        // aciyordu. Artik zaman asiminda reddediyoruz, cagiran taraf o
        // turu sessizce atlayip bir sonraki kalp atisinda tekrar dener.
        setTimeout(() => {
          if (pendingRequests.current.has(requestId)) {
            pendingRequests.current.delete(requestId);
            reject(new Error("getCurrentTime timeout"));
          }
        }, 2000);
      }),
  }));

  return (
    <WebView<{}>
      ref={webviewRef}
      source={playerSource}
      style={[styles.webview, fullscreen && styles.webviewFullscreen]}
      javaScriptEnabled
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      // YouTube logosu/basligi/paylas dugmesine basilinca acilan YouTube
      // sayfasi oynaticinin YERINE yuklenmesin (video kaybolurdu) - cihazin
      // YouTube uygulamasinda/tarayicisinda acilir, oynatici yerinde kalir.
      setSupportMultipleWindows={false}
      key={playerKey}
      // KURAL: video kutusunun icinde oynaticidan BASKA hicbir sayfa acilmaz.
      // Oynaticinin kendi ic cerceveleri (YouTube/Google) serbest; geri kalan
      // her adres (paylas -> WhatsApp vb.) kutunun icinde ACILMAZ, cihazda
      // ilgili uygulamada/tarayicida acilir.
      onNavigationStateChange={(nav) => {
        const u = nav.url || "";
        if (!u || /^(about:|data:|blob:)/.test(u) || /^https:\/\/luna\.app(\/|$)/.test(u)) return;
        webviewRef.current?.stopLoading();
        // Beklenmedik bir durumda sonsuz yeniden kurma dongusune girmesin.
        const now = Date.now();
        remountTimesRef.current = remountTimesRef.current.filter((t) => now - t < 10000);
        if (remountTimesRef.current.length >= 3) return;
        remountTimesRef.current.push(now);
        loadedVideoIdRef.current = currentVideoIdRef.current;
        setPlayerSource({ html: buildPlayerHtml(currentVideoIdRef.current), baseUrl: "https://luna.app" });
        setPlayerKey((k) => k + 1);
      }}
      onShouldStartLoadWithRequest={(req) => {
        const url = req.url || "";
        // iOS ic cerceveleri ayri bildirir; Android bildirmez (hepsi "ust" gorunur).
        if (Platform.OS === "ios" && req.isTopFrame === false) return true;
        if (/^(about:|data:|blob:)/.test(url) || /^https:\/\/luna\.app(\/|$)/.test(url)) return true;
        const leavesPlayer = /^https?:\/\/((www|m|music)\.)?youtube\.com\/(watch|shorts|channel|c\/|user\/|@|playlist|results|post)|^https?:\/\/youtu\.be\//.test(url);
        if (!leavesPlayer) {
          // Oynaticinin calismasi icin gereken ic cerceveler (gomulu oynatici,
          // YouTube'un kendi reklam/dogrulama cerceveleri).
          const playerFrame =
            /^https?:\/\/(www\.)?(youtube|youtube-nocookie)\.com\/embed\//.test(url) ||
            /^https?:\/\/([a-z0-9-]+\.)*(doubleclick\.net|googlesyndication\.com|googleadservices\.com|google\.com|gstatic\.com|googleapis\.com|googlevideo\.com|ytimg\.com|ggpht\.com|googleusercontent\.com)\//.test(url);
          if (playerFrame) return true;
          Linking.openURL(url).catch(() => {});
          return false;
        }
        const picked = (req.url.match(/[?&]v=([a-zA-Z0-9_-]{11})/) || req.url.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/) || req.url.match(/\/shorts\/([a-zA-Z0-9_-]{11})/))?.[1];
        if (picked && picked !== currentVideoIdRef.current && onPickOtherVideoRef.current) {
          onPickOtherVideoRef.current(picked);
          return false;
        }
        if (onOpenYouTubeUrlRef.current) {
          onOpenYouTubeUrlRef.current(req.url);
          return false;
        }
        Linking.openURL(req.url).catch(() => {});
        return false;
      }}
      onMessage={(event) => {
        try {
          const data = JSON.parse(event.nativeEvent.data);
          if (data.type === "stateChange" && onStateChange) {
            onStateChange(data.isPlaying, data.currentTime);
          } else if (data.type === "buffering") {
            onBuffering?.(data.isBuffering);
          } else if (data.type === "currentTime") {
            const resolver = pendingRequests.current.get(data.requestId);
            if (resolver) {
              // Cevabin yolda gecirdigi sure kadar video ilerlemistir.
              const age = typeof data.at === "number" ? (Date.now() - data.at) / 1000 : 0;
              resolver(data.playing && age > 0 && age < 0.5 ? data.currentTime + age * (data.rate || 1) : data.currentTime);
              pendingRequests.current.delete(data.requestId);
            }
          } else if (data.type === "loaded") {
            onLoadedFraction?.(data.fraction);
          } else if (data.type === "duration") {
            if (data.seconds > 0) onDuration?.(data.seconds);
          } else if (data.type === "ended") {
            onEnded?.();
          } else if (data.type === "rateChange") {
            onRateChange?.(Number(data.rate));
          } else if (data.type === "error") {
            onError?.(Number(data.code));
          } else if (data.type === "captionsAvailable") {
            onCaptionsAvailabilityChange?.(data.available);
          } else if (data.type === "dubTracksAvailable") {
            onDubTracksChange?.(data.labels);
          }
        } catch {
          // yoksay - beklenmeyen mesaj formati
        }
      }}
    />
  );
  }
);

export default YouTubePlayer;

const styles = StyleSheet.create({
  // flex:1 - genislik/aspectRatio hesabina GUVENMIYORUZ artik, parent
  // (mediaSection) zaten kesin piksel 16:9 boyutunda (bkz. RoomScreen.tsx) -
  // bu WebView sadece onu doldursun yeter.
  webview: { flex: 1, backgroundColor: "#000" },
  webviewFullscreen: { flex: 1 },
});

// WebView icinde calisan ortak "video koprusu". Ana sayfa ve iframe'ler
// (farkli origin dahil) ayni script'i alir:
// - video bulma: shadow DOM dahil, oynayan (yoksa en buyuk gorunen) video
// - iframe'deki bir video algilandiysa mesaj, parent zinciriyle ana sayfaya
//   iletilir ve oradan React Native'e gider (iframe'in kendi RN koprusu
//   olmasa bile calisir)
// - React Native'den gelen komutlar (play/pause/seek) iframe'lere iletilir
// Sadece duz JS metni (interpolasyon yok) - test ve bundle ayni kaynagi kullanir.
export const VIDEO_BRIDGE_JS = `
(function () {
  if (window.__lunaBridge) return;
  window.__lunaBridge = true;
  var isTop = window === window.top;

  function sendUp(msg) {
    var s = typeof msg === 'string' ? msg : JSON.stringify(msg);
    if (isTop) {
      try { window.ReactNativeWebView.postMessage(s); } catch (e) {}
    } else {
      window.parent.postMessage('__luna:' + s, '*');
    }
  }

  function allVideos(root, out) {
    var list = root.querySelectorAll('video');
    for (var i = 0; i < list.length; i++) out.push(list[i]);
    var all = root.querySelectorAll('*');
    for (var j = 0; j < all.length; j++) {
      if (all[j].shadowRoot) allVideos(all[j].shadowRoot, out);
    }
    return out;
  }

  function pickVideo() {
    var vids = allVideos(document, []);
    var best = null;
    var bestArea = -1;
    for (var i = 0; i < vids.length; i++) {
      var v = vids[i];
      if (!v.paused && !v.ended) return v;
      var r = v.getBoundingClientRect ? v.getBoundingClientRect() : { width: 0, height: 0 };
      var area = r.width * r.height;
      // Yuklenmis (gercek) video, bos onizleme kutularindan HER ZAMAN once gelir.
      if (v.readyState >= 1) area += 1e9;
      if (area > bestArea) { best = v; bestArea = area; }
    }
    return best;
  }

  function forwardDown(data) {
    var frames = document.querySelectorAll('iframe');
    for (var i = 0; i < frames.length; i++) {
      try {
        if (frames[i].contentWindow) frames[i].contentWindow.postMessage(data, '*');
      } catch (e) {}
    }
  }

  var lastD = null;
  var lastT = 0;
  function onMessage(e) {
    var d = e.data;
    if (typeof d !== 'string') return;
    var now = Date.now();
    if (d === lastD && now - lastT < 50) return;
    lastD = d;
    lastT = now;
    if (d.indexOf('__luna:') === 0) {
      if (isTop) {
        try { window.ReactNativeWebView.postMessage(d.slice(7)); } catch (err) {}
      } else {
        window.parent.postMessage(d, '*');
      }
      return;
    }
    forwardDown(d);
  }
  window.addEventListener('message', onMessage);
  document.addEventListener('message', onMessage);

  window.__lunaSendUp = sendUp;
  window.__lunaPickVideo = pickVideo;
  true;
})();
`;

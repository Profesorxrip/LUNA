// Sayfada GORUNEN icerik kartlarini (baglanti + ad + kucuk resim) okuyup
// uygulamaya bildiren sayfa kodu. Hem video SECME tarayicisinda
// (MediaPickerSheet) hem odadaki platform oynaticisinda (DrmWebViewPlayer)
// calisir: boylece HERKES kendi hesabiyla actigi sayfada gordugu icerikleri
// (or. dizinin diger bolumleri) kendi secme ekraninda gorur. Sadece ekranda
// zaten gosterilen bilgi okunur. Mesaj: { type: 'related', page, items }.
export const RELATED_CARDS_JS = `
(function () {
  if (window.__lunaRelatedInstalled) return;
  window.__lunaRelatedInstalled = true;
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
})();
`;

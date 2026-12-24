import { Linking } from "react-native";
import type { PlatformKey } from "../components/PlatformLogo";
import type { MediaSource } from "../services/socket";
import { SERVER_URL } from "../services/socket";

/** "+"" menusundeki harici platformlar - hepsi AYNI akistan gecer: host
 * odaya girmeden ONCE uygulama ICINDEKI bir WebView'de o platformun GERCEK
 * sitesinde tek basina gezinir, GERCEKTEN bir video oynatmaya baslayinca
 * (bkz. MediaPickerSheet.tsx EXTERNAL_VIDEO_DETECT_JS) secim sayilir.
 * Netflix/Prime/Disney+/HBO Max (DRM'li) icin ONCEDEN "WebView'de ASLA
 * oynamiyorlar, sadece native uygulamada acilabilir" diye varsayilmisti -
 * bu YANLISTI: gercek bir watch-party uygulamasinin (Rave) ekran
 * goruntuleriyle DRM'li video icerigin bir WebView icinde gercekten
 * oynayabildigi dogrulandi. Asil eksik, "userAgent" prop'uyla degistirilen
 * UA string'inin navigator.userAgentData (Client Hints) ile TUTARSIZ
 * kalmasiydi - bu da "gommulu WebView" sinyali verip bot korumasina
 * takiliyordu (bkz. DrmWebViewPlayer.tsx/MediaPickerSheet.tsx
 * USER_AGENT_DATA_PATCH_JS). Gezinme/oynatma yine de basarisiz olursa host
 * asagidaki deepLink ile platformun kendi native uygulamasina gecebilir. */
export const EXTERNAL_PLATFORMS: {
  key: string;
  label: string;
  url: string;
  logo: PlatformKey;
  // Uygulamanin KENDI ozel baglanti semasi (orn. "nflx://") - bir https://
  // linki Android'de "varsayilan tarayici" ayarina gore UYGULAMA yerine
  // TARAYICIYA dusebiliyor (App Links dogrulamasi/kullanici tercihi
  // garanti degil). Bu sema SADECE o uygulama kuruluysa calisir, OS'a
  // "bunu acabilecek baska hicbir sey yok" diye net bir sinyal verir -
  // belirsizlik birakmaz (bkz. openPlatformApp: Linking.canOpenURL ile
  // once bunu dener, olmazsa normal https:// linkine duser).
  deepLink?: string;
}[] = [
  { key: "netflix", label: "Netflix", url: "https://www.netflix.com", logo: "netflix", deepLink: "nflx://www.netflix.com" },
  { key: "prime", label: "Prime Video", url: "https://www.primevideo.com", logo: "primevideo", deepLink: "aiv://aiv/home" },
  { key: "disney", label: "Disney+", url: "https://www.disneyplus.com", logo: "disneyplus", deepLink: "disneyplus://" },
  { key: "hbomax", label: "HBO Max", url: "https://www.max.com", logo: "hbomax", deepLink: "hbomax://" },
  { key: "twitch", label: "Twitch", url: "https://www.twitch.tv", logo: "twitch" },
  { key: "drive", label: "Drive", url: "https://drive.google.com", logo: "drive" },
  { key: "icloud", label: "iCloud", url: "https://www.icloud.com", logo: "icloud" },
  { key: "spotify", label: "Spotify", url: "https://open.spotify.com", logo: "spotify" },
  { key: "crunchyroll", label: "Crunchyroll", url: "https://www.crunchyroll.com", logo: "crunchyroll" },
  { key: "vk", label: "VK Video", url: "https://vkvideo.ru", logo: "vk" },
  { key: "x", label: "X", url: "https://www.x.com", logo: "x" },
];

/** Bir platformu (varsa ozel baglanti semasiyla, bkz. yukarisi) GERCEKTEN
 * kendi NATIVE uygulamasinda acmaya calisir - duz https:// linki Android'de
 * tarayiciya dusebildigi icin (kullanicinin "varsayilan uygulama" tercihine
 * bagli, garanti degil) once uygulamanin kendi semasini dener, SADECE o
 * uygulama kurulu DEGILSE (canOpenURL false) normal https:// linkine
 * (tarayici/Play Store/App Store yonlendirmesi) duser. */
export async function openPlatformApp(platform: { url: string; deepLink?: string }): Promise<void> {
  if (platform.deepLink) {
    try {
      const canOpen = await Linking.canOpenURL(platform.deepLink);
      if (canOpen) {
        await Linking.openURL(platform.deepLink);
        return;
      }
    } catch {
      // yoksay - sema gecersiz/desteklenmiyor, asagida https:// ile devam
    }
  }
  await Linking.openURL(platform.url).catch(() => {});
}

/** Bir "external" kaynagin URL'i hangi bilinen platforma ait - bulunursa
 * openPlatformApp'e deepLink'iyle birlikte gecirilebilir (bkz.
 * DrmWebViewPlayer.tsx kacis kapisi butonlari). */
export function platformForUrl(url: string): (typeof EXTERNAL_PLATFORMS)[number] | undefined {
  const domain = bareDomain(url);
  return EXTERNAL_PLATFORMS.find((p) => domain.includes(bareDomain(p.url)));
}

// "https://www.netflix.com" -> "netflix.com" - URL polyfiline bagli kalmadan
// basit bir alan adi karsilastirmasi icin.
/** Acik (DRM'siz) video sitelerinde "bu bir VIDEO sayfasi" adres kaliplari.
 * Uygulama ici tarayicida boyle bir adrese gelinince sayfa, YouTube'daki
 * gibi ADRESINDEN taninip odaya aktarilir - sayfanin icine eklenen algilama
 * kodunun calismasina (ic cerceve, tam ekran oynatici vb.) bagli kalmaz. */
const VIDEO_PAGE_PATTERNS: RegExp[] = [
  /^https?:\/\/([a-z0-9-]+\.)*(vkvideo\.ru|vk\.com|vk\.ru)\/.*video-?\d+_\d+/i,
  /^https?:\/\/([a-z0-9-]+\.)*rutube\.ru\/(video|shorts|live\/video)\/[0-9a-f]{16,}/i,
  /^https?:\/\/([a-z0-9-]+\.)*dailymotion\.com\/video\/[a-z0-9]+/i,
  /^https?:\/\/([a-z0-9-]+\.)*vimeo\.com\/(\d{5,}|channels\/[^/]+\/\d{5,})/i,
  /^https?:\/\/([a-z0-9-]+\.)*ok\.ru\/video\/\d{6,}/i,
  // X: yalnizca gonderinin VIDEO goruntuleyicisi (duz gonderi sayfasi degil).
  /^https?:\/\/([a-z0-9-]+\.)*(x|twitter)\.com\/[^/]+\/status\/\d+\/video\/\d+/i,
  /^https?:\/\/([a-z0-9-]+\.)*twitch\.tv\/(videos\/\d+|[^/]+\/clip\/[^/?#]+)/i,
];
export function isVideoPageUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return VIDEO_PAGE_PATTERNS.some((re) => re.test(url));
}

export function bareDomain(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
}

export interface SourceBadgeInfo {
  // Bilinen/markali bir platformla eslesmediyse null - bu durumda
  // faviconUrl kullanilir (bkz. asagisi).
  key: PlatformKey | null;
  label: string;
  // "Web" secenegiyle yapistirilip EXTERNAL_PLATFORMS'taki markali
  // platformlardan hicbiriyle eslesmeyen genel siteler icin - sunucunun
  // /favicon-badge ucu sitenin KENDI favicon'unu cekip digerleri gibi
  // beyaz "hayalet" siluete cevirir (bkz. server/src/faviconBadge.ts) -
  // boylece her site (sadece X degil) kendi gercek ikonuyla, ama TUTARLI
  // bir gorsel dille rozetlenir.
  faviconUrl?: string;
}

/** Bir kaynagin kapak gorseli - varsa host'un yapistirdigi coverUrl (orn.
 * Netflix/harici icerik), yoksa YouTube icin video ID'sinden turetilen
 * resmi thumbnail, digerlerinde (mp4/hls/external) kapak kavrami yok -
 * null doner. RoomCard.tsx, RoomPreviewScreen.tsx ve RoomScreen.tsx'teki
 * +18 bulaniklastirma overlay'i AYNI TEK fonksiyonu kullanir. */
export function coverUrlForSource(source: MediaSource | null): string | null {
  if (!source) return null;
  return coverUrlForMedia(source.type, source.url, source.coverUrl);
}

/** YouTube'un herkese acik kapak adresi. "mqdefault" her videoda vardir ve
 * GERCEK 16:9'dur (hqdefault 4:3'tur, ustunde/altinda siyah serit olur).
 * Daha net "hq720" surumu varsa RoomCover onu kendisi dener. */
export function youtubeCoverUrl(videoId: string): string {
  return `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
}

/** Gecmis / begeniler / playlist kayitlari icin (kaynak nesnesi yok, sadece
 * tur + adres + varsa elle girilmis kapak): coverUrlForSource ile AYNI kural. */
export function coverUrlForMedia(type: string | null | undefined, url: string | null | undefined, coverUrl?: string | null): string | null {
  if (coverUrl) return coverUrl;
  if (type === "youtube" && url) return youtubeCoverUrl(url);
  return null;
}

/** Discover karti / oda onizlemesindeki sag ust rozet icin kaynagin hangi
 * platforma ait oldugunu bulur (bkz. RoomCard.tsx, RoomPreviewScreen.tsx -
 * ikisi de bu TEK fonksiyonu kullanir, kod tekrari yapmazlar). */
export function badgeInfoForSource(source: MediaSource | null): SourceBadgeInfo | null {
  if (!source) return null;
  if (source.type === "youtube") return { key: "youtube", label: "YouTube" };
  if (source.type === "external" || source.type === "hls" || source.type === "mp4") {
    // .mp4/.m3u8 direkt linkleri de "external" gibi GERCEK alan adi
    // eslestirmesinden geciyor artik (onceden hep sabit "Web" yaziyordu) -
    // bir CDN/alt alan adi bilinen bir platforma aitse (orn. bir yayinci
    // kendi mp4'unu kendi alan adindan sunuyorsa) o platform gosterilir,
    // degilse sitenin KENDI gercek favicon'u/alan adi gosterilir.
    const domain = bareDomain(source.url);
    const match = EXTERNAL_PLATFORMS.find((p) => domain.includes(bareDomain(p.url)));
    if (match) return { key: match.logo, label: match.label };
    return { key: null, label: domain, faviconUrl: `${SERVER_URL}/favicon-badge?domain=${encodeURIComponent(domain)}` };
  }
  return null;
}

/** Sayfa basligindan video adi cikarir: "Video adi - VK Video" / "... | RUTUBE"
 * gibi basliklarin sonundaki site adi atilir. Bos/adres/site adinin kendisi
 * ise null. */
export function cleanPageTitle(title: string | null | undefined, siteLabel?: string | null): string | null {
  if (!title) return null;
  const t0 = title.replace(/\s*[|\-–—]\s*[^|\-–—]{0,40}$/u, "").trim();
  const out = t0.length >= 3 ? t0 : title.trim();
  if (!out || /^https?:\/\//i.test(out) || (siteLabel && out.toLowerCase() === siteLabel.toLowerCase())) return null;
  return out.slice(0, 120);
}

/** Sifreli (DRM) platform mu? Bu sitelerde oynatici oturtma ve hassas
 * senkron UYGULANMAZ (kendi tam sayfa oynaticilari var; oynatma hizina
 * dokunmak denenmedi). DrmWebViewPlayer'daki NO_FILL listesiyle AYNI. */
export function isDrmSiteUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    return /(^|\.)(netflix|primevideo|amazon|disneyplus|max|hbomax|crunchyroll)\./i.test(new URL(url).hostname);
  } catch {
    return false;
  }
}
/** Hassas senkron (kucuk farkta hiz ayari, buyuk farkta atlama) kullanilan
 * kaynaklar: YouTube, dogrudan video, ve ACIK site videolari (VK, Rutube...). */
export function usesPreciseSync(source: { type: string; url: string } | null | undefined): boolean {
  if (!source) return false;
  if (source.type === "youtube" || source.type === "hls" || source.type === "mp4") return true;
  return source.type === "external" && !isDrmSiteUrl(source.url);
}

/** Google Drive dosya sayfasi mi? Drive videolari odada LUNA'nin kendi
 * dugmeleriyle yonetilir (Drive'in dugmeleri gizlenir). */
export function isDriveFileUrl(url: string | null | undefined): boolean {
  return !!url && /^https?:\/\/drive\.google\.com\/file\/d\/[\w-]+/i.test(url);
}
/** Drive paylasim baglantisindan dosya kimligini cikarir (yoksa null). */
export function driveFileId(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]{20,})/i.exec(url) || /docs\.google\.com\/file\/d\/([\w-]{20,})/i.exec(url);
  return m ? m[1] : null;
}
export function drivePreviewUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${fileId}/preview`;
}

/** Paylasilan bir Drive videosu icin oda kaynagi: Drive'in onizleme sayfasi
 * + Drive'in kendi kucuk resmi (kapak). Dosya adi sayfa basligindan alinir;
 * alinamazsa "Google Drive" yazilir. Dosya "baglantiya sahip herkes"
 * olarak paylasilmamissa odadakiler izleyemez. */
export async function driveSourceFor(url: string): Promise<{ type: "external"; url: string; label: string; coverUrl: string } | null> {
  const id = driveFileId(url);
  if (!id) return null;
  let label = "Google Drive";
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    const html = await (await fetch(drivePreviewUrl(id), { signal: ctrl.signal })).text();
    clearTimeout(timer);
    const m = /<title>([^<]{1,300})<\/title>/i.exec(html);
    const name = m ? m[1].replace(/\s*-\s*Google Drive\s*$/i, "").replace(/\.(mp4|mov|mkv|webm|avi|m4v)$/i, "").trim() : "";
    if (name && !/^(google drive|sign in|oturum)/i.test(name)) label = name.slice(0, 120);
  } catch {
    // baslik alinamadi - "Google Drive" kalir
  }
  return { type: "external", url: drivePreviewUrl(id), label, coverUrl: `https://drive.google.com/thumbnail?id=${id}&sz=w640` };
}

/** Uygulama ici sayfalarin tarayici kimligi. Varsayilan: Android Chrome. */
export const ANDROID_CHROME_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
/** "Masaustu sitesi" kimligi - Android Chrome'un "Masaustu sitesi" secenegi
 * acikken gonderdigi kimligin AYNISI (Linux masaustu Chrome). */
export const DESKTOP_SITE_UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
/** Masaustu sitesiyle acilan platformlar. Netflix telefon kimliginde
 * "izlemek icin uygulama gerekir" deyip oynatmiyor (cihazda goruldu);
 * masaustu sitesinde kullanicinin kendi hesabiyla oynuyor. DRM'e
 * dokunulmaz: video cihazin kendi korumali oynaticisiyla oynar. */
export function wantsDesktopSite(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    return /(^|\.)netflix\.com$/i.test(new URL(url).hostname);
  } catch {
    return false;
  }
}
export function userAgentForUrl(url: string | null | undefined): string {
  return wantsDesktopSite(url) ? DESKTOP_SITE_UA : ANDROID_CHROME_UA;
}

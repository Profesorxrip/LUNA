import { lookup } from "dns/promises";
import { isIP } from "net";

// Mesajdaki bir baglantinin ONIZLEMESI (baslik + aciklama + resim) - kisi
// mesaji ve grup balonlarinda linkin ustunde kucuk bir kart olarak gosterilir
// (bkz. mobile/src/components/LinkPreviewCard.tsx).
//
// Sayfayi istemci degil SUNUCU ceker: (1) rastgele siteler CORS yuzunden
// istemciden okunamaz, (2) linki sadece goruntuleyen kullanicinin IP adresi
// o siteye gitmez.
//
// Guvenlik: kullanicinin verdigi adrese sunucudan istek atildigi icin ic
// aga (localhost, 10.x, 192.168.x, bulut metadata adresi ...) yonelen
// adresler REDDEDILIR; yonlendirmeler elle izlenir ve her adim yeniden
// denetlenir.

export interface LinkPreview {
  url: string;
  title: string;
  description: string | null;
  image: string | null;
  siteName: string | null;
}

const FETCH_TIMEOUT_MS = 4000;
const MAX_BYTES = 300_000;
const MAX_REDIRECTS = 3;
const CACHE_TTL_MS = 60 * 60 * 1000;
const CACHE_MAX = 500;

const cache = new Map<string, { at: number; preview: LinkPreview | null }>();

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => safeCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => safeCodePoint(parseInt(dec, 10)));
}

function safeCodePoint(cp: number): string {
  try {
    return String.fromCodePoint(cp);
  } catch {
    return "";
  }
}

function isPrivateAddress(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === "::1" || lower === "::") return true;
    if (lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80") || lower.startsWith("ff")) return true;
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    if (lower.startsWith("::ffff:")) return true;
    return false;
  }
  return true;
}

/** http(s), standart port ve SADECE herkese acik adreslere cozulen alan adi. */
export async function isSafeUrl(url: URL): Promise<boolean> {
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (url.port && url.port !== "80" && url.port !== "443") return false;
  if (url.username || url.password) return false;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return false;
  if (isIP(host)) return !isPrivateAddress(host);
  try {
    const addresses = await lookup(host, { all: true });
    return addresses.length > 0 && addresses.every((a) => !isPrivateAddress(a.address));
  } catch {
    return false;
  }
}

function extract(html: string, pageUrl: URL): LinkPreview | null {
  const meta = new Map<string, string>();
  const metaTagRe = /<meta\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = metaTagRe.exec(html))) {
    const tag = match[0];
    const prop = tag.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i);
    const content = tag.match(/content\s*=\s*"([^"]*)"/i) || tag.match(/content\s*=\s*'([^']*)'/i);
    if (!prop || !content) continue;
    const key = prop[1].toLowerCase();
    if (!meta.has(key)) meta.set(key, decodeHtmlEntities(content[1]).trim());
  }
  const titleTag = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  const title = meta.get("og:title") || meta.get("twitter:title") || (titleTag ? decodeHtmlEntities(titleTag[1]).trim() : "");
  if (!title) return null;

  let image: string | null = null;
  const rawImage = meta.get("og:image") || meta.get("og:image:url") || meta.get("twitter:image") || meta.get("twitter:image:src");
  if (rawImage) {
    try {
      const resolved = new URL(rawImage, pageUrl);
      // Uygulama https disi resmi zaten yuklemez.
      if (resolved.protocol === "https:") image = resolved.toString().slice(0, 2000);
    } catch {
      image = null;
    }
  }

  const description = meta.get("og:description") || meta.get("twitter:description") || meta.get("description") || "";
  return {
    url: pageUrl.toString(),
    title: title.slice(0, 200),
    description: description ? description.slice(0, 300) : null,
    image,
    siteName: (meta.get("og:site_name") || pageUrl.hostname.replace(/^www\./, "")).slice(0, 80),
  };
}

async function fetchPreview(rawUrl: string): Promise<LinkPreview | null> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!(await isSafeUrl(url))) return null;
      const res = await fetch(url.toString(), {
        redirect: "manual",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; LUNAbot/1.0; +link-preview)",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "tr,en;q=0.8",
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        res.body?.cancel().catch(() => {});
        if (!location) return null;
        url = new URL(location, url);
        continue;
      }
      if (!res.ok || !res.body) return null;
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
        res.body.cancel().catch(() => {});
        return null;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let html = "";
      let bytesRead = 0;
      while (bytesRead < MAX_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        bytesRead += value.byteLength;
        html += decoder.decode(value, { stream: true });
        if (/<\/head>/i.test(html)) break;
      }
      reader.cancel().catch(() => {});
      return extract(html, url);
    }
    return null;
  } catch {
    return null;
  }
}

/** Baglantinin onizlemesini dondurur (yoksa/okunamazsa null). Sonuclar
 * (bulunamayanlar dahil) 1 saat bellekte tutulur. */
export async function getLinkPreview(rawUrl: string): Promise<LinkPreview | null> {
  const key = rawUrl.trim();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.preview;
  const preview = await fetchPreview(key);
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.delete(key);
  cache.set(key, { at: Date.now(), preview });
  return preview;
}

// "Otomatik Oynat" modu icin GERCEK "ilgili videoya gec" ozelligi - YouTube
// Data API v3'un relatedToVideoId parametresi 2020'de kaldirildigi icin
// (artik resmi bir "ilgili video" API'si yok), videonun kendi izleme
// sayfasina gomulu olan ytInitialData JSON'undaki "ilgili videolar"
// listesini okuyoruz. Resmi degil ama yt-dlp gibi araclarin da kullandigi,
// YouTube sayfa yapisini degistirmedigi surece calisan bir teknik.
const CACHE_TTL_MS = 30 * 60 * 1000;
const FETCH_TIMEOUT_MS = 6000;

export interface RelatedVideo {
  videoId: string;
  title: string;
  /** Video suresi (saniye) - sayfada yoksa/canli yayinsa undefined. */
  durationSeconds?: number;
}

/** "1:02:03" / "12:34" bicimindeki sure metnini saniyeye cevirir. */
function parseLength(field: unknown): number | undefined {
  const text = field && typeof field === "object" ? (field as Record<string, unknown>).simpleText : null;
  if (typeof text !== "string" || !/^\d{1,2}(:\d{2}){1,2}$/.test(text)) return undefined;
  return text.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
}

interface CacheEntry {
  videos: RelatedVideo[];
  expiresAtMs: number;
}
const cache = new Map<string, CacheEntry>();

/** "marker" gectikten sonraki ilk "{" karakterinden baslayip, string
 * icindekileri (tirnak/escape farkinda) sayarak dengeli ("{"/"}" sayisi esit
 * olana kadar) JSON metnini keser - sayfa biciminin (degisken adi, araya
 * giren bosluk vb.) tam olarak nasil oldugundan bagimsiz calisir. */
function extractBalancedJson(html: string, marker: string): string | null {
  const markerIdx = html.indexOf(marker);
  if (markerIdx === -1) return null;
  const start = html.indexOf("{", markerIdx);
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return html.slice(start, i + 1);
    }
  }
  return null;
}

function extractTitle(titleField: unknown): string {
  if (!titleField || typeof titleField !== "object") return "";
  const t = titleField as Record<string, unknown>;
  if (typeof t.simpleText === "string") return t.simpleText;
  if (Array.isArray(t.runs)) {
    return t.runs
      .map((run) => (run && typeof run === "object" && typeof (run as Record<string, unknown>).text === "string" ? (run as Record<string, unknown>).text : ""))
      .join("");
  }
  return "";
}

/** "lockupViewModel" kucuk resminin ustundeki sure rozetini ("44:54") bulur. */
function findLockupDurationText(node: unknown, depth: number): string {
  if (depth > 12 || !node || typeof node !== "object") return "";
  if (Array.isArray(node)) {
    for (const item of node) {
      const t = findLockupDurationText(item, depth + 1);
      if (t) return t;
    }
    return "";
  }
  const obj = node as Record<string, unknown>;
  if (typeof obj.text === "string" && /^\d{1,2}(:\d{2}){1,2}$/.test(obj.text)) return obj.text;
  for (const key of Object.keys(obj)) {
    const t = findLockupDurationText(obj[key], depth + 1);
    if (t) return t;
  }
  return "";
}

/** ytInitialData agacinin TAMAMINI dolasip, nerede/nasil sarilmis olursa
 * olsun (sayfa surumden suruma farkli ic katmanlarla sarabiliyor) her
 * "compactVideoRenderer" dugumunu toplar - sabit bir yol (path) yerine bu
 * genel arama, YouTube'un ic sarmalayicilarini degistirmesine karsi daha
 * dayanikli. */
function collectCompactVideoRenderers(node: unknown, out: RelatedVideo[], seen: Set<string>, depth: number): void {
  if (depth > 60 || !node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectCompactVideoRenderers(item, out, seen, depth + 1);
    return;
  }
  const obj = node as Record<string, unknown>;
  const renderer = obj.compactVideoRenderer;
  if (renderer && typeof renderer === "object") {
    const r = renderer as Record<string, unknown>;
    const videoId = typeof r.videoId === "string" ? r.videoId : null;
    if (videoId && !seen.has(videoId)) {
      seen.add(videoId);
      const durationSeconds = parseLength(r.lengthText);
      out.push({ videoId, title: extractTitle(r.title), ...(durationSeconds ? { durationSeconds } : {}) });
    }
  }
  // YouTube ilgili videolari artik "lockupViewModel" olarak gonderiyor
  // (eski "compactVideoRenderer" sayfada hic yok) - ikisi de okunur.
  // Arama sonuclari "videoRenderer" olarak gelir (bkz. searchVideos).
  const sr = obj.videoRenderer;
  if (sr && typeof sr === "object") {
    const r = sr as Record<string, unknown>;
    const videoId = typeof r.videoId === "string" ? r.videoId : null;
    if (videoId && !seen.has(videoId)) {
      seen.add(videoId);
      const durationSeconds = parseLength(r.lengthText);
      out.push({ videoId, title: extractTitle(r.title), ...(durationSeconds ? { durationSeconds } : {}) });
    }
  }
  const lockup = obj.lockupViewModel;
  if (lockup && typeof lockup === "object") {
    const l = lockup as Record<string, any>;
    const videoId = typeof l.contentId === "string" && /^[a-zA-Z0-9_-]{11}$/.test(l.contentId) ? l.contentId : null;
    if (videoId && l.contentType === "LOCKUP_CONTENT_TYPE_VIDEO" && !seen.has(videoId)) {
      seen.add(videoId);
      const title = typeof l.metadata?.lockupMetadataViewModel?.title?.content === "string" ? l.metadata.lockupMetadataViewModel.title.content : "";
      const durationSeconds = parseLength({ simpleText: findLockupDurationText(l.contentImage, 0) });
      out.push({ videoId, title, ...(durationSeconds ? { durationSeconds } : {}) });
    }
  }
  for (const key of Object.keys(obj)) {
    if (key === "compactVideoRenderer" || key === "lockupViewModel") continue;
    collectCompactVideoRenderers(obj[key], out, seen, depth + 1);
  }
}

async function fetchRelatedVideosUncached(videoId: string): Promise<RelatedVideo[]> {
  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    if (!res.ok) return [];
    const html = await res.text();
    const json = extractBalancedJson(html, "ytInitialData");
    if (!json) return [];
    const data = JSON.parse(json);
    const out: RelatedVideo[] = [];
    collectCompactVideoRenderers(data, out, new Set(), 0);
    return out;
  } catch {
    return [];
  }
}

/** YouTube'da ada gore arama - YouTube DISI bir platformda (Prime vb.)
 * oynayan icerik icin, o platforma giris yapmamis kisilerin secme ekraninda
 * gosterilecek YouTube onerileri (bkz. index.ts refreshSuggestions). */
export async function searchVideos(query: string): Promise<RelatedVideo[]> {
  const q = query.trim().slice(0, 120);
  if (!q) return [];
  const key = "q:" + q.toLowerCase();
  const cached = cache.get(key);
  if (cached && cached.expiresAtMs > Date.now()) return cached.videos;
  let videos: RelatedVideo[] = [];
  try {
    const res = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&hl=en`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    if (res.ok) {
      const json = extractBalancedJson(await res.text(), "ytInitialData");
      if (json) collectCompactVideoRenderers(JSON.parse(json), videos, new Set(), 0);
    }
  } catch {
    videos = [];
  }
  cache.set(key, { videos, expiresAtMs: Date.now() + CACHE_TTL_MS });
  return videos;
}

export async function getRelatedVideos(videoId: string): Promise<RelatedVideo[]> {
  const cached = cache.get(videoId);
  if (cached && cached.expiresAtMs > Date.now()) return cached.videos;
  const videos = await fetchRelatedVideosUncached(videoId);
  // Basarisiz (bos) sonucu da kisa sureligine cache'liyoruz - YouTube anlik
  // basarisiz olursa her "playback:ended" event'inde sayfayi tekrar tekrar
  // cekmeyelim.
  cache.set(videoId, { videos, expiresAtMs: Date.now() + CACHE_TTL_MS });
  return videos;
}

/** Odada ZATEN oynatilmis (su anki + gecmis) video id'lerini elenerek
 * ilgili videolar listesinden ilk uygun olani dondurur - boylece A bitince
 * ilgilisi yine A ya da zaten izlenmis B olursa sonsuz dongu/tekrar olmaz. */
export async function pickNextAutoplayVideo(currentVideoId: string, excludeVideoIds: Set<string>): Promise<RelatedVideo | null> {
  const related = await getRelatedVideos(currentVideoId);
  for (const video of related) {
    if (!excludeVideoIds.has(video.videoId)) return video;
  }
  return null;
}

import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";

// Kullanici: "Süper tamamı bu olsun eski emojileri tamamen kaldırabiliriz" -
// Google'in ucretsiz/acik lisansli (OFL) Noto Animasyonlu Emoji seti
// (fonts.gstatic.com/s/e/notoemoji) KAPSAMI TAM BILINMIYOR (butun ~1900
// emoji icin degil, sadece bir KISMI icin hazir animasyon var - ozellikle
// bayraklar/aile-ZWJ dizileri/ten tonu varyantlari COGUNLUKLA YOK). Bu
// yuzden burada bir "desteklenenler listesi" TUTULMUYOR - her emoji icin
// olasi URL(ler) hesaplanir, GERCEKTEN YUKLENEMEZSE (bkz. AnimatedEmoji.tsx
// onError zinciri) eski duz emoji karakterine ZARİFCE geri donulur.
export function getAnimatedEmojiUrls(emoji: string): string[] {
  const codepoints = Array.from(emoji).map((c) => c.codePointAt(0)!.toString(16));
  const full = codepoints.join("-");
  const withoutVariationSelector = codepoints.filter((cp) => cp !== "fe0f").join("-");
  const urls = [full];
  if (withoutVariationSelector && withoutVariationSelector !== full) urls.push(withoutVariationSelector);
  return urls.map((cp) => `https://fonts.gstatic.com/s/e/notoemoji/latest/${cp}/512.gif`);
}

// ---------------------------------------------------------------------
// ON BELLEK (kullanici: "bir kere indi mi bir daha inmesin"). Her hareketli
// emoji ILK gorundugunde telefona (kalici belge klasoru / "emoji") indirilir;
// sonraki her acilista - uygulama kapatilip acilsa da, internet olmasa da -
// dogrudan telefondaki dosyadan gosterilir. Web onizlemede dosya sistemi
// olmadigi icin adres oldugu gibi kullanilir.
// ---------------------------------------------------------------------

const memory = new Map<string, string | null>(); // emoji -> yerel adres (null: hareketlisi yok)
const inFlight = new Map<string, Promise<string | null>>();
const MAX_PARALLEL = 6;
let running = 0;
const waiting: (() => void)[] = [];
let dirReady: Directory | null = null;

function emojiDir(): Directory {
  if (!dirReady) {
    const d = new Directory(Paths.document, "emoji");
    if (!d.exists) d.create({ intermediates: true, idempotent: true });
    dirReady = d;
  }
  return dirReady;
}

async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((ok) => waiting.push(ok));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

/** Daha once cozulduyse ANINDA doner (beklemeden cizilsin diye). */
export function cachedEmojiUri(emoji: string): string | null | undefined {
  if (Platform.OS === "web") return getAnimatedEmojiUrls(emoji)[0];
  return memory.get(emoji);
}

/** Telefondaki dosyanin adresini verir; yoksa indirip saklar. Hareketlisi
 * yoksa (ya da indirilemediyse) null doner - cagiran duz emojiyi gosterir. */
export function resolveEmojiUri(emoji: string): Promise<string | null> {
  const known = cachedEmojiUri(emoji);
  if (known !== undefined) return Promise.resolve(known);
  const pending = inFlight.get(emoji);
  if (pending) return pending;
  const job = withSlot(async () => {
    const urls = getAnimatedEmojiUrls(emoji);
    try {
      const dir = emojiDir();
      const names = urls.map((u) => u.split("/").slice(-2, -1)[0] + ".gif");
      for (const name of names) {
        const f = new File(dir, name);
        if (f.exists) return f.uri;
      }
      for (let i = 0; i < urls.length; i++) {
        const part = new File(dir, names[i] + ".part");
        try {
          if (part.exists) part.delete();
          await File.downloadFileAsync(urls[i], part);
          const done = new File(dir, names[i]);
          part.move(done);
          return done.uri;
        } catch {
          try {
            if (part.exists) part.delete();
          } catch {}
        }
      }
      return null;
    } catch {
      // Dosya sistemi kullanilamadiysa en azindan agdan gosterilsin.
      return urls[0] ?? null;
    }
  }).then((uri) => {
    inFlight.delete(emoji);
    // Indirilemeyen (null) sonuc kalici sayilmaz: internet gelince yeniden denenir.
    if (uri) memory.set(emoji, uri);
    return uri;
  });
  inFlight.set(emoji, job);
  return job;
}

/** Uygulama acilinca en cok kullanilan emojileri ARKA PLANDA telefona
 * indirir (kullanici: panel acildiginda hazir dursun). Zaten inmis olanlar
 * atlanir; web onizlemede hicbir sey yapmaz. */
export function prewarmEmojis(emojis: string[]): void {
  if (Platform.OS === "web") return;
  for (const e of emojis) void resolveEmojiUri(e).catch(() => null);
}

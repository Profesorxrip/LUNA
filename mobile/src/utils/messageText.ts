// DM ve grup sohbeti mesaj balonlarinda ORTAK kullanilan metin yardimcilari.

// Mesaj metnindeki bağlantılar (http(s)://... ve www....) tıklanabilir
// olsun diye metni düz yazı / bağlantı parçalarına böler. Sondaki
// noktalama (".", ",", ")" vb.) bağlantıya dahil edilmez.
const LINK_RE = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;
export function splitLinks(text: string): { text: string; url?: string }[] {
  const parts: { text: string; url?: string }[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK_RE)) {
    let raw = m[0];
    const start = m.index ?? 0;
    const trimmed = raw.replace(/[.,!?;:)\]}'"]+$/, "");
    raw = trimmed || raw;
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ text: raw, url: /^https?:\/\//i.test(raw) ? raw : `https://${raw}` });
    last = start + raw.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

// Mesaj SADECE tek bir emojiden oluşuyorsa (boşluklar hariç) true - bu
// mesajlar balonda büyük gösterilir. Hermes'te \p{...} desteğine
// güvenmemek için emoji aralıkları kod noktasıyla kontrol ediliyor.
function countEmojiOnly(text: string): number {
  const cps = Array.from(text.trim()).map((c) => c.codePointAt(0) ?? 0);
  if (!cps.length) return 0;
  const isModifier = (cp: number) =>
    cp === 0x200d || cp === 0xfe0f || (cp >= 0x1f3fb && cp <= 0x1f3ff) || (cp >= 0xe0020 && cp <= 0xe007f);
  const isEmojiBase = (cp: number) =>
    (cp >= 0x1f000 && cp <= 0x1faff) ||
    (cp >= 0x2600 && cp <= 0x27bf) ||
    (cp >= 0x2300 && cp <= 0x23ff) ||
    (cp >= 0x2b00 && cp <= 0x2bff) ||
    (cp >= 0x2190 && cp <= 0x21ff) ||
    cp === 0x00a9 || cp === 0x00ae || cp === 0x2122 || cp === 0x3030 || cp === 0x303d || cp === 0x3297 || cp === 0x3299;
  let count = 0;
  let prevZwj = false;
  for (const cp of cps) {
    if (cp === 0x20 || cp === 0x0a) { prevZwj = false; continue; }
    if (isModifier(cp)) { prevZwj = cp === 0x200d; continue; }
    if (!isEmojiBase(cp)) return 0;
    // ZWJ ile birleşik emojiler (👨‍👩‍👧 gibi) tek emoji sayılır.
    if (!prevZwj) count++;
    prevZwj = false;
  }
  return count;
}

export function isEmojiOnly(text: string): boolean {
  return countEmojiOnly(text) === 1;
}

// Mesaj yalnizca BIRDEN FAZLA emojiden olusuyorsa true ("😂😂😂" gibi).
// Bu mesajlar ayri cizilir: telefonda emoji, yaziya gore daha genis ve
// daha yuksek yer kaplar; saat boslugu AYNI yazinin icine gomulunce balon
// dar olculup emojiler sigmiyor / ustten kesiliyordu.
export function isEmojiRun(text: string): boolean {
  return countEmojiOnly(text) >= 2;
}

// ---------------------------------------------------------------------
// Grupta birini etiketleme ("@kullaniciadi").
// ---------------------------------------------------------------------
const MENTION_RE = /@([A-Za-z0-9_.]{1,30})/g;

/** Yazinin SONUNDA yarim kalmis bir etiket varsa ("merhaba @ze") "@"ten
 * sonraki kismi dondurur ("ze"; sadece "@" yazilmissa ""). Yoksa null. */
export function mentionQuery(text: string): string | null {
  const m = text.match(/(?:^|\s)@([A-Za-z0-9_.]{0,30})$/);
  return m ? m[1] : null;
}

/** Yazinin sonundaki yarim etiketi secilen kullanici adiyla tamamlar. */
export function applyMention(text: string, handle: string): string {
  return text.replace(/@[A-Za-z0-9_.]{0,30}$/, `@${handle} `);
}

/** Metni, grubun GERCEK uyelerine denk gelen "@kullaniciadi" parcalarina
 * boler. handles: kucuk harfli kullanici adi -> kullanici id. */
export function splitMentions(text: string, handles: Map<string, string>): { text: string; mentionUserId?: string }[] {
  if (!handles.size || !text.includes("@")) return [{ text }];
  const parts: { text: string; mentionUserId?: string }[] = [];
  let last = 0;
  for (const match of text.matchAll(MENTION_RE)) {
    let raw = match[1];
    let userId = handles.get(raw.toLowerCase());
    // "@ali." gibi cumle sonu noktasi kullanici adina dahil sayilmasin.
    while (!userId && /[._]$/.test(raw)) {
      raw = raw.slice(0, -1);
      userId = raw ? handles.get(raw.toLowerCase()) : undefined;
    }
    if (!userId) continue;
    const start = match.index ?? 0;
    // Bir kelimenin ortasindaki "@" (orn. e-posta) etiket sayilmaz.
    if (start > 0 && /[A-Za-z0-9_.]/.test(text[start - 1])) continue;
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ text: "@" + raw, mentionUserId: userId });
    last = start + 1 + raw.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts.length ? parts : [{ text }];
}

// ---------------------------------------------------------------------
// Yaziyi "duz yazi" ve "emoji" parcalarina boler (mesaj balonlarinda
// emojiler hareketli gosterilsin diye - bkz. components/RichText.tsx
// emojiNodes). Hermes'te \p{...} destegine guvenmemek icin kod noktasiyla.
// Ok/telif gibi yazi isaretleri bilerek emoji SAYILMAZ.
// ---------------------------------------------------------------------
export function splitEmoji(text: string): { text: string; emoji?: boolean }[] {
  const chars = Array.from(text);
  const isBase = (cp: number) =>
    (cp >= 0x1f000 && cp <= 0x1faff) || (cp >= 0x2600 && cp <= 0x27bf) || cp === 0x2b50 || cp === 0x2b55;
  const isTail = (cp: number) => cp === 0xfe0f || (cp >= 0x1f3fb && cp <= 0x1f3ff) || (cp >= 0xe0020 && cp <= 0xe007f);
  const isFlag = (cp: number) => cp >= 0x1f1e6 && cp <= 0x1f1ff;
  const out: { text: string; emoji?: boolean }[] = [];
  let plain = "";
  let i = 0;
  while (i < chars.length) {
    const cp = chars[i].codePointAt(0) ?? 0;
    if (!isBase(cp)) { plain += chars[i++]; continue; }
    let e = chars[i++];
    if (isFlag(cp) && i < chars.length && isFlag(chars[i].codePointAt(0) ?? 0)) e += chars[i++];
    for (;;) {
      const n = i < chars.length ? chars[i].codePointAt(0) ?? 0 : 0;
      if (isTail(n)) { e += chars[i++]; continue; }
      // ZWJ ile birlesik emojiler (aile vb.) tek emoji sayilir.
      if (n === 0x200d && i + 1 < chars.length && isBase(chars[i + 1].codePointAt(0) ?? 0)) { e += chars[i] + chars[i + 1]; i += 2; continue; }
      break;
    }
    if (plain) { out.push({ text: plain }); plain = ""; }
    out.push({ text: e, emoji: true });
  }
  if (plain) out.push({ text: plain });
  return out;
}

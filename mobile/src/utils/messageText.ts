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
export function isEmojiOnly(text: string): boolean {
  const cps = Array.from(text.trim()).map((c) => c.codePointAt(0) ?? 0);
  if (!cps.length) return false;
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
    if (!isEmojiBase(cp)) return false;
    // ZWJ ile birleşik emojiler (👨‍👩‍👧 gibi) tek emoji sayılır.
    if (!prevZwj) count++;
    prevZwj = false;
  }
  return count === 1;
}

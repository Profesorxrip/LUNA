// Ilk giriste (ve sonrasinda bu alanlardan biri eksikse) "Profili Duzenle"
// sayfasinin zorunlu olarak acilmasi icin ortak kurallar - hem
// RootNavigator (hangi sekmeyle baslanacak) hem UserProfileScreen (sayfa
// kapatilabilir mi, Kaydet butonu aktif mi) AYNI kurali kullansin diye
// tek yerde.

export const NAME_MAX = 30;
export const HANDLE_MIN = 3;
export const HANDLE_MAX = 20;
export const MIN_AGE = 15;
// Biyografi - Instagram/TikTok gibi uygulamalardaki yaygin sinir.
export const BIO_MAX = 150;

/** Biyografide bos satir olmaz: bos (ya da yalnizca bosluktan olusan) satirlar
 * atilir, bastaki/sondaki bosluklar silinir. Hem kaydederken hem gosterirken. */
export function cleanBio(text: string): string {
  return (text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join("\n");
}
/** Yazarken: basta bos satir ve art arda bos satir acilamaz (sondaki tek satir
 * basi kalir ki yeni satira gecilebilsin). */
export function bioWhileTyping(text: string): string {
  return text.replace(/^\s+/, "").replace(/\n[ \t]*(?=\n)/g, "");
}

/** Kullanici adi: sadece kucuk ingilizce harf, rakam, "_" ve "." */
export function cleanHandle(v: string): string {
  return v.toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, HANDLE_MAX);
}

export function handleError(handle: string): "required" | "tooShort" | null {
  if (!handle) return "required";
  if (handle.length < HANDLE_MIN) return "tooShort";
  return null;
}

/** Yazarken "GG.AA.YYYY" maskesi - sadece rakamlar alinir, noktalar
 * otomatik eklenir. */
export function maskBirthdayInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  return `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4)}`;
}

function parseIso(iso: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return { y, m, d };
}

/** Veritabaninda "YYYY-MM-DD" olarak duran tarihi kutuda "GG.AA.YYYY"
 * olarak gostermek icin. Eski, serbest yazilmis degerler bos doner. */
export function isoToBirthdayInput(iso: string): string {
  const p = parseIso(iso);
  if (!p) return "";
  return `${String(p.d).padStart(2, "0")}.${String(p.m).padStart(2, "0")}.${p.y}`;
}

/** "GG.AA.YYYY" -> "YYYY-MM-DD" (gecersizse null) */
export function birthdayInputToIso(input: string): string | null {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(input);
  if (!match) return null;
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  return parseIso(iso) ? iso : null;
}

export function birthdayError(iso: string | null): "required" | "invalid" | "tooYoung" | null {
  if (iso === "") return "required";
  const p = iso ? parseIso(iso) : null;
  if (!p) return "invalid";
  const now = new Date();
  if (p.y < 1900) return "invalid";
  const birth = new Date(p.y, p.m - 1, p.d);
  if (birth.getTime() > now.getTime()) return "invalid";
  let age = now.getFullYear() - p.y;
  if (now.getMonth() + 1 < p.m || (now.getMonth() + 1 === p.m && now.getDate() < p.d)) age -= 1;
  if (age < MIN_AGE) return "tooYoung";
  return null;
}

/** Profilde "1 Ocak 2000" gibi okunur bicim - eski serbest metinler
 * oldugu gibi gosterilir. */
export function formatBirthday(iso: string, lang: string): string {
  const p = parseIso(iso);
  if (!p) return iso;
  try {
    // Telefonda "20 Mart" girilen tarih "19 Mart" gorunuyordu: yerel gece
    // yarisi, eski yillarin farkli saat dilimi kuraliyla bir onceki gune
    // dusuyordu. Tarih gun ortasinda ve saat dilimsiz (UTC) yazdirilir;
    // boylece hangi yil/ulke olursa olsun gun kaymaz.
    return new Date(Date.UTC(p.y, p.m - 1, p.d, 12)).toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  } catch {
    return isoToBirthdayInput(iso);
  }
}

export function isProfileComplete(p: { name?: string | null; handle?: string | null; birthday?: string | null } | null): boolean {
  if (!p) return false;
  if (!(p.name || "").trim()) return false;
  if (handleError(p.handle || "") !== null || cleanHandle(p.handle || "") !== p.handle) return false;
  if (birthdayError(p.birthday || "") !== null) return false;
  return true;
}

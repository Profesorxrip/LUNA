// toLocaleTimeString icin dil koduna karsilik gelen BCP-47 etiketi - bazi
// dillerin (ku) resmi bir ICU locale'i olmayabilir, tarayici/JS motoru
// bilmedigi bir etiketi sessizce sistem varsayilanina dusurur (hata vermez).
const TIME_LOCALE: Record<string, string> = {
  tr: "tr-TR",
  en: "en-US",
  de: "de-DE",
  fr: "fr-FR",
  ar: "ar",
  ku: "ku",
  el: "el-GR",
  ru: "ru-RU",
  az: "az-AZ",
  es: "es-ES",
};

/** Bir mesaj/fotograf zaman damgasini (ms) HH:MM olarak, o an aktif dilin
 * kendi saat bicimiyle (12/24 saat vb.) gosterir - bkz. DMScreen.tsx
 * metaTime, PhotoViewerModal.tsx gonderen bilgisi. */
export function formatMessageTime(ms: number, language: string): string {
  return new Date(ms).toLocaleTimeString(TIME_LOCALE[language] ?? "en-US", { hour: "2-digit", minute: "2-digit" });
}

/** Yerel gune gore tek bir sayi (YYYYMMDD) - iki mesajin AYNI gunde olup
 * olmadigini karsilastirmak icin (sohbetteki tarih basliklari). */
export function dayKey(ms: number): number {
  const d = new Date(ms);
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

type TFn = (key: string, options?: Record<string, unknown>) => string;

function dayDistance(ms: number): number {
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  return Math.round((startOf(new Date()) - startOf(new Date(ms))) / 86_400_000);
}

function formatDayMonth(ms: number, language: string): string {
  const d = new Date(ms);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(TIME_LOCALE[language] ?? "en-US", { day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }) });
}

/** Sohbetteki tarih basligi: "Bugün" / "Dün" / "12 Aralık" (baska yilsa
 * yiliyla). */
export function formatDayLabel(ms: number, language: string, t: TFn): string {
  const distance = dayDistance(ms);
  if (distance === 0) return t("chat.today");
  if (distance === 1) return t("chat.yesterday");
  return formatDayMonth(ms, language);
}

/** Kisi mesaji basligi: "son görülme bugün 14:05" / "dün 14:05" /
 * "12 Aralık 14:05". */
export function formatLastSeen(ms: number, language: string, t: TFn): string {
  const time = formatMessageTime(ms, language);
  const distance = dayDistance(ms);
  if (distance <= 0) return t("chat.lastSeenToday", { time });
  if (distance === 1) return t("chat.lastSeenYesterday", { time });
  return t("chat.lastSeenDate", { date: formatDayMonth(ms, language), time });
}

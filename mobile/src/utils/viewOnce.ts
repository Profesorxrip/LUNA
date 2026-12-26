// Sureli tek seferlik fotograf.
// Sure (saniye) fotograf adresinin SONUNA "#once=10" olarak eklenir: boylece
// sunucuda/veritabaninda hicbir degisiklik gerekmeden mesajla birlikte tasinir
// (adresin "#" sonrasi kismi dosya istenirken sunucuya hic gonderilmez).
// 0 = sure yok, kapatana kadar acik kalir (eski "1 kez" davranisi).
export const ONCE_SECONDS_OPTIONS = [5, 10, 30];

export function withOnceSeconds(url: string, seconds?: number): string {
  return seconds && seconds > 0 ? `${url}#once=${Math.round(seconds)}` : url;
}

export function onceSecondsOf(url?: string | null): number {
  const m = /#once=(\d{1,3})$/.exec(url || "");
  return m ? Math.min(120, parseInt(m[1], 10)) : 0;
}

export function stripOnceSeconds(url: string): string {
  return url.replace(/#once=\d{1,3}$/, "");
}

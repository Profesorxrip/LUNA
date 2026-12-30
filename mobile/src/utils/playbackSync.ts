// Oda ici video senkronunun SAF (ekrandan bagimsiz) hesaplari - RoomScreen.tsx
// kullanir, ayni kod testlerde de (gercek YouTube oynaticisiyla) calistirilir.

export interface SyncPlayback {
  positionSeconds: number;
  isPlaying: boolean;
  // Konumun okundugu an - SUNUCU saatiyle (bkz. server/src/rooms.ts).
  updatedAtMs: number;
  playbackRate: number;
}

/** Telefonun saati ile sunucunun saati arasindaki farki tahmin eder.
 *
 * ASIL yontem (NTP mantigi): sunucuya kucuk bir "saat kac" sorusu gonderilir
 * (bkz. "ping:rtt"); gidis-donus suresi olculur ve sunucunun cevabi yolun
 * TAM ORTASINDA verilmis sayilir. Yol ne kadar kisa surduyse tahmin o kadar
 * dogrudur - bu yuzden son olcumlerin EN HIZLI olani kullanilir. Iyi bir
 * baglantida hata birkac milisaniyedir.
 *
 * YEDEK yontem: henuz hic olcum yoksa "room:state" mesajlarindaki sunucu
 * saati kullanilir (mesaj yolda gecikebildigi icin son orneklerin EN BUYUGU
 * gercege en yakin olanidir; hata = yolun tek yon suresi). */
export class ClockOffset {
  private samples: number[] = [];
  private pings: { offset: number; rtt: number; at: number }[] = [];

  add(serverNowMs: number, localNowMs: number) {
    if (!Number.isFinite(serverNowMs)) return;
    this.samples.push(serverNowMs - localNowMs);
    if (this.samples.length > 12) this.samples.shift();
  }

  /** Bir "saat kac" olcumu: sentAt/receivedAt telefon saatiyle, serverNowMs
   * sunucunun cevabindaki saat. */
  addPing(sentAtMs: number, receivedAtMs: number, serverNowMs: number) {
    const rtt = receivedAtMs - sentAtMs;
    if (!Number.isFinite(serverNowMs) || !(rtt >= 0) || rtt > 5000) return;
    this.pings.push({ offset: serverNowMs - (sentAtMs + rtt / 2), rtt, at: receivedAtMs });
    // Eski olcumler atilir: telefon saati zamanla kayar, ag degisebilir.
    this.pings = this.pings.filter((p) => receivedAtMs - p.at < 300_000).slice(-60);
  }

  /** En iyi olcumun gidis-donus suresi (ms); olcum yoksa null. */
  get bestRttMs(): number | null {
    return this.pings.length ? Math.min(...this.pings.map((p) => p.rtt)) : null;
  }

  /** sunucuSaati - telefonSaati (ms). Ornek yoksa 0. */
  get offsetMs(): number {
    if (this.pings.length) return this.pings.reduce((best, p) => (p.rtt < best.rtt ? p : best)).offset;
    return this.samples.length ? Math.max(...this.samples) : 0;
  }
}

/** Fark olcumlerindeki tek seferlik sicramalari eler: son 3 olcumun ORTANCA
 * degeri kullanilir. Boylece bir anlik takilma yuzunden bosuna hiz
 * degistirilmez; gercek bir kayma ise iki olcumde yakalanir. */
export class DriftFilter {
  private values: number[] = [];
  push(drift: number): number {
    this.values.push(drift);
    if (this.values.length > 3) this.values.shift();
    const sorted = [...this.values].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  }
  reset() {
    this.values = [];
  }
}

/** Videonun SU AN olmasi gereken saniyesi (sunucu saatine gore). */
export function expectedPosition(playback: SyncPlayback, serverNowMs: number): number {
  if (!playback.isPlaying) return playback.positionSeconds;
  const elapsed = Math.max(0, (serverNowMs - playback.updatedAtMs) / 1000) * (playback.playbackRate || 1);
  return playback.positionSeconds + elapsed;
}

// Fark bunu gecince duzeltme BASLAR. (Insan kulagi iki cihaz arasindaki
// ~0.05 sn'lik farki yanki olarak duymaya baslar; hedef bunun altinda kalmak.)
export const SYNC_OK_SECONDS = 0.04;
// Duzeltme, fark bunun altina inince BIRAKILIR (hedef: sifira yakin).
export const SYNC_NUDGE_STOP_SECONDS = 0.01;
// "Hiz darbesi" yapabilen oynaticida (YouTube) duzeltme bu farkta baslar ve
// tek darbede farkin TAMAMI kapatilir.
export const SYNC_PULSE_SECONDS = 0.012;
// Bu farkin ustunde hiz ayari cok uzun surer - dogrudan o saniyeye atlanir.
export const SYNC_SEEK_SECONDS = 4;
// KADEMELI yakalama: fark buyudukce hiz farki artar, boylece hicbir fark
// ~4 saniyeden uzun surmez ve video kesilmez.
//   0.5 sn'ye kadar  -> 0.25 hiz farki (fark edilmez)
//   0.5 - 2 sn       -> 0.5 hiz farki
//   2 - 4 sn         -> 1.0 hiz farki
//   4 sn ustu        -> atlama
export const NUDGE_TIER_MID_SECONDS = 0.5;
export const NUDGE_TIER_HIGH_SECONDS = 2;
export function nudgeTierStep(absDrift: number): number {
  if (absDrift > NUDGE_TIER_HIGH_SECONDS) return 1;
  if (absDrift > NUDGE_TIER_MID_SECONDS) return 0.5;
  return NUDGE_COARSE_STEP;
}
// Hiz ayari YAPILAMIYORSA atlama ancak bu farktan sonra yapilir (her atlama
// videoyu bir an kestigi icin kucuk farkta atlamak daha kotu olur).
export const SYNC_SEEK_ONLY_SECONDS = 0.3;
// Duraklatilmis videoda herkes ayni karede dursun.
export const SYNC_PAUSED_SECONDS = 0.1;
// KABA hiz adimi: YouTube yalnizca 0.25'lik adimlari kabul eder.
export const NUDGE_COARSE_STEP = 0.25;
// INCE hiz ayari (dogrudan video / site videolari her hizi kabul eder):
// fark ne kadar buyukse o kadar hizli, ama kulagin fark etmeyecegi sinirlarda.
export const NUDGE_FINE_MIN = 0.03;
export const NUDGE_FINE_MAX = 0.25;
// Oynaticilarin kabul ettigi hiz araligi.
const RATE_MIN = 0.25;
const RATE_MAX = 2;
// Eski adlar (testler ve eski kod icin).
export const NUDGE_FAST = 1 + NUDGE_COARSE_STEP;
export const NUDGE_SLOW = 1 - NUDGE_COARSE_STEP;

export type SyncAction =
  // recheckMs: bir sonraki olcum ne kadar sonra yapilsin.
  | { kind: "none"; recheckMs: number }
  // Kucuk fark: video kesilmeden, kisa sure biraz hizli/yavas oynatilir.
  | { kind: "rate"; rate: number; nudging: boolean; recheckMs: number }
  // Kucuk fark, darbe yapabilen oynatici: video KESILMEDEN delta saniye
  // kaydirilir (+ ileri, - geri) - bkz. YouTubePlayer.tsx __lunaNudge.
  | { kind: "pulse"; delta: number; roomRate: number; step: number; recheckMs: number }
  // Buyuk fark: dogrudan o saniyeye atlanir.
  | { kind: "seek"; to: number; recheckMs: number };

export interface SyncInput {
  // Oynaticinin su anki saniyesi.
  actual: number;
  // Olmasi gereken saniye (bkz. expectedPosition).
  expected: number;
  isPlaying: boolean;
  // Odanin oynatma hizi (lider ayarlar).
  roomRate: number;
  // Su an hiz ayariyla yakalama yapiliyor mu.
  nudging: boolean;
  // Bu oynatici hiz ayarini destekliyor mu.
  canNudge: boolean;
  // Oynatici HER hizi kabul ediyor mu (false: yalnizca 0.25'lik adimlar).
  fineRate?: boolean;
  // Oynatici "hiz darbesi" yapabiliyor mu (YouTube).
  pulse?: boolean;
  // Atlamadan sonra oynaticinin toparlanmasi icin eklenen pay (saniye).
  seekLead: number;
}

const IDLE_RECHECK_MS = 1000;
const MIN_RECHECK_MS = 120;

/** Yakalama hizi: gerideysek odanin hizindan biraz hizli, ilerideysek biraz
 * yavas. Oynaticinin kabul ettigi araligin disina cikilamiyorsa null. */
function nudgeRate(drift: number, roomRate: number, fineRate: boolean): number | null {
  const abs = Math.abs(drift);
  // Ince ayarda adim farkla orantili: 0.1 sn fark ~1 saniyede kapanir.
  const tier = nudgeTierStep(abs);
  const step = tier > NUDGE_COARSE_STEP ? tier : fineRate ? Math.min(NUDGE_FINE_MAX, Math.max(NUDGE_FINE_MIN, abs * 1.2)) : NUDGE_COARSE_STEP;
  // Oynaticinin sinirina (0.25x - 2x) sigdirilir; hic pay kalmiyorsa null.
  const rate = Math.min(RATE_MAX, Math.max(RATE_MIN, drift < 0 ? roomRate + step : roomRate - step));
  if (Math.abs(rate - roomRate) < (fineRate ? NUDGE_FINE_MIN : NUDGE_COARSE_STEP) - 1e-9) return null;
  return Math.round(rate * 1000) / 1000;
}

/** Bu hizla fark ne kadar surede kapanir (ms) - tam o anda tekrar olculur ki
 * hedef ASILMASIN (sabit 1 sn'lik olcumde kaba hiz 0.25 sn asabiliyordu). */
function recheckFor(abs: number, rate: number, roomRate: number): number {
  const closing = Math.abs(rate - roomRate);
  if (closing < 1e-6) return IDLE_RECHECK_MS;
  return Math.min(IDLE_RECHECK_MS, Math.max(MIN_RECHECK_MS, (abs / closing) * 1000));
}

export function decideSync(input: SyncInput): SyncAction {
  const { actual, expected, isPlaying, roomRate, nudging, canNudge, seekLead } = input;
  const fineRate = !!input.fineRate;
  const drift = actual - expected; // + ilerideyiz, - gerideyiz
  const abs = Math.abs(drift);

  if (!isPlaying) {
    if (nudging) return { kind: "rate", rate: roomRate, nudging: false, recheckMs: MIN_RECHECK_MS };
    return abs > SYNC_PAUSED_SECONDS ? { kind: "seek", to: Math.max(0, expected), recheckMs: IDLE_RECHECK_MS } : { kind: "none", recheckMs: IDLE_RECHECK_MS };
  }

  const seek: SyncAction = { kind: "seek", to: Math.max(0, expected + seekLead), recheckMs: IDLE_RECHECK_MS };
  if (abs > SYNC_SEEK_SECONDS) return seek;

  if (input.pulse && canNudge) {
    const wanted = nudgeTierStep(abs);
    const pulseRate = Math.min(RATE_MAX, Math.max(RATE_MIN, roomRate + (drift < 0 ? wanted : -wanted)));
    const step = Math.abs(pulseRate - roomRate);
    if (step >= NUDGE_COARSE_STEP - 1e-9) {
      if (abs <= SYNC_PULSE_SECONDS) return { kind: "none", recheckMs: IDLE_RECHECK_MS };
      // Darbe suresi + oynaticinin durulmasi + yeni olcum icin pay.
      return { kind: "pulse", delta: -drift, roomRate, step, recheckMs: (abs / step) * 1000 + 1200 };
    }
  }

  const rate = canNudge ? nudgeRate(drift, roomRate, fineRate) : null;
  if (rate === null) {
    // Hiz ayari yapilamiyor: yakalama suruyorsa birak, fark buyukse atla.
    if (nudging) return { kind: "rate", rate: roomRate, nudging: false, recheckMs: MIN_RECHECK_MS };
    return abs > SYNC_SEEK_ONLY_SECONDS ? seek : { kind: "none", recheckMs: IDLE_RECHECK_MS };
  }

  if (nudging) {
    if (abs <= SYNC_NUDGE_STOP_SECONDS) return { kind: "rate", rate: roomRate, nudging: false, recheckMs: IDLE_RECHECK_MS };
    return { kind: "rate", rate, nudging: true, recheckMs: recheckFor(abs, rate, roomRate) };
  }

  if (abs > SYNC_OK_SECONDS) return { kind: "rate", rate, nudging: true, recheckMs: recheckFor(abs, rate, roomRate) };
  return { kind: "none", recheckMs: IDLE_RECHECK_MS };
}

/** Atlamadan sonra olculen farka gore "toparlanma payini" gunceller
 * (gerideysek pay artar, ilerideysek azalir). */
export function nextSeekLead(current: number, driftAfterSeek: number): number {
  const next = current - driftAfterSeek * 0.5;
  return Math.min(2, Math.max(0, next));
}

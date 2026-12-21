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
 * Her "room:state" mesajindaki sunucu saati bir ornektir; mesaj yolda
 * gecikebildigi icin (gecikme farki HEP kucultur) son orneklerin EN BUYUGU
 * gercege en yakin olanidir. */
export class ClockOffset {
  private samples: number[] = [];

  add(serverNowMs: number, localNowMs: number) {
    if (!Number.isFinite(serverNowMs)) return;
    this.samples.push(serverNowMs - localNowMs);
    if (this.samples.length > 12) this.samples.shift();
  }

  /** sunucuSaati - telefonSaati (ms). Ornek yoksa 0. */
  get offsetMs(): number {
    return this.samples.length ? Math.max(...this.samples) : 0;
  }
}

/** Videonun SU AN olmasi gereken saniyesi (sunucu saatine gore). */
export function expectedPosition(playback: SyncPlayback, serverNowMs: number): number {
  if (!playback.isPlaying) return playback.positionSeconds;
  const elapsed = Math.max(0, (serverNowMs - playback.updatedAtMs) / 1000) * (playback.playbackRate || 1);
  return playback.positionSeconds + elapsed;
}

// Bu farkin altinda hicbir sey yapilmaz (insan fark etmez).
export const SYNC_OK_SECONDS = 0.3;
// Hiz ayariyla yakalama bu farkin altina inince birakilir.
export const SYNC_NUDGE_STOP_SECONDS = 0.1;
// Bu farkin ustunde hiz ayari cok uzun surer - dogrudan o saniyeye atlanir.
export const SYNC_SEEK_SECONDS = 1.5;
// Duraklatilmis videoda herkes ayni karede dursun.
export const SYNC_PAUSED_SECONDS = 0.3;
// Yakalarken/beklerken kullanilan hizlar (YouTube'un destekledigi degerler).
export const NUDGE_FAST = 1.25;
export const NUDGE_SLOW = 0.75;

export type SyncAction =
  | { kind: "none" }
  // Kucuk fark: video kesilmeden, kisa sure biraz hizli/yavas oynatilir.
  | { kind: "rate"; rate: number; nudging: boolean }
  // Buyuk fark: dogrudan o saniyeye atlanir.
  | { kind: "seek"; to: number };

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
  // Atlamadan sonra oynaticinin toparlanmasi icin eklenen pay (saniye).
  seekLead: number;
}

export function decideSync(input: SyncInput): SyncAction {
  const { actual, expected, isPlaying, roomRate, nudging, canNudge, seekLead } = input;
  const drift = actual - expected; // + ilerideyiz, - gerideyiz
  const abs = Math.abs(drift);

  if (!isPlaying) {
    if (nudging) return { kind: "rate", rate: roomRate, nudging: false };
    return abs > SYNC_PAUSED_SECONDS ? { kind: "seek", to: Math.max(0, expected) } : { kind: "none" };
  }

  if (abs > SYNC_SEEK_SECONDS || (abs > SYNC_OK_SECONDS && (!canNudge || roomRate !== 1))) {
    return { kind: "seek", to: Math.max(0, expected + seekLead) };
  }

  if (nudging) {
    if (abs <= SYNC_NUDGE_STOP_SECONDS) return { kind: "rate", rate: roomRate, nudging: false };
    // Yon degistiyse (fazla yakaladik) hizi cevir.
    return { kind: "rate", rate: drift < 0 ? NUDGE_FAST : NUDGE_SLOW, nudging: true };
  }

  if (abs > SYNC_OK_SECONDS) return { kind: "rate", rate: drift < 0 ? NUDGE_FAST : NUDGE_SLOW, nudging: true };
  return { kind: "none" };
}

/** Atlamadan sonra olculen farka gore "toparlanma payini" gunceller
 * (gerideysek pay artar, ilerideysek azalir). */
export function nextSeekLead(current: number, driftAfterSeek: number): number {
  const next = current - driftAfterSeek * 0.5;
  return Math.min(2, Math.max(0, next));
}

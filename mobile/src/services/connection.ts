import { getSocket } from "./socket";

// Sunucu baglantisinin durumu + kopup geri geldiginde yapilacaklar.
//
// Wi-Fi'den mobil veriye gecince ya da uygulama arka plandan donunce baglanti
// bir an kopup kendiliginden yeniden kurulur. Sunucu icin bu YEPYENI bir
// baglantidir: kim oldugumuzu ve hangi odada oldugumuzu bilmez. Eskiden
// uygulama bunlari tekrar bildirmiyordu - ekran normal gorunuyor ama mesaj
// gitmiyor/gelmiyor, kullanici odadan dusmus oluyordu.
//
// Burada: (1) her baglantida kimlik yeniden bildirilir, (2) kimlik
// onaylaninca "yeniden baglandi" dinleyicileri (orn. oda ekrani) cagrilir,
// (3) baglanti durumu ekrandaki uyari seridi icin yayinlanir.

let accessToken: string | null = null;
let started = false;
let everConnected = false;
let connected = false;
const statusListeners = new Set<(connected: boolean) => void>();
const reconnectListeners = new Set<() => void>();
const bannedListeners = new Set<() => void>();

function notifyStatus() {
  statusListeners.forEach((fn) => fn(connected));
}

function identify(isReconnect: boolean) {
  const socket = getSocket();
  const done = () => {
    if (isReconnect) reconnectListeners.forEach((fn) => fn());
  };
  if (!accessToken) return done();
  // Sunucu yanit vermese de (zaman asimi) devam edilir - oda ekrani geri
  // girmeyi yine dener.
  socket.timeout(5000).emit("user:identify", { accessToken }, (_err: unknown, res?: { banned?: boolean }) => {
    if (res?.banned) {
      bannedListeners.forEach((fn) => fn());
      return;
    }
    done();
  });
}

function start() {
  if (started) return;
  started = true;
  const socket = getSocket();
  connected = socket.connected;
  if (connected) everConnected = true;
  socket.on("connect", () => {
    const isReconnect = everConnected;
    everConnected = true;
    connected = true;
    notifyStatus();
    identify(isReconnect);
  });
  socket.on("disconnect", () => {
    connected = false;
    notifyStatus();
  });
}

/** Giris yapilinca / oturum yenilenince cagrilir. Baglanti varsa kimlik
 * hemen bildirilir; yoksa baglanti kurulunca kendiliginden bildirilir. */
export function setIdentityToken(token: string | null): void {
  start();
  accessToken = token;
  if (token && getSocket().connected) identify(false);
}

/** Baglanti durumu degistikce cagrilir. Donen fonksiyon dinlemeyi birakir. */
export function onConnectionStatus(listener: (connected: boolean) => void): () => void {
  start();
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

export function isConnected(): boolean {
  start();
  return connected;
}

/** Baglanti KOPUP geri geldiginde (kimlik yeniden bildirildikten sonra)
 * cagrilir - ilk baglantida cagrilmaz. */
export function onReconnected(listener: () => void): () => void {
  start();
  reconnectListeners.add(listener);
  return () => {
    reconnectListeners.delete(listener);
  };
}

/** Sunucu "bu hesap uzaklastirildi" dediginde cagrilir. */
export function onAccountBanned(listener: () => void): () => void {
  bannedListeners.add(listener);
  return () => {
    bannedListeners.delete(listener);
  };
}

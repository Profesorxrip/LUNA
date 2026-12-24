// Gelistirme sirasinda (Expo Go) sunucu adresini kendiliginden duzeltir.
//
// Sorun: mobile/.env icindeki EXPO_PUBLIC_SERVER_URL sabit bir ev agi
// adresi (orn. http://192.168.1.143:3000). Modem sunucuyu calistiran cihaza
// yeni adres verince uygulama eski adrese baglanmaya calisir ve "Baglanti
// koptu" yazisi hic gitmez.
//
// Cozum: uygulama zaten Expo'yu calistiran cihazdan yukleniyor; o cihazin
// GUNCEL adresi yukleme adresinde yazili. .env'deki adres bir ev agi adresi
// ise ve Expo'nun adresinden farkliysa, Expo'nun adresi kullanilir (kapi
// numarasi .env'deki gibi kalir). Yalnizca gelistirme modunda calisir;
// yayin surumunde ve gercek alan adlarinda hicbir sey degistirmez.

const LAN_IP = /^(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/;

function hostOf(url: string): string | null {
  const m = /^[a-z]+:\/\/([^/:]+)/i.exec(url);
  return m ? m[1] : null;
}

/** Saf mantik - test edilebilsin diye ayri. */
export function pickServerUrl(configured: string, devServerUrl: string | null, isDev: boolean): string {
  if (!isDev || !devServerUrl) return configured;
  const configuredHost = hostOf(configured);
  const devHost = hostOf(devServerUrl);
  if (!configuredHost || !devHost) return configured;
  if (!LAN_IP.test(configuredHost) || !LAN_IP.test(devHost)) return configured;
  if (configuredHost === devHost) return configured;
  return configured.replace(configuredHost, devHost);
}

/** Uygulamanin yuklendigi (Expo'nun calistigi) adres; bulunamazsa null. */
export function currentDevServerUrl(): string | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require("react-native/Libraries/Core/Devtools/getDevServer");
    const info = (mod.default || mod)();
    return info && info.bundleLoadedFromServer ? String(info.url) : null;
  } catch {
    return null;
  }
}

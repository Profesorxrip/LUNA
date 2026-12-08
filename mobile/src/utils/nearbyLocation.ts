import * as Location from "expo-location";
import { getSocket } from "../services/socket";

type Gps = { lat: number; lng: number };

// Sunucuya en son gonderilen konum - baglanti koparsa sunucu onu unutur
// (bkz. server index.ts "disconnect"), yeniden baglaninca tekrar gonderilir.
let lastSent: Gps | null = null;
let reconnectHooked = false;

function emitLocation(gps: Gps | null): Promise<void> {
  const socket = getSocket();
  return new Promise((resolve) => {
    socket.timeout(5000).emit("discover:location", gps ?? { lat: null, lng: null }, () => resolve());
  });
}

/** "Yakindakiler" (150 km) icin telefonun GPS konumunu sunucuya bildirir.
 * Konum SADECE sunucunun hafizasinda mesafe hesabinda kullanilir, kimseye
 * gosterilmez; yine de ~1 km'ye yuvarlanarak gonderilir.
 *
 * ask=false: izin onceden verilmediyse SORMAZ (Kesfet her acildiginda).
 * ask=true: izin yoksa ister (biri odasini "Yakindakiler" yapmak isteyince).
 * Konum alinabildiyse true dondurur. */
export async function shareNearbyLocation(ask: boolean): Promise<boolean> {
  const socket = getSocket();
  if (!reconnectHooked) {
    reconnectHooked = true;
    socket.on("connect", () => {
      if (lastSent) socket.emit("discover:location", lastSent);
    });
  }
  try {
    let perm = await Location.getForegroundPermissionsAsync();
    if (!perm.granted && ask && perm.canAskAgain) perm = await Location.requestForegroundPermissionsAsync();
    const servicesOn = perm.granted && (await Location.hasServicesEnabledAsync());
    if (!servicesOn) {
      // Konum kapatildiysa sunucudaki eski konum da silinsin - yoksa
      // "Yakindakiler"de gorunmeye devam ederdi.
      if (lastSent) {
        lastSent = null;
        await emitLocation(null);
      }
      return false;
    }
    const pos =
      (await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 })) ??
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    if (!pos) return false;
    const round = (n: number) => Math.round(n * 100) / 100;
    lastSent = { lat: round(pos.coords.latitude), lng: round(pos.coords.longitude) };
    await emitLocation(lastSent);
    return true;
  } catch {
    return false;
  }
}

import { Platform } from "react-native";
import { isRunningInExpoGo } from "expo";
import { getSocket } from "./socket";

/** Push bildirim izni ister, bir Expo push token'i alir ve sunucuya
 * kaydeder (roadmap AŞAMA 9). Gercek bir cihaz + EAS projesi (app.json
 * icinde extra.eas.projectId) gerektirir. Expo Go SDK 53+ Android'de push
 * bildirimlerini tamamen kaldirdi - expo-notifications bunu bir
 * try/catch'in YAKALAYAMAYACAGI sekilde (senkron require'in disinda,
 * TokenEmitter'in kendi kurulumu sirasinda) firlatiyor, bu yuzden modulu
 * hic require ETMEDEN once Expo Go olup olmadigini kontrol ediyoruz - oyle
 * ise push kaydini en basta, sessizce atliyoruz. */
// Bu telefonun sunucuya kaydedilen son push token'i - cikis yaparken
// silinir ki cikis yapilan hesabin bildirimleri bu telefona gelmeye devam
// etmesin (bkz. unregisterPushTokenForSignOut).
let lastPushToken: string | null = null;

/** Cikis yapmadan ONCE cagrilir: bu telefonun push token'ini sunucudan
 * siler. Sunucu cevap vermese bile en fazla 3 sn bekler, cikisi engellemez. */
export async function unregisterPushTokenForSignOut(): Promise<void> {
  let token = lastPushToken;
  if (!token && Platform.OS !== "web" && !(Platform.OS === "android" && isRunningInExpoGo())) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const Notifications = require("expo-notifications");
      const { status } = await Notifications.getPermissionsAsync();
      if (status === "granted") token = (await Notifications.getExpoPushTokenAsync()).data;
    } catch {
      // token alinamadi - silinecek bir sey yok
    }
  }
  if (!token) return;
  const socket = getSocket();
  if (!socket.connected) return;
  await new Promise<void>((resolve) => {
    socket.timeout(3000).emit("push:unregisterToken", { token }, () => resolve());
  });
  lastPushToken = null;
}

export async function registerForPushNotifications(): Promise<void> {
  if (Platform.OS === "android" && isRunningInExpoGo()) {
    console.log("Push bildirimleri Expo Go'da (Android, SDK 53+) desteklenmiyor - development build gerekiyor.");
    return;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Notifications = require("expo-notifications");
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Device = require("expo-device");

    if (!Device.isDevice) {
      console.log("Push bildirimleri sadece gercek cihazda calisir (emulator/web'de atlanir).");
      return;
    }

    const { status: existing } = await Notifications.getPermissionsAsync();
    let status = existing;
    if (status !== "granted") {
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    if (status !== "granted") {
      console.log("Push bildirim izni verilmedi.");
      return;
    }

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "default",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    // extra.eas.projectId app.json'da henuz tanimli degil - EAS build
    // kurulunca eklenmeli, o zamana kadar bu adim hata verip sessizce
    // durur (asagidaki catch).
    const tokenResponse = await Notifications.getExpoPushTokenAsync();
    const token = tokenResponse.data;
    const platform = Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web";

    lastPushToken = token;
    getSocket().emit("push:registerToken", { token, platform }, (res: any) => {
      if (!res?.ok) console.log("Push token sunucuya kaydedilemedi.");
    });
  } catch (err) {
    console.log("Push bildirim kaydi atlandi (Expo Go'da desteklenmiyor olabilir):", (err as Error).message);
  }
}

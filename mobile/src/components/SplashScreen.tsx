import { Image, View } from "react-native";

/** App.tsx'te oturum kontrol edilirken (checkingSession) gosterilen acilis
 * ekrani: uygulamanin KENDI arka planinin (AppBackground, App.tsx'te bunun
 * arkasina konur) ustunde, ortada LUNA logosu.
 *
 * Telefonun kendi acilis ekrani (app.json expo-splash-screen) yalnizca DUZ
 * tek renk cizebiliyor; o yuzden bu ekran cizilir cizilmez o kaldirilir
 * (bkz. onReady) ve yerini ayni logoyla bu ekran alir - logo yerinde durur,
 * arkasi uygulamanin arka planina doner. Olculer bilerek sabit (ekran
 * olcegiyle carpilmaz): telefonun kendi ekranindaki logoyla ayni boyda. */
export default function SplashScreen({ onReady }: { onReady?: () => void }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }} onLayout={onReady}>
      <Image
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        source={require("../../assets/splash-logo.png")}
        style={{ width: 240, height: 240 }}
        resizeMode="contain"
        fadeDuration={0}
      />
    </View>
  );
}

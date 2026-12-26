import { Dimensions, Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Defs, G, RadialGradient, Rect, Stop } from "react-native-svg";

/** Uygulamanin PAYLASILAN arka plani - koyu lacivertten neredeyse siyaha
 * gecen bir degrade (arkaplan denemesindeki "Mavi A" secenegi). App.tsx'te
 * tum navigasyonun ARKASINA sabit, tek bir katman olarak konur - gecis
 * sirasinda beyaz/bos bir an gorunmesin diye (eskiden her ekran KENDI opak
 * arka planini ciziyordu, simdi ekranlarin kok kapsayicilari seffaf ve bu
 * TEK katman her yerden gorunuyor, bkz. RootNavigator.tsx contentStyle). */
// 9 durakli, pürüzsüz bir egriden (quadratic Bezier - orta renk #070d16
// bir KONTROL noktasi, sart tam ortadan GECMESI gereken bir durak degil)
// ornekleniyor - 3 duraklı ilk halinde segmentler arasi egim farki goze
// hafif bir kirilma gibi carpiyordu.
const GRADIENT_COLORS = [
  "#122238",
  "#0f1d30",
  "#0d1828",
  "#0b1422",
  "#09111c",
  "#070e17",
  "#060b12",
  "#05090f",
  "#04070c",
] as const;
const GRADIENT_LOCATIONS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1] as const;

// "Ustten isik" (kullanicinin sectigi G3 taslagi): AYNI 9 renk, ama isik
// ekranin ust ortasindan yayilir, kenarlara ve alta dogru koyulasir.
// Yayilma bir elips: genisligin 1.2 kati, yuksekligin 0.75'i. Elipsin
// disinda kalan yer son (en koyu) renkle dolar.
// Elips, degradenin kendi donusumuyle (gradientTransform) DEGIL, cizimin
// yapildigi katmanin olceklenmesiyle elde edilir: degrade duz bir daire
// (merkez 0,0 - yaricap 1), katman ise ust ortaya tasinip yatayda 1.2 x
// genislik, dikeyde 0.75 x yukseklik kadar buyutulur. gradientTransform
// Android'de web'dekinden farkli yorumlanip isigi yanlis yere koyuyordu.
export default function AppBackground() {
  const win = useWindowDimensions();
  // Bildirim cubugunun arkasi da dolsun diye ekranin TAM boyu kullanilir.
  const screen = Dimensions.get("screen");
  const width = Math.max(win.width, 1);
  const height = Math.max(win.height, Platform.OS === "web" ? 0 : screen.height, 1);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: GRADIENT_COLORS[GRADIENT_COLORS.length - 1] }]}>
      <Svg width={width} height={height}>
        <Defs>
          <RadialGradient id="lunaAppBg" cx={0} cy={0} r={1} fx={0} fy={0} gradientUnits="userSpaceOnUse">
            {GRADIENT_COLORS.map((color, i) => (
              <Stop key={i} offset={GRADIENT_LOCATIONS[i]} stopColor={color} />
            ))}
          </RadialGradient>
        </Defs>
        <G transform={`translate(${width / 2} 0) scale(${width * 1.2} ${height * 0.75})`}>
          {/* Olceklenmis katmanda TUM ekrani kaplayan dikdortgen. */}
          <Rect x={-0.5 / 1.2} y={0} width={1 / 1.2} height={1 / 0.75} fill="url(#lunaAppBg)" />
        </G>
      </Svg>
    </View>
  );
}

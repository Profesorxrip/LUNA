import { Image, StyleSheet, View, ViewStyle, StyleProp } from "react-native";
import { s as scalePx } from "../utils/screenScale";

const ASPECT = 131 / 280;
// Yildizsiz kopya (assets/lavin-icon-mark-nostars.png) - ust kismi (yildizlar)
// kirpildigi icin daha basik; sadece "LUNA" yazisi kaliyor.
const NO_STARS_ASPECT = 495 / 1815;
const MARK = require("../../assets/lavin-icon-mark.png");
const MARK_NO_STARS = require("../../assets/lavin-icon-mark-nostars.png");

// LoginScreen.tsx'teki EDGE_SHADOW_OFFSETS ile AYNI teknik: logonun
// etrafini saran, her yone kucuk mesafede kaydirilmis sonuk kopyalar
// gercek blur olmadan yumusak bir kenar golgesi/hale olusturur.
const EDGE_SHADOW_OFFSETS: [number, number][] = [
  [0, -3],
  [0, 3],
  [-3, 0],
  [3, 0],
  [-2, -2],
  [2, -2],
  [-2, 2],
  [2, 2],
];

interface Props {
  width?: number;
  style?: StyleProp<ViewStyle>;
  /** Logonun rengi (varsayilan beyaz) - orn. RoomCover'daki lacivert kapakta koyu mavi */
  color?: string;
  /** true ise logonun ustundeki yildizlar olmadan, sadece "LUNA" yazisi */
  noStars?: boolean;
}

/** LUNA logosu (beyaz siluet + yumusak kenar golgesi) - LoginScreen ve
 * SplashScreen arasinda PAYLASILAN tek kaynak, ikisi de birebir ayni
 * gorunsun diye (bkz. LoginScreen.tsx'teki eski logoWrap/logoMark/
 * logoShadow - buraya tasindi). */
export default function LunaLogo({ width = 280, style, color, noStars }: Props) {
  const height = width * (noStars ? NO_STARS_ASPECT : ASPECT);
  const source = noStars ? MARK_NO_STARS : MARK;
  const wrapWidth = width + 6;
  const wrapHeight = height + 6;
  return (
    <View style={[{ width: wrapWidth, height: wrapHeight }, style]}>
      {EDGE_SHADOW_OFFSETS.map(([dx, dy], i) => (
        <Image
          key={i}
          source={source}
          style={[styles.logoMark, styles.logoShadow, { width, height, top: scalePx(3) + dy, left: scalePx(3) + dx }]}
          resizeMode="contain"
        />
      ))}
      <Image
        source={source}
        style={[styles.logoMark, { width, height }, color ? { tintColor: color } : null]}
        resizeMode="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  logoMark: { position: "absolute", top: 3, left: 3, tintColor: "#FFFFFF" },
  logoShadow: { tintColor: "#030508", opacity: 0.14 },
});

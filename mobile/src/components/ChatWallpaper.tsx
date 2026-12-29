import { memo } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Defs, G, Path, Pattern, Rect } from "react-native-svg";

/** Sohbet duvar kagidi - WhatsApp/Telegram'daki gibi, mesajlarin VE mesaj
 * yazma kutusunun ARKASINDA tekrar eden ince cizgili kucuk sekiller (ay,
 * yildiz, patlamis misir, oynat tusu, kalp, nota, konusma balonu, film
 * seridi, takimyildiz, dolunay...). Bilerek COK silik (bkz. OPACITY) - mesaj okumayi
 * zorlastirmamali, sadece bos alana doku katmali. Dokunmalari yutmaz
 * (pointerEvents none). Oda, grup ve kisi sohbetinde AYNI.
 *
 * Kullanici: "cizgiler cok buyuk ve aralarinda cok fazla mesafe var" ->
 * sekiller SIK ve tum desen SCALE ile kucuk. Sonra: "satirlar cok oruntulu
 * ilerliyor, biraz daha karmasik olmali" -> sekiller ARTIK satir/sutuna
 * dizili DEGIL: buyuk bir karoya (TILE) rastgele serpistirildi (birbirine
 * degmeyecek asgari mesafeyle), boyutlari ve egimleri de rastgele. Karonun
 * kenarina tasan sekil karsi kenarda da cizilir ki tekrar ederken kesik
 * gorunmesin. Koordinatlar bir kerelik uretilip buraya SABIT yazildi.
 * Kullanici: "WhatsApp'taki gibi ayni desenin hem buyugu hem kucugu olsun"
 * -> her sekil BUYUK, ORTA ve KUCUK boyda ayri ayri serpistirildi; cizgi
 * kalinligi boyuttan bagimsiz ayni kalsin diye her sekle kendi
 * strokeWidth'i (1.7 / olcek) verildi. "top": basligin ALTINDAN
 * baslatmak icin (DM/grup ekrani kokune konuyor, baslik deseni almasin). */
const TILE = 400;
const SCALE = 0.72;
const STROKE = "#FFFFFF";
const OPACITY = 0.06;

function ChatWallpaper({ top = 0 }: { top?: number }) {
  // Desen HER ZAMAN pencere boyutunda cizilir, kap (overflow:hidden) kirpar.
  // "%100" boyutlu Svg telefonda kap sonradan buyuyunce (orn. video
  // gizlenince) yeniden cizilmiyor, alt kisim desensiz kaliyordu.
  const win = useWindowDimensions();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { top, overflow: "hidden" }]}>
      <Svg width={win.width} height={win.height}>
        <Defs>
          <Pattern
            id="lunaDoodles"
            x="0"
            y="0"
            width={TILE}
            height={TILE}
            patternUnits="userSpaceOnUse"
            patternTransform={`scale(${SCALE})`}
          >
            <G
              fill="none"
              stroke={STROKE}
              strokeOpacity={OPACITY}
              strokeWidth={1.7}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <G transform="translate(223.9 369.7) rotate(5) scale(1.41)" strokeWidth={1.20}>
                <Circle cx="0" cy="0" r="12" />
                <Circle cx="-4" cy="-3" r="2.6" />
                <Circle cx="4" cy="3" r="3.4" />
                <Circle cx="3" cy="-6" r="1.6" />
              </G>
              <G transform="translate(181.2 295.6) rotate(7) scale(1.48)" strokeWidth={1.15}>
                <Path d="M-9.2 -2.4L-7.8 -1.6M-2.1 -1.3L-0.9 -1.7M3.4 -0.1L4.6 2.1M8.9 6.3L10.1 6.7M3.1 -6.0L3.9 -8.0" />
                <Circle cx="-12" cy="-4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-5" cy="0" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="2" cy="-3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="6" cy="5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="13" cy="8" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="5" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(332.7 25.3) rotate(-22) scale(1.53)" strokeWidth={1.11}>
                <Path d="M-13 -7h26v4a3 3 0 0 0 0 6v4h-26v-4a3 3 0 0 0 0 -6z" />
                <Path d="M4 -7v14" />
              </G>
              <G transform="translate(332.7 425.3) rotate(-22) scale(1.53)" strokeWidth={1.11}>
                <Path d="M-13 -7h26v4a3 3 0 0 0 0 6v4h-26v-4a3 3 0 0 0 0 -6z" />
                <Path d="M4 -7v14" />
              </G>
              <G transform="translate(239.8 311.2) rotate(-8) scale(1.52)" strokeWidth={1.12}>
                <Rect x="-13" y="-7" width="26" height="18" rx="3" />
                <Path d="M-6 -14l6 7l6 -7" />
              </G>
              <G transform="translate(78.1 93.5) rotate(-10) scale(1.45)" strokeWidth={1.17}>
                <Path d="M0 11c-8 -6 -12 -10 -12 -15a6.5 6.5 0 0 1 12 -4a6.5 6.5 0 0 1 12 4c0 5 -4 9 -12 15z" />
              </G>
              <G transform="translate(34.0 261.9) rotate(-4) scale(1.31)" strokeWidth={1.30}>
                <Path d="M0 -12l3 9l9 3l-9 3l-3 9l-3 -9l-9 -3l9 -3z" />
              </G>
              <G transform="translate(303.2 205.2) rotate(-23) scale(1.54)" strokeWidth={1.11}>
                <Path d="M3 -12a12 12 0 1 0 9 17a10 10 0 0 1 -9 -17z" />
              </G>
              <G transform="translate(43.2 43.1) rotate(-10) scale(1.44)" strokeWidth={1.18}>
                <Path d="M-8 8a6 6 0 0 1 -1 -12a8 8 0 0 1 15 -1a6 6 0 0 1 3 13z" />
              </G>
              <G transform="translate(124.5 6.1) rotate(-4) scale(1.43)" strokeWidth={1.19}>
                <Path d="M-11 -3l4 15h14l4 -15z" />
                <Path d="M-4 -2l2 13M4 -2l-2 13" />
                <Path d="M-10 -4a4 4 0 0 1 6 -4a5 5 0 0 1 8 0a4 4 0 0 1 6 4" />
              </G>
              <G transform="translate(124.5 406.1) rotate(-4) scale(1.43)" strokeWidth={1.19}>
                <Path d="M-11 -3l4 15h14l4 -15z" />
                <Path d="M-4 -2l2 13M4 -2l-2 13" />
                <Path d="M-10 -4a4 4 0 0 1 6 -4a5 5 0 0 1 8 0a4 4 0 0 1 6 4" />
              </G>
              <G transform="translate(186.0 194.7) rotate(9) scale(1.30)" strokeWidth={1.30}>
                <Circle cx="0" cy="0" r="12" />
                <Path d="M-4 -6v12l10 -6z" />
              </G>
              <G transform="translate(396.0 0.2) rotate(17) scale(1.40)" strokeWidth={1.22}>
                <Path d="M-7.9 -9.7L-5.1 -10.3M0.7 -9.4L5.3 -6.6M8.6 -1.9L9.4 2.9M-2.7 8.2L-6.3 5.8M-9.5 0.8L-10.5 -5.8" />
                <Circle cx="-11" cy="-9" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-2" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="8" cy="-5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="10" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="0" cy="10" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-9" cy="4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(396.0 400.2) rotate(17) scale(1.40)" strokeWidth={1.22}>
                <Path d="M-7.9 -9.7L-5.1 -10.3M0.7 -9.4L5.3 -6.6M8.6 -1.9L9.4 2.9M-2.7 8.2L-6.3 5.8M-9.5 0.8L-10.5 -5.8" />
                <Circle cx="-11" cy="-9" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-2" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="8" cy="-5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="10" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="0" cy="10" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-9" cy="4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(-4.0 0.2) rotate(17) scale(1.40)" strokeWidth={1.22}>
                <Path d="M-7.9 -9.7L-5.1 -10.3M0.7 -9.4L5.3 -6.6M8.6 -1.9L9.4 2.9M-2.7 8.2L-6.3 5.8M-9.5 0.8L-10.5 -5.8" />
                <Circle cx="-11" cy="-9" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-2" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="8" cy="-5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="10" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="0" cy="10" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-9" cy="4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(-4.0 400.2) rotate(17) scale(1.40)" strokeWidth={1.22}>
                <Path d="M-7.9 -9.7L-5.1 -10.3M0.7 -9.4L5.3 -6.6M8.6 -1.9L9.4 2.9M-2.7 8.2L-6.3 5.8M-9.5 0.8L-10.5 -5.8" />
                <Circle cx="-11" cy="-9" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-2" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="8" cy="-5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="10" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="0" cy="10" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-9" cy="4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(74.9 398.3) rotate(5) scale(1.32)" strokeWidth={1.29}>
                <Path d="M-10.9 3.6L-8.1 0.4M-3.4 -0.1L-1.6 1.1M2.8 0.3L5.2 -3.3M9.8 -7.6L12.2 -8.9" />
                <Circle cx="-13" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-6" cy="-2" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="1" cy="3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="7" cy="-6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="15" cy="-10.5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(74.9 -1.7) rotate(5) scale(1.32)" strokeWidth={1.29}>
                <Path d="M-10.9 3.6L-8.1 0.4M-3.4 -0.1L-1.6 1.1M2.8 0.3L5.2 -3.3M9.8 -7.6L12.2 -8.9" />
                <Circle cx="-13" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-6" cy="-2" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="1" cy="3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="7" cy="-6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="15" cy="-10.5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(254.6 6.2) rotate(-6) scale(1.43)" strokeWidth={1.19}>
                <Path d="M-9 4a9 11 0 0 1 18 0" />
                <Path d="M-9 3v10a5 5 0 0 1 0 -10zM9 3v10a5 5 0 0 0 0 -10z" />
              </G>
              <G transform="translate(254.6 406.2) rotate(-6) scale(1.43)" strokeWidth={1.19}>
                <Path d="M-9 4a9 11 0 0 1 18 0" />
                <Path d="M-9 3v10a5 5 0 0 1 0 -10zM9 3v10a5 5 0 0 0 0 -10z" />
              </G>
              <G transform="translate(54.3 154.4) rotate(6) scale(1.56)" strokeWidth={1.09}>
                <Path d="M-8 -6h16l-2 18h-12z" />
                <Path d="M-10 -6h20M2 -6l3 -8h5" />
              </G>
              <G transform="translate(91.4 244.2) rotate(11) scale(1.47)" strokeWidth={1.16}>
                <Path d="M-3 8v-18l13 -3v18" />
                <Circle cx="-7" cy="8" r="4" />
                <Circle cx="6" cy="5" r="4" />
              </G>
              <G transform="translate(251.6 221.6) rotate(9) scale(1.34)" strokeWidth={1.27}>
                <Rect x="-13" y="-10" width="26" height="20" />
                <Path d="M-7 -10v20M7 -10v20M-13 -3h6M-13 4h6M7 -3h6M7 4h6" />
              </G>
              <G transform="translate(193.0 31.4) rotate(24) scale(1.02)" strokeWidth={1.67}>
                <Path d="M-9 4a9 11 0 0 1 18 0" />
                <Path d="M-9 3v10a5 5 0 0 1 0 -10zM9 3v10a5 5 0 0 0 0 -10z" />
              </G>
              <G transform="translate(366.0 299.6) rotate(-24) scale(1.04)" strokeWidth={1.63}>
                <Path d="M-8 8a6 6 0 0 1 -1 -12a8 8 0 0 1 15 -1a6 6 0 0 1 3 13z" />
              </G>
              <G transform="translate(143.0 124.7) rotate(-26) scale(1.02)" strokeWidth={1.66}>
                <Circle cx="0" cy="0" r="12" />
                <Circle cx="-4" cy="-3" r="2.6" />
                <Circle cx="4" cy="3" r="3.4" />
                <Circle cx="3" cy="-6" r="1.6" />
              </G>
              <G transform="translate(294.9 51.8) rotate(26) scale(1.20)" strokeWidth={1.42}>
                <Circle cx="0" cy="0" r="12" />
                <Path d="M-4 -6v12l10 -6z" />
              </G>
              <G transform="translate(342.9 377.7) rotate(-26) scale(1.21)" strokeWidth={1.40}>
                <Path d="M-13 -7h26v4a3 3 0 0 0 0 6v4h-26v-4a3 3 0 0 0 0 -6z" />
                <Path d="M4 -7v14" />
              </G>
              <G transform="translate(45.2 312.0) rotate(9) scale(1.47)" strokeWidth={1.15}>
                <Path d="M-3 8v-18l13 -3v18" />
                <Circle cx="-7" cy="8" r="4" />
                <Circle cx="6" cy="5" r="4" />
              </G>
              <G transform="translate(358.6 147.2) rotate(-20) scale(1.00)" strokeWidth={1.70}>
                <Path d="M0 11c-8 -6 -12 -10 -12 -15a6.5 6.5 0 0 1 12 -4a6.5 6.5 0 0 1 12 4c0 5 -4 9 -12 15z" />
              </G>
              <G transform="translate(372.1 199.3) rotate(-14) scale(1.00)" strokeWidth={1.69}>
                <Path d="M-8 -6h16l-2 18h-12z" />
                <Path d="M-10 -6h20M2 -6l3 -8h5" />
              </G>
              <G transform="translate(336.8 249.9) rotate(-10) scale(1.04)" strokeWidth={1.63}>
                <Path d="M-11 -3l4 15h14l4 -15z" />
                <Path d="M-4 -2l2 13M4 -2l-2 13" />
                <Path d="M-10 -4a4 4 0 0 1 6 -4a5 5 0 0 1 8 0a4 4 0 0 1 6 4" />
              </G>
              <G transform="translate(225.6 256.4) rotate(-5) scale(1.07)" strokeWidth={1.58}>
                <Rect x="-13" y="-7" width="26" height="18" rx="3" />
                <Path d="M-6 -14l6 7l6 -7" />
              </G>
              <G transform="translate(307.7 106.6) rotate(16) scale(1.05)" strokeWidth={1.62}>
                <Path d="M-9.2 -2.4L-7.8 -1.6M-2.1 -1.3L-0.9 -1.7M3.4 -0.1L4.6 2.1M8.9 6.3L10.1 6.7M3.1 -6.0L3.9 -8.0" />
                <Circle cx="-12" cy="-4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-5" cy="0" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="2" cy="-3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="6" cy="5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="13" cy="8" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="5" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(393.6 46.1) rotate(-22) scale(1.11)" strokeWidth={1.53}>
                <Path d="M-7.9 -9.7L-5.1 -10.3M0.7 -9.4L5.3 -6.6M8.6 -1.9L9.4 2.9M-2.7 8.2L-6.3 5.8M-9.5 0.8L-10.5 -5.8" />
                <Circle cx="-11" cy="-9" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-2" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="8" cy="-5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="10" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="0" cy="10" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-9" cy="4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(-6.4 46.1) rotate(-22) scale(1.11)" strokeWidth={1.53}>
                <Path d="M-7.9 -9.7L-5.1 -10.3M0.7 -9.4L5.3 -6.6M8.6 -1.9L9.4 2.9M-2.7 8.2L-6.3 5.8M-9.5 0.8L-10.5 -5.8" />
                <Circle cx="-11" cy="-9" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-2" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="8" cy="-5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="10" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="0" cy="10" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-9" cy="4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(256.0 147.5) rotate(-24) scale(1.10)" strokeWidth={1.54}>
                <Path d="M0 -12l3 9l9 3l-9 3l-3 9l-3 -9l-9 -3l9 -3z" />
              </G>
              <G transform="translate(90.6 311.4) rotate(2) scale(1.07)" strokeWidth={1.58}>
                <Rect x="-13" y="-10" width="26" height="20" />
                <Path d="M-7 -10v20M7 -10v20M-13 -3h6M-13 4h6M7 -3h6M7 4h6" />
              </G>
              <G transform="translate(164.2 357.1) rotate(-6) scale(0.97)" strokeWidth={1.75}>
                <Path d="M-10.9 3.6L-8.1 0.4M-3.4 -0.1L-1.6 1.1M2.8 0.3L5.2 -3.3M9.8 -7.6L12.2 -8.9" />
                <Circle cx="-13" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-6" cy="-2" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="1" cy="3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="7" cy="-6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="15" cy="-10.5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(78.8 354.9) rotate(-28) scale(1.22)" strokeWidth={1.40}>
                <Path d="M3 -12a12 12 0 1 0 9 17a10 10 0 0 1 -9 -17z" />
              </G>
              <G transform="translate(156.1 35.1) rotate(24) scale(0.95)" strokeWidth={1.79}>
                <Rect x="-13" y="-7" width="26" height="18" rx="3" />
                <Path d="M-6 -14l6 7l6 -7" />
              </G>
              <G transform="translate(217.9 109.2) rotate(0) scale(0.94)" strokeWidth={1.80}>
                <Path d="M-13 -7h26v4a3 3 0 0 0 0 6v4h-26v-4a3 3 0 0 0 0 -6z" />
                <Path d="M4 -7v14" />
              </G>
              <G transform="translate(139.0 72.5) rotate(6) scale(1.03)" strokeWidth={1.66}>
                <Path d="M-10.9 3.6L-8.1 0.4M-3.4 -0.1L-1.6 1.1M2.8 0.3L5.2 -3.3M9.8 -7.6L12.2 -8.9" />
                <Circle cx="-13" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-6" cy="-2" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="1" cy="3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="7" cy="-6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="15" cy="-10.5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(38.7 355.6) rotate(-21) scale(0.94)" strokeWidth={1.81}>
                <Rect x="-13" y="-10" width="26" height="20" />
                <Path d="M-7 -10v20M7 -10v20M-13 -3h6M-13 4h6M7 -3h6M7 4h6" />
              </G>
              <G transform="translate(192.5 75.8) rotate(-22) scale(1.28)" strokeWidth={1.33}>
                <Path d="M-3 8v-18l13 -3v18" />
                <Circle cx="-7" cy="8" r="4" />
                <Circle cx="6" cy="5" r="4" />
              </G>
              <G transform="translate(231.9 53.8) rotate(10) scale(1.07)" strokeWidth={1.59}>
                <Circle cx="0" cy="0" r="12" />
                <Path d="M-4 -6v12l10 -6z" />
              </G>
              <G transform="translate(111.8 46.5) rotate(14) scale(1.05)" strokeWidth={1.62}>
                <Path d="M3 -12a12 12 0 1 0 9 17a10 10 0 0 1 -9 -17z" />
              </G>
              <G transform="translate(215.5 147.9) rotate(-4) scale(0.97)" strokeWidth={1.75}>
                <Circle cx="0" cy="0" r="12" />
                <Circle cx="-4" cy="-3" r="2.6" />
                <Circle cx="4" cy="3" r="3.4" />
                <Circle cx="3" cy="-6" r="1.6" />
              </G>
              <G transform="translate(30.7 205.9) rotate(0) scale(0.99)" strokeWidth={1.72}>
                <Path d="M-9 4a9 11 0 0 1 18 0" />
                <Path d="M-9 3v10a5 5 0 0 1 0 -10zM9 3v10a5 5 0 0 0 0 -10z" />
              </G>
              <G transform="translate(110.3 136.3) rotate(2) scale(0.95)" strokeWidth={1.79}>
                <Path d="M-11 -3l4 15h14l4 -15z" />
                <Path d="M-4 -2l2 13M4 -2l-2 13" />
                <Path d="M-10 -4a4 4 0 0 1 6 -4a5 5 0 0 1 8 0a4 4 0 0 1 6 4" />
              </G>
              <G transform="translate(384.0 98.1) rotate(12) scale(0.93)" strokeWidth={1.83}>
                <Path d="M0 11c-8 -6 -12 -10 -12 -15a6.5 6.5 0 0 1 12 -4a6.5 6.5 0 0 1 12 4c0 5 -4 9 -12 15z" />
              </G>
              <G transform="translate(-16.0 98.1) rotate(12) scale(0.93)" strokeWidth={1.83}>
                <Path d="M0 11c-8 -6 -12 -10 -12 -15a6.5 6.5 0 0 1 12 -4a6.5 6.5 0 0 1 12 4c0 5 -4 9 -12 15z" />
              </G>
              <G transform="translate(297.5 326.1) rotate(-20) scale(1.09)" strokeWidth={1.56}>
                <Path d="M0 -12l3 9l9 3l-9 3l-3 9l-3 -9l-9 -3l9 -3z" />
              </G>
              <G transform="translate(123.4 202.9) rotate(19) scale(1.00)" strokeWidth={1.70}>
                <Path d="M-8 8a6 6 0 0 1 -1 -12a8 8 0 0 1 15 -1a6 6 0 0 1 3 13z" />
              </G>
              <G transform="translate(15.2 89.0) rotate(-12) scale(0.91)" strokeWidth={1.88}>
                <Path d="M-9.2 -2.4L-7.8 -1.6M-2.1 -1.3L-0.9 -1.7M3.4 -0.1L4.6 2.1M8.9 6.3L10.1 6.7M3.1 -6.0L3.9 -8.0" />
                <Circle cx="-12" cy="-4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-5" cy="0" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="2" cy="-3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="6" cy="5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="13" cy="8" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="5" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(415.2 89.0) rotate(-12) scale(0.91)" strokeWidth={1.88}>
                <Path d="M-9.2 -2.4L-7.8 -1.6M-2.1 -1.3L-0.9 -1.7M3.4 -0.1L4.6 2.1M8.9 6.3L10.1 6.7M3.1 -6.0L3.9 -8.0" />
                <Circle cx="-12" cy="-4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-5" cy="0" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="2" cy="-3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="6" cy="5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="13" cy="8" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="5" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(330.5 73.5) rotate(9) scale(1.21)" strokeWidth={1.40}>
                <Path d="M-7.9 -9.7L-5.1 -10.3M0.7 -9.4L5.3 -6.6M8.6 -1.9L9.4 2.9M-2.7 8.2L-6.3 5.8M-9.5 0.8L-10.5 -5.8" />
                <Circle cx="-11" cy="-9" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-2" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="8" cy="-5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="10" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="0" cy="10" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-9" cy="4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(184.8 129.7) rotate(2) scale(1.02)" strokeWidth={1.67}>
                <Path d="M-8 -6h16l-2 18h-12z" />
                <Path d="M-10 -6h20M2 -6l3 -8h5" />
              </G>
              <G transform="translate(364.3 241.5) rotate(13) scale(0.56)" strokeWidth={3.06}>
                <Rect x="-13" y="-7" width="26" height="18" rx="3" />
                <Path d="M-6 -14l6 7l6 -7" />
              </G>
              <G transform="translate(127.0 159.8) rotate(28) scale(0.55)" strokeWidth={3.06}>
                <Path d="M-9.2 -2.4L-7.8 -1.6M-2.1 -1.3L-0.9 -1.7M3.4 -0.1L4.6 2.1M8.9 6.3L10.1 6.7M3.1 -6.0L3.9 -8.0" />
                <Circle cx="-12" cy="-4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-5" cy="0" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="2" cy="-3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="6" cy="5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="13" cy="8" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="5" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(217.7 227.0) rotate(30) scale(0.64)" strokeWidth={2.65}>
                <Path d="M-7.9 -9.7L-5.1 -10.3M0.7 -9.4L5.3 -6.6M8.6 -1.9L9.4 2.9M-2.7 8.2L-6.3 5.8M-9.5 0.8L-10.5 -5.8" />
                <Circle cx="-11" cy="-9" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-2" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="8" cy="-5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="10" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="0" cy="10" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-9" cy="4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(294.8 359.6) rotate(-27) scale(0.61)" strokeWidth={2.78}>
                <Path d="M-10.9 3.6L-8.1 0.4M-3.4 -0.1L-1.6 1.1M2.8 0.3L5.2 -3.3M9.8 -7.6L12.2 -8.9" />
                <Circle cx="-13" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-6" cy="-2" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="1" cy="3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="7" cy="-6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="15" cy="-10.5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(383.1 256.1) rotate(2) scale(0.71)" strokeWidth={2.38}>
                <Path d="M3 -12a12 12 0 1 0 9 17a10 10 0 0 1 -9 -17z" />
              </G>
              <G transform="translate(320.9 168.6) rotate(-5) scale(0.81)" strokeWidth={2.10}>
                <Rect x="-13" y="-10" width="26" height="20" />
                <Path d="M-7 -10v20M7 -10v20M-13 -3h6M-13 4h6M7 -3h6M7 4h6" />
              </G>
              <G transform="translate(296.5 396.4) rotate(-8) scale(0.76)" strokeWidth={2.23}>
                <Path d="M-3 8v-18l13 -3v18" />
                <Circle cx="-7" cy="8" r="4" />
                <Circle cx="6" cy="5" r="4" />
              </G>
              <G transform="translate(296.5 -3.6) rotate(-8) scale(0.76)" strokeWidth={2.23}>
                <Path d="M-3 8v-18l13 -3v18" />
                <Circle cx="-7" cy="8" r="4" />
                <Circle cx="6" cy="5" r="4" />
              </G>
              <G transform="translate(4.4 189.1) rotate(-8) scale(0.54)" strokeWidth={3.13}>
                <Path d="M0 -12l3 9l9 3l-9 3l-3 9l-3 -9l-9 -3l9 -3z" />
              </G>
              <G transform="translate(404.4 189.1) rotate(-8) scale(0.54)" strokeWidth={3.13}>
                <Path d="M0 -12l3 9l9 3l-9 3l-3 9l-3 -9l-9 -3l9 -3z" />
              </G>
              <G transform="translate(285.3 242.4) rotate(-22) scale(0.72)" strokeWidth={2.36}>
                <Path d="M0 11c-8 -6 -12 -10 -12 -15a6.5 6.5 0 0 1 12 -4a6.5 6.5 0 0 1 12 4c0 5 -4 9 -12 15z" />
              </G>
              <G transform="translate(338.5 328.8) rotate(-27) scale(0.68)" strokeWidth={2.50}>
                <Path d="M-13 -7h26v4a3 3 0 0 0 0 6v4h-26v-4a3 3 0 0 0 0 -6z" />
                <Path d="M4 -7v14" />
              </G>
              <G transform="translate(187.5 382.2) rotate(6) scale(0.62)" strokeWidth={2.75}>
                <Path d="M-11 -3l4 15h14l4 -15z" />
                <Path d="M-4 -2l2 13M4 -2l-2 13" />
                <Path d="M-10 -4a4 4 0 0 1 6 -4a5 5 0 0 1 8 0a4 4 0 0 1 6 4" />
              </G>
              <G transform="translate(121.4 315.7) rotate(-5) scale(0.67)" strokeWidth={2.54}>
                <Path d="M-8 -6h16l-2 18h-12z" />
                <Path d="M-10 -6h20M2 -6l3 -8h5" />
              </G>
              <G transform="translate(332.8 124.6) rotate(-12) scale(0.66)" strokeWidth={2.59}>
                <Path d="M-8 8a6 6 0 0 1 -1 -12a8 8 0 0 1 15 -1a6 6 0 0 1 3 13z" />
              </G>
              <G transform="translate(143.9 274.8) rotate(-25) scale(0.67)" strokeWidth={2.55}>
                <Circle cx="0" cy="0" r="12" />
                <Path d="M-4 -6v12l10 -6z" />
              </G>
              <G transform="translate(183.2 4.2) rotate(31) scale(0.60)" strokeWidth={2.83}>
                <Path d="M-9 4a9 11 0 0 1 18 0" />
                <Path d="M-9 3v10a5 5 0 0 1 0 -10zM9 3v10a5 5 0 0 0 0 -10z" />
              </G>
              <G transform="translate(183.2 404.2) rotate(31) scale(0.60)" strokeWidth={2.83}>
                <Path d="M-9 4a9 11 0 0 1 18 0" />
                <Path d="M-9 3v10a5 5 0 0 1 0 -10zM9 3v10a5 5 0 0 0 0 -10z" />
              </G>
              <G transform="translate(150.4 215.9) rotate(-13) scale(0.66)" strokeWidth={2.56}>
                <Circle cx="0" cy="0" r="12" />
                <Circle cx="-4" cy="-3" r="2.6" />
                <Circle cx="4" cy="3" r="3.4" />
                <Circle cx="3" cy="-6" r="1.6" />
              </G>
              <G transform="translate(7.4 132.4) rotate(3) scale(0.68)" strokeWidth={2.49}>
                <Path d="M-11 -3l4 15h14l4 -15z" />
                <Path d="M-4 -2l2 13M4 -2l-2 13" />
                <Path d="M-10 -4a4 4 0 0 1 6 -4a5 5 0 0 1 8 0a4 4 0 0 1 6 4" />
              </G>
              <G transform="translate(407.4 132.4) rotate(3) scale(0.68)" strokeWidth={2.49}>
                <Path d="M-11 -3l4 15h14l4 -15z" />
                <Path d="M-4 -2l2 13M4 -2l-2 13" />
                <Path d="M-10 -4a4 4 0 0 1 6 -4a5 5 0 0 1 8 0a4 4 0 0 1 6 4" />
              </G>
              <G transform="translate(250.8 79.2) rotate(-27) scale(0.67)" strokeWidth={2.54}>
                <Path d="M-3 8v-18l13 -3v18" />
                <Circle cx="-7" cy="8" r="4" />
                <Circle cx="6" cy="5" r="4" />
              </G>
              <G transform="translate(396.9 327.0) rotate(6) scale(0.83)" strokeWidth={2.04}>
                <Path d="M-8 8a6 6 0 0 1 -1 -12a8 8 0 0 1 15 -1a6 6 0 0 1 3 13z" />
              </G>
              <G transform="translate(-3.1 327.0) rotate(6) scale(0.83)" strokeWidth={2.04}>
                <Path d="M-8 8a6 6 0 0 1 -1 -12a8 8 0 0 1 15 -1a6 6 0 0 1 3 13z" />
              </G>
              <G transform="translate(79.8 187.2) rotate(-23) scale(0.59)" strokeWidth={2.89}>
                <Path d="M-9.2 -2.4L-7.8 -1.6M-2.1 -1.3L-0.9 -1.7M3.4 -0.1L4.6 2.1M8.9 6.3L10.1 6.7M3.1 -6.0L3.9 -8.0" />
                <Circle cx="-12" cy="-4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-5" cy="0" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="2" cy="-3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="6" cy="5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="13" cy="8" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="5" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(275.7 303.2) rotate(16) scale(0.63)" strokeWidth={2.71}>
                <Path d="M-9 4a9 11 0 0 1 18 0" />
                <Path d="M-9 3v10a5 5 0 0 1 0 -10zM9 3v10a5 5 0 0 0 0 -10z" />
              </G>
              <G transform="translate(158.2 94.3) rotate(-28) scale(0.60)" strokeWidth={2.82}>
                <Path d="M-13 -7h26v4a3 3 0 0 0 0 6v4h-26v-4a3 3 0 0 0 0 -6z" />
                <Path d="M4 -7v14" />
              </G>
              <G transform="translate(118.1 369.1) rotate(25) scale(0.55)" strokeWidth={3.07}>
                <Path d="M-8 -6h16l-2 18h-12z" />
                <Path d="M-10 -6h20M2 -6l3 -8h5" />
              </G>
              <G transform="translate(278.4 375.1) rotate(-4) scale(0.59)" strokeWidth={2.90}>
                <Path d="M0 11c-8 -6 -12 -10 -12 -15a6.5 6.5 0 0 1 12 -4a6.5 6.5 0 0 1 12 4c0 5 -4 9 -12 15z" />
              </G>
              <G transform="translate(264.8 353.8) rotate(6) scale(0.72)" strokeWidth={2.37}>
                <Rect x="-13" y="-10" width="26" height="20" />
                <Path d="M-7 -10v20M7 -10v20M-13 -3h6M-13 4h6M7 -3h6M7 4h6" />
              </G>
              <G transform="translate(113.8 100.4) rotate(19) scale(0.66)" strokeWidth={2.56}>
                <Rect x="-13" y="-7" width="26" height="18" rx="3" />
                <Path d="M-6 -14l6 7l6 -7" />
              </G>
              <G transform="translate(202.3 338.2) rotate(12) scale(0.59)" strokeWidth={2.87}>
                <Path d="M0 -12l3 9l9 3l-9 3l-3 9l-3 -9l-9 -3l9 -3z" />
              </G>
              <G transform="translate(305.3 293.6) rotate(-17) scale(0.79)" strokeWidth={2.15}>
                <Circle cx="0" cy="0" r="12" />
                <Path d="M-4 -6v12l10 -6z" />
              </G>
              <G transform="translate(161.2 259.9) rotate(-28) scale(0.57)" strokeWidth={2.99}>
                <Path d="M-7.9 -9.7L-5.1 -10.3M0.7 -9.4L5.3 -6.6M8.6 -1.9L9.4 2.9M-2.7 8.2L-6.3 5.8M-9.5 0.8L-10.5 -5.8" />
                <Circle cx="-11" cy="-9" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-2" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="8" cy="-5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="10" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="0" cy="10" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-9" cy="4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(290.2 266.5) rotate(-23) scale(0.62)" strokeWidth={2.76}>
                <Path d="M3 -12a12 12 0 1 0 9 17a10 10 0 0 1 -9 -17z" />
              </G>
              <G transform="translate(112.1 285.1) rotate(-6) scale(0.68)" strokeWidth={2.50}>
                <Path d="M-10.9 3.6L-8.1 0.4M-3.4 -0.1L-1.6 1.1M2.8 0.3L5.2 -3.3M9.8 -7.6L12.2 -8.9" />
                <Circle cx="-13" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-6" cy="-2" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="1" cy="3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="7" cy="-6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="15" cy="-10.5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(266.1 95.9) rotate(-26) scale(0.56)" strokeWidth={3.01}>
                <Circle cx="0" cy="0" r="12" />
                <Circle cx="-4" cy="-3" r="2.6" />
                <Circle cx="4" cy="3" r="3.4" />
                <Circle cx="3" cy="-6" r="1.6" />
              </G>
              <G transform="translate(9.2 156.5) rotate(-30) scale(0.64)" strokeWidth={2.64}>
                <Path d="M-7.9 -9.7L-5.1 -10.3M0.7 -9.4L5.3 -6.6M8.6 -1.9L9.4 2.9M-2.7 8.2L-6.3 5.8M-9.5 0.8L-10.5 -5.8" />
                <Circle cx="-11" cy="-9" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-2" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="8" cy="-5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="10" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="0" cy="10" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-9" cy="4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(409.2 156.5) rotate(-30) scale(0.64)" strokeWidth={2.64}>
                <Path d="M-7.9 -9.7L-5.1 -10.3M0.7 -9.4L5.3 -6.6M8.6 -1.9L9.4 2.9M-2.7 8.2L-6.3 5.8M-9.5 0.8L-10.5 -5.8" />
                <Circle cx="-11" cy="-9" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-2" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="8" cy="-5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="10" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="0" cy="10" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-9" cy="4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(136.6 359.1) rotate(-30) scale(0.57)" strokeWidth={2.97}>
                <Circle cx="0" cy="0" r="12" />
                <Circle cx="-4" cy="-3" r="2.6" />
                <Circle cx="4" cy="3" r="3.4" />
                <Circle cx="3" cy="-6" r="1.6" />
              </G>
              <G transform="translate(86.6 30.2) rotate(-29) scale(0.64)" strokeWidth={2.64}>
                <Path d="M-9 4a9 11 0 0 1 18 0" />
                <Path d="M-9 3v10a5 5 0 0 1 0 -10zM9 3v10a5 5 0 0 0 0 -10z" />
              </G>
              <G transform="translate(154.0 321.5) rotate(12) scale(0.71)" strokeWidth={2.40}>
                <Path d="M-8 -6h16l-2 18h-12z" />
                <Path d="M-10 -6h20M2 -6l3 -8h5" />
              </G>
              <G transform="translate(88.0 208.2) rotate(27) scale(0.61)" strokeWidth={2.78}>
                <Path d="M-3 8v-18l13 -3v18" />
                <Circle cx="-7" cy="8" r="4" />
                <Circle cx="6" cy="5" r="4" />
              </G>
              <G transform="translate(1.4 218.8) rotate(22) scale(0.68)" strokeWidth={2.51}>
                <Circle cx="0" cy="0" r="12" />
                <Path d="M-4 -6v12l10 -6z" />
              </G>
              <G transform="translate(401.4 218.8) rotate(22) scale(0.68)" strokeWidth={2.51}>
                <Circle cx="0" cy="0" r="12" />
                <Path d="M-4 -6v12l10 -6z" />
              </G>
              <G transform="translate(41.6 7.7) rotate(20) scale(0.61)" strokeWidth={2.81}>
                <Path d="M-10.9 3.6L-8.1 0.4M-3.4 -0.1L-1.6 1.1M2.8 0.3L5.2 -3.3M9.8 -7.6L12.2 -8.9" />
                <Circle cx="-13" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-6" cy="-2" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="1" cy="3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="7" cy="-6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="15" cy="-10.5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(41.6 407.7) rotate(20) scale(0.61)" strokeWidth={2.81}>
                <Path d="M-10.9 3.6L-8.1 0.4M-3.4 -0.1L-1.6 1.1M2.8 0.3L5.2 -3.3M9.8 -7.6L12.2 -8.9" />
                <Circle cx="-13" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-6" cy="-2" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="1" cy="3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="7" cy="-6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="15" cy="-10.5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(124.1 339.6) rotate(1) scale(0.66)" strokeWidth={2.58}>
                <Path d="M-9.2 -2.4L-7.8 -1.6M-2.1 -1.3L-0.9 -1.7M3.4 -0.1L4.6 2.1M8.9 6.3L10.1 6.7M3.1 -6.0L3.9 -8.0" />
                <Circle cx="-12" cy="-4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-5" cy="0" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="2" cy="-3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="6" cy="5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="13" cy="8" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="5" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(248.5 116.8) rotate(10) scale(0.66)" strokeWidth={2.59}>
                <Path d="M-8 8a6 6 0 0 1 -1 -12a8 8 0 0 1 15 -1a6 6 0 0 1 3 13z" />
              </G>
              <G transform="translate(56.8 230.6) rotate(11) scale(0.67)" strokeWidth={2.52}>
                <Path d="M0 11c-8 -6 -12 -10 -12 -15a6.5 6.5 0 0 1 12 -4a6.5 6.5 0 0 1 12 4c0 5 -4 9 -12 15z" />
              </G>
              <G transform="translate(353.8 108.1) rotate(4) scale(0.76)" strokeWidth={2.23}>
                <Rect x="-13" y="-10" width="26" height="20" />
                <Path d="M-7 -10v20M7 -10v20M-13 -3h6M-13 4h6M7 -3h6M7 4h6" />
              </G>
              <G transform="translate(250.8 179.9) rotate(-12) scale(0.76)" strokeWidth={2.25}>
                <Path d="M0 -12l3 9l9 3l-9 3l-3 9l-3 -9l-9 -3l9 -3z" />
              </G>
              <G transform="translate(335.9 304.6) rotate(-31) scale(0.67)" strokeWidth={2.53}>
                <Path d="M-13 -7h26v4a3 3 0 0 0 0 6v4h-26v-4a3 3 0 0 0 0 -6z" />
                <Path d="M4 -7v14" />
              </G>
              <G transform="translate(368.4 352.6) rotate(18) scale(0.74)" strokeWidth={2.29}>
                <Path d="M-11 -3l4 15h14l4 -15z" />
                <Path d="M-4 -2l2 13M4 -2l-2 13" />
                <Path d="M-10 -4a4 4 0 0 1 6 -4a5 5 0 0 1 8 0a4 4 0 0 1 6 4" />
              </G>
              <G transform="translate(4.0 292.1) rotate(10) scale(0.86)" strokeWidth={1.97}>
                <Rect x="-13" y="-7" width="26" height="18" rx="3" />
                <Path d="M-6 -14l6 7l6 -7" />
              </G>
              <G transform="translate(404.0 292.1) rotate(10) scale(0.86)" strokeWidth={1.97}>
                <Rect x="-13" y="-7" width="26" height="18" rx="3" />
                <Path d="M-6 -14l6 7l6 -7" />
              </G>
              <G transform="translate(41.7 100.7) rotate(-15) scale(0.68)" strokeWidth={2.50}>
                <Path d="M3 -12a12 12 0 1 0 9 17a10 10 0 0 1 -9 -17z" />
              </G>
              <G transform="translate(371.5 382.1) rotate(60) scale(0.97)" strokeWidth={1.75}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(294.5 144.1) rotate(-34) scale(1.28)" strokeWidth={1.32}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(167.6 112.5) rotate(29) scale(0.88)" strokeWidth={1.94}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(12.1 236.1) rotate(36) scale(1.09)" strokeWidth={1.55}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(326.3 349.2) rotate(-6) scale(1.70)" strokeWidth={1.00}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(260.0 280.4) rotate(90) scale(1.69)" strokeWidth={1.01}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(184.9 160.5) rotate(3) scale(1.21)" strokeWidth={1.41}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(383.3 278.4) rotate(52) scale(1.16)" strokeWidth={1.46}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(353.6 173.3) rotate(-87) scale(1.29)" strokeWidth={1.32}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(180.7 223.2) rotate(-7) scale(0.96)" strokeWidth={1.77}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(244.9 345.5) rotate(-16) scale(1.17)" strokeWidth={1.46}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(147.1 171.7) rotate(-4) scale(1.34)" strokeWidth={1.27}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(384.3 146.3) rotate(61) scale(1.19)" strokeWidth={1.42}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(365.4 328.5) rotate(-59) scale(1.52)" strokeWidth={1.12}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(109.6 163.0) rotate(77) scale(1.01)" strokeWidth={1.68}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(273.5 181.1) rotate(16) scale(1.35)" strokeWidth={1.26}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(18.0 368.7) rotate(-22) scale(1.11)" strokeWidth={1.52}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(390.3 363.9) rotate(-8) scale(1.56)" strokeWidth={1.09}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(-9.7 363.9) rotate(-8) scale(1.56)" strokeWidth={1.09}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(52.6 193.9) rotate(-85) scale(1.04)" strokeWidth={1.64}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(312.0 260.7) rotate(8) scale(1.26)" strokeWidth={1.35}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(265.9 56.3) rotate(13) scale(1.27)" strokeWidth={1.33}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(194.8 223.0) rotate(85) scale(0.96)" strokeWidth={1.76}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(54.0 120.1) rotate(-51) scale(1.21)" strokeWidth={1.40}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(365.2 43.7) rotate(-36) scale(1.25)" strokeWidth={1.36}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(148.5 383.3) rotate(86) scale(1.22)" strokeWidth={1.40}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(101.4 191.6) rotate(51) scale(0.99)" strokeWidth={1.71}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(131.8 290.6) rotate(52) scale(1.07)" strokeWidth={1.58}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(87.1 165.7) rotate(88) scale(1.22)" strokeWidth={1.39}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(312.9 135.3) rotate(-22) scale(1.50)" strokeWidth={1.13}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(30.7 123.8) rotate(47) scale(0.92)" strokeWidth={1.84}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(338.4 186.0) rotate(-63) scale(1.11)" strokeWidth={1.53}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(102.6 379.8) rotate(-2) scale(1.22)" strokeWidth={1.39}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(135.9 255.6) rotate(-28) scale(1.15)" strokeWidth={1.48}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(192.7 256.5) rotate(85) scale(1.52)" strokeWidth={1.12}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(336.5 201.2) rotate(77) scale(1.06)" strokeWidth={1.61}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(285.7 17.7) rotate(56) scale(1.30)" strokeWidth={1.31}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(163.0 157.8) rotate(12) scale(1.48)" strokeWidth={1.15}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(14.2 345.0) rotate(6) scale(1.42)" strokeWidth={1.20}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(290.7 127.7) rotate(37) scale(1.16)" strokeWidth={1.46}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(175.0 51.1) rotate(-13) scale(1.17)" strokeWidth={1.45}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(297.7 161.2) rotate(33) scale(1.22)" strokeWidth={1.39}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(42.2 381.5) rotate(63) scale(1.36)" strokeWidth={1.25}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(189.4 351.8) rotate(29) scale(1.11)" strokeWidth={1.53}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(26.6 391.1) rotate(38) scale(1.22)" strokeWidth={1.39}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(145.9 191.3) rotate(37) scale(1.09)" strokeWidth={1.57}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(172.5 331.1) rotate(75) scale(1.14)" strokeWidth={1.49}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(255.8 44.3) rotate(16) scale(1.00)" strokeWidth={1.70}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(390.6 73.6) rotate(-56) scale(1.19)" strokeWidth={1.43}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(143.9 243.6) rotate(-20) scale(0.87)" strokeWidth={1.94}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(4.5 263.3) rotate(26) scale(1.01)" strokeWidth={1.68}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(404.5 263.3) rotate(26) scale(1.01)" strokeWidth={1.68}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(374.1 169.1) rotate(-38) scale(1.38)" strokeWidth={1.23}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(130.7 177.6) rotate(-39) scale(1.12)" strokeWidth={1.52}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(361.9 84.7) rotate(-42) scale(1.32)" strokeWidth={1.29}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(20.3 114.3) rotate(-37) scale(1.05)" strokeWidth={1.61}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(364.4 267.2) rotate(55) scale(1.28)" strokeWidth={1.33}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(394.1 237.4) rotate(63) scale(1.12)" strokeWidth={1.51}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(-5.9 237.4) rotate(63) scale(1.12)" strokeWidth={1.51}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(158.7 4.5) rotate(75) scale(1.50)" strokeWidth={1.13}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(158.7 404.5) rotate(75) scale(1.50)" strokeWidth={1.13}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(138.7 99.1) rotate(-73) scale(1.13)" strokeWidth={1.51}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(23.8 176.1) rotate(42) scale(1.71)" strokeWidth={0.99}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(224.9 83.7) rotate(44) scale(1.44)" strokeWidth={1.18}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(232.3 165.5) rotate(-35) scale(0.99)" strokeWidth={1.73}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(377.7 228.4) rotate(8) scale(1.22)" strokeWidth={1.40}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(87.0 137.9) rotate(-6) scale(0.90)" strokeWidth={1.90}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(314.6 238.5) rotate(-37) scale(0.93)" strokeWidth={1.83}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(372.8 119.8) rotate(9) scale(1.08)" strokeWidth={1.57}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(70.9 284.9) rotate(-59) scale(1.75)" strokeWidth={0.97}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(388.7 179.5) rotate(3) scale(1.19)" strokeWidth={1.42}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(329.0 285.4) rotate(62) scale(1.22)" strokeWidth={1.40}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(213.1 3.1) rotate(53) scale(1.70)" strokeWidth={1.00}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(213.1 403.1) rotate(53) scale(1.70)" strokeWidth={1.00}>
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(270.2 329.6) rotate(-2) scale(1.19)" strokeWidth={1.43}>
                <Circle cx="0" cy="0" r="3.2" />
              </G>
            </G>
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width={win.width} height={win.height} fill="url(#lunaDoodles)" />
      </Svg>
    </View>
  );
}

export default memo(ChatWallpaper);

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
 * gorunmesin. Koordinatlar bir kerelik uretilip buraya SABIT yazildi. "top": basligin ALTINDAN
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
              <G transform="translate(66.0 275.9) rotate(20) scale(1.03)">
                <Rect x="-13" y="-7" width="26" height="18" rx="3" />
                <Path d="M-6 -14l6 7l6 -7" />
              </G>
              <G transform="translate(191.6 86.4) rotate(32) scale(1.10)">
                <Path d="M-13 -1l26 -10l-9 22l-5 -9z" />
                <Path d="M-1 2l14 -13" />
              </G>
              <G transform="translate(323.1 205.0) rotate(-1) scale(0.98)">
                <Path d="M-10.9 3.6L-8.1 0.4M-3.4 -0.1L-1.6 1.1M2.8 0.3L5.2 -3.3M9.8 -7.6L12.2 -8.9" />
                <Circle cx="-13" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-6" cy="-2" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="1" cy="3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="7" cy="-6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="15" cy="-10.5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(94.4 1.3) rotate(7) scale(0.93)">
                <Path d="M-10.9 3.6L-8.1 0.4M-3.4 -0.1L-1.6 1.1M2.8 0.3L5.2 -3.3M9.8 -7.6L12.2 -8.9" />
                <Circle cx="-13" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-6" cy="-2" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="1" cy="3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="7" cy="-6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="15" cy="-10.5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(94.4 401.3) rotate(7) scale(0.93)">
                <Path d="M-10.9 3.6L-8.1 0.4M-3.4 -0.1L-1.6 1.1M2.8 0.3L5.2 -3.3M9.8 -7.6L12.2 -8.9" />
                <Circle cx="-13" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-6" cy="-2" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="1" cy="3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="7" cy="-6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="15" cy="-10.5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(234.1 27.7) rotate(-2) scale(1.10)">
                <Rect x="-13" y="-10" width="26" height="20" rx="3" />
                <Path d="M-7 -10v20M7 -10v20M-13 -3h6M-13 4h6M7 -3h6M7 4h6" />
              </G>
              <G transform="translate(92.9 93.1) rotate(-5) scale(0.80)">
                <Path d="M-3 8v-18l13 -3v18" />
                <Circle cx="-7" cy="8" r="4" />
                <Circle cx="6" cy="5" r="4" />
              </G>
              <G transform="translate(-1.0 295.5) rotate(-11) scale(1.13)">
                <Circle cx="0" cy="0" r="12" />
                <Circle cx="-4" cy="-3" r="2.6" />
                <Circle cx="4" cy="3" r="3.4" />
                <Circle cx="3" cy="-6" r="1.6" />
              </G>
              <G transform="translate(399.0 295.5) rotate(-11) scale(1.13)">
                <Circle cx="0" cy="0" r="12" />
                <Circle cx="-4" cy="-3" r="2.6" />
                <Circle cx="4" cy="3" r="3.4" />
                <Circle cx="3" cy="-6" r="1.6" />
              </G>
              <G transform="translate(147.4 61.9) rotate(-19) scale(1.11)">
                <Path d="M-8 8a6 6 0 0 1 -1 -12a8 8 0 0 1 15 -1a6 6 0 0 1 3 13z" />
              </G>
              <G transform="translate(50.0 371.2) rotate(18) scale(0.96)">
                <Path d="M3 -12a12 12 0 1 0 9 17a10 10 0 0 1 -9 -17z" />
              </G>
              <G transform="translate(220.8 137.2) rotate(37) scale(0.97)">
                <Path d="M-11 6v-4a11 11 0 0 1 22 0v4" />
                <Rect x="-13" y="4" width="5" height="9" rx="2" />
                <Rect x="8" y="4" width="5" height="9" rx="2" />
              </G>
              <G transform="translate(93.9 312.1) rotate(5) scale(0.86)">
                <Path d="M0 -12l3 9l9 3l-9 3l-3 9l-3 -9l-9 -3l9 -3z" />
              </G>
              <G transform="translate(-12.5 357.6) rotate(30) scale(1.08)">
                <Path d="M0 11c-8 -6 -12 -10 -12 -15a6.5 6.5 0 0 1 12 -4a6.5 6.5 0 0 1 12 4c0 5 -4 9 -12 15z" />
              </G>
              <G transform="translate(387.5 357.6) rotate(30) scale(1.08)">
                <Path d="M0 11c-8 -6 -12 -10 -12 -15a6.5 6.5 0 0 1 12 -4a6.5 6.5 0 0 1 12 4c0 5 -4 9 -12 15z" />
              </G>
              <G transform="translate(49.0 190.5) rotate(-8) scale(1.11)">
                <Circle cx="0" cy="0" r="12" />
                <Path d="M-6 3a7 7 0 0 0 12 0M-4 -4v2M4 -4v2" />
              </G>
              <G transform="translate(163.8 146.1) rotate(18) scale(0.96)">
                <Path d="M-9 -10h18a4 4 0 0 1 4 4v9a4 4 0 0 1 -4 4h-10l-6 6v-6h-2a4 4 0 0 1 -4 -4v-9a4 4 0 0 1 4 -4z" />
                <Path d="M-7 -4h14M-7 1h8" />
              </G>
              <G transform="translate(154.3 -2.1) rotate(15) scale(0.93)">
                <Path d="M-13 -7h26v4a3 3 0 0 0 0 6v4h-26v-4a3 3 0 0 0 0 -6z" />
                <Path d="M4 -7v14" />
              </G>
              <G transform="translate(154.3 397.9) rotate(15) scale(0.93)">
                <Path d="M-13 -7h26v4a3 3 0 0 0 0 6v4h-26v-4a3 3 0 0 0 0 -6z" />
                <Path d="M4 -7v14" />
              </G>
              <G transform="translate(10.7 37.3) rotate(-1) scale(1.07)">
                <Path d="M-11 -3l4 15h14l4 -15z" />
                <Path d="M-4 -2l2 13M4 -2l-2 13" />
                <Path d="M-10 -4a4 4 0 0 1 6 -4a5 5 0 0 1 8 0a4 4 0 0 1 6 4" />
              </G>
              <G transform="translate(410.7 37.3) rotate(-1) scale(1.07)">
                <Path d="M-11 -3l4 15h14l4 -15z" />
                <Path d="M-4 -2l2 13M4 -2l-2 13" />
                <Path d="M-10 -4a4 4 0 0 1 6 -4a5 5 0 0 1 8 0a4 4 0 0 1 6 4" />
              </G>
              <G transform="translate(-2.9 198.4) rotate(1) scale(0.98)">
                <Rect x="-13" y="-8" width="18" height="16" rx="3" />
                <Path d="M5 -2l8 -5v14l-8 -5" />
              </G>
              <G transform="translate(397.1 198.4) rotate(1) scale(0.98)">
                <Rect x="-13" y="-8" width="18" height="16" rx="3" />
                <Path d="M5 -2l8 -5v14l-8 -5" />
              </G>
              <G transform="translate(220.2 299.3) rotate(-38) scale(0.87)">
                <Path d="M-8 8a6 6 0 0 1 -1 -12a8 8 0 0 1 15 -1a6 6 0 0 1 3 13z" />
              </G>
              <G transform="translate(243.6 222.6) rotate(34) scale(1.03)">
                <Path d="M-13 -7h26v4a3 3 0 0 0 0 6v4h-26v-4a3 3 0 0 0 0 -6z" />
                <Path d="M4 -7v14" />
              </G>
              <G transform="translate(370.8 138.6) rotate(-3) scale(1.02)">
                <Rect x="-13" y="-7" width="26" height="18" rx="3" />
                <Path d="M-6 -14l6 7l6 -7" />
              </G>
              <G transform="translate(325.5 310.8) rotate(35) scale(0.93)">
                <Circle cx="0" cy="0" r="12" />
                <Path d="M-6 3a7 7 0 0 0 12 0M-4 -4v2M4 -4v2" />
              </G>
              <G transform="translate(273.3 270.4) rotate(9) scale(1.14)">
                <Path d="M-9 -10h18a4 4 0 0 1 4 4v9a4 4 0 0 1 -4 4h-10l-6 6v-6h-2a4 4 0 0 1 -4 -4v-9a4 4 0 0 1 4 -4z" />
                <Path d="M-7 -4h14M-7 1h8" />
              </G>
              <G transform="translate(350.5 64.9) rotate(-27) scale(0.81)">
                <Path d="M-11 6v-4a11 11 0 0 1 22 0v4" />
                <Rect x="-13" y="4" width="5" height="9" rx="2" />
                <Rect x="8" y="4" width="5" height="9" rx="2" />
              </G>
              <G transform="translate(334.8 20.9) rotate(-1) scale(0.88)">
                <Path d="M-7.9 -9.7L-5.1 -10.3M0.7 -9.4L5.3 -6.6M8.6 -1.9L9.4 2.9M-2.7 8.2L-6.3 5.8M-9.5 0.8L-10.5 -5.8" />
                <Circle cx="-11" cy="-9" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-2" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="8" cy="-5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="10" cy="6" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="0" cy="10" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-9" cy="4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(115.9 167.8) rotate(-32) scale(0.85)">
                <Path d="M-8 -6h16l-2 18h-12z" />
                <Path d="M-10 -6h20M2 -6l3 -8h5" />
              </G>
              <G transform="translate(27.8 135.2) rotate(-22) scale(1.14)">
                <Path d="M3 -12a12 12 0 1 0 9 17a10 10 0 0 1 -9 -17z" />
              </G>
              <G transform="translate(291.4 11.3) rotate(-19) scale(0.86)">
                <Circle cx="0" cy="0" r="12" />
                <Path d="M-4 -6v12l10 -6z" />
              </G>
              <G transform="translate(291.4 411.3) rotate(-19) scale(0.86)">
                <Circle cx="0" cy="0" r="12" />
                <Path d="M-4 -6v12l10 -6z" />
              </G>
              <G transform="translate(284.4 349.5) rotate(-11) scale(1.09)">
                <Path d="M-3 8v-18l13 -3v18" />
                <Circle cx="-7" cy="8" r="4" />
                <Circle cx="6" cy="5" r="4" />
              </G>
              <G transform="translate(284.6 101.2) rotate(6) scale(1.06)">
                <Path d="M-11 -3l4 15h14l4 -15z" />
                <Path d="M-4 -2l2 13M4 -2l-2 13" />
                <Path d="M-10 -4a4 4 0 0 1 6 -4a5 5 0 0 1 8 0a4 4 0 0 1 6 4" />
              </G>
              <G transform="translate(123.8 360.3) rotate(10) scale(0.90)">
                <Path d="M-13 -1l26 -10l-9 22l-5 -9z" />
                <Path d="M-1 2l14 -13" />
              </G>
              <G transform="translate(177.1 207.0) rotate(31) scale(0.94)">
                <Path d="M-9.2 -2.4L-7.8 -1.6M-2.1 -1.3L-0.9 -1.7M3.4 -0.1L4.6 2.1M8.9 6.3L10.1 6.7M3.1 -6.0L3.9 -8.0" />
                <Circle cx="-12" cy="-4" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="-5" cy="0" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="2" cy="-3" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="6" cy="5" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="13" cy="8" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
                <Circle cx="5" cy="-11" r="1.7" fill={STROKE} fillOpacity={OPACITY} stroke="none" />
              </G>
              <G transform="translate(252.7 -14.7) rotate(-13) scale(0.81)">
                <Path d="M-11 -3l4 15h14l4 -15z" />
                <Path d="M-4 -2l2 13M4 -2l-2 13" />
                <Path d="M-10 -4a4 4 0 0 1 6 -4a5 5 0 0 1 8 0a4 4 0 0 1 6 4" />
              </G>
              <G transform="translate(252.7 385.3) rotate(-13) scale(0.81)">
                <Path d="M-11 -3l4 15h14l4 -15z" />
                <Path d="M-4 -2l2 13M4 -2l-2 13" />
                <Path d="M-10 -4a4 4 0 0 1 6 -4a5 5 0 0 1 8 0a4 4 0 0 1 6 4" />
              </G>
              <G transform="translate(134.1 256.6) rotate(4) scale(1.05)">
                <Rect x="-13" y="-10" width="26" height="20" rx="3" />
                <Path d="M-7 -10v20M7 -10v20M-13 -3h6M-13 4h6M7 -3h6M7 4h6" />
              </G>
              <G transform="translate(15.7 243.1) rotate(-31) scale(1.06)">
                <Path d="M-11 6v-4a11 11 0 0 1 22 0v4" />
                <Rect x="-13" y="4" width="5" height="9" rx="2" />
                <Rect x="8" y="4" width="5" height="9" rx="2" />
              </G>
              <G transform="translate(415.7 243.1) rotate(-31) scale(1.06)">
                <Path d="M-11 6v-4a11 11 0 0 1 22 0v4" />
                <Rect x="-13" y="4" width="5" height="9" rx="2" />
                <Rect x="8" y="4" width="5" height="9" rx="2" />
              </G>
              <G transform="translate(337.4 370.1) rotate(-33) scale(1.13)">
                <Rect x="-13" y="-10" width="26" height="20" rx="3" />
                <Path d="M-7 -10v20M7 -10v20M-13 -3h6M-13 4h6M7 -3h6M7 4h6" />
              </G>
              <G transform="translate(320.0 135.2) rotate(-21) scale(0.89)">
                <Path d="M0 11c-8 -6 -12 -10 -12 -15a6.5 6.5 0 0 1 12 -4a6.5 6.5 0 0 1 12 4c0 5 -4 9 -12 15z" />
              </G>
              <G transform="translate(63.3 41.6) rotate(31) scale(1.15)">
                <Path d="M-13 -1l26 -10l-9 22l-5 -9z" />
                <Path d="M-1 2l14 -13" />
              </G>
              <G transform="translate(88.6 234.7) rotate(-11) scale(1.01)">
                <Path d="M-9 -10h18a4 4 0 0 1 4 4v9a4 4 0 0 1 -4 4h-10l-6 6v-6h-2a4 4 0 0 1 -4 -4v-9a4 4 0 0 1 4 -4z" />
                <Path d="M-7 -4h14M-7 1h8" />
              </G>
              <G transform="translate(264.8 177.0) rotate(-1) scale(0.87)">
                <Circle cx="0" cy="0" r="12" />
                <Path d="M-6 3a7 7 0 0 0 12 0M-4 -4v2M4 -4v2" />
              </G>
              <G transform="translate(181.7 305.3) rotate(33) scale(0.80)">
                <Rect x="-13" y="-7" width="26" height="18" rx="3" />
                <Path d="M-6 -14l6 7l6 -7" />
              </G>
              <G transform="translate(48.2 321.8) rotate(25) scale(1.07)">
                <Path d="M-13 -7h26v4a3 3 0 0 0 0 6v4h-26v-4a3 3 0 0 0 0 -6z" />
                <Path d="M4 -7v14" />
              </G>
              <G transform="translate(31.6 80.9) rotate(25) scale(0.88)">
                <Path d="M-8 8a6 6 0 0 1 -1 -12a8 8 0 0 1 15 -1a6 6 0 0 1 3 13z" />
              </G>
              <G transform="translate(346.2 257.3) rotate(36) scale(1.03)">
                <Path d="M0 -12l3 9l9 3l-9 3l-3 9l-3 -9l-9 -3l9 -3z" />
              </G>
              <G transform="translate(191.1 261.6) rotate(9) scale(0.79)">
                <Path d="M-3 8v-18l13 -3v18" />
                <Circle cx="-7" cy="8" r="4" />
                <Circle cx="6" cy="5" r="4" />
              </G>
              <G transform="translate(223.1 340.5) rotate(27) scale(0.94)">
                <Path d="M-8 -6h16l-2 18h-12z" />
                <Path d="M-10 -6h20M2 -6l3 -8h5" />
              </G>
              <G transform="translate(198.7 -14.8) rotate(-35) scale(0.78)">
                <Rect x="-13" y="-8" width="18" height="16" rx="3" />
                <Path d="M5 -2l8 -5v14l-8 -5" />
              </G>
              <G transform="translate(198.7 385.2) rotate(-35) scale(0.78)">
                <Rect x="-13" y="-8" width="18" height="16" rx="3" />
                <Path d="M5 -2l8 -5v14l-8 -5" />
              </G>
              <G transform="translate(189.5 24.2) rotate(11) scale(0.85)">
                <Path d="M3 -12a12 12 0 1 0 9 17a10 10 0 0 1 -9 -17z" />
              </G>
              <G transform="translate(114.4 128.8) rotate(-27) scale(0.79)">
                <Circle cx="0" cy="0" r="12" />
                <Path d="M-4 -6v12l10 -6z" />
              </G>
              <G transform="translate(139.5 312.9) rotate(-4) scale(0.91)">
                <Path d="M-9 -10h18a4 4 0 0 1 4 4v9a4 4 0 0 1 -4 4h-10l-6 6v-6h-2a4 4 0 0 1 -4 -4v-9a4 4 0 0 1 4 -4z" />
                <Path d="M-7 -4h14M-7 1h8" />
              </G>
              <G transform="translate(372.7 1.4) rotate(1) scale(0.79)">
                <Path d="M-8 -6h16l-2 18h-12z" />
                <Path d="M-10 -6h20M2 -6l3 -8h5" />
              </G>
              <G transform="translate(372.7 401.4) rotate(1) scale(0.79)">
                <Path d="M-8 -6h16l-2 18h-12z" />
                <Path d="M-10 -6h20M2 -6l3 -8h5" />
              </G>
              <G transform="translate(299.4 54.9) rotate(34) scale(1.03)">
                <Path d="M-8 8a6 6 0 0 1 -1 -12a8 8 0 0 1 15 -1a6 6 0 0 1 3 13z" />
              </G>
              <G transform="translate(238.2 74.8) rotate(37) scale(0.87)">
                <Rect x="-13" y="-8" width="18" height="16" rx="3" />
                <Path d="M5 -2l8 -5v14l-8 -5" />
              </G>
              <G transform="translate(167.8 354.6) rotate(12) scale(1.07)">
                <Path d="M-3 8v-18l13 -3v18" />
                <Circle cx="-7" cy="8" r="4" />
                <Circle cx="6" cy="5" r="4" />
              </G>
              <G transform="translate(123.0 207.6) rotate(24) scale(0.81)">
                <Path d="M-13 -1l26 -10l-9 22l-5 -9z" />
                <Path d="M-1 2l14 -13" />
              </G>
              <G transform="translate(-7.8 78.5) rotate(-5) scale(0.83)">
                <Path d="M0 11c-8 -6 -12 -10 -12 -15a6.5 6.5 0 0 1 12 -4a6.5 6.5 0 0 1 12 4c0 5 -4 9 -12 15z" />
              </G>
              <G transform="translate(392.2 78.5) rotate(-5) scale(0.83)">
                <Path d="M0 11c-8 -6 -12 -10 -12 -15a6.5 6.5 0 0 1 12 -4a6.5 6.5 0 0 1 12 4c0 5 -4 9 -12 15z" />
              </G>
              <G transform="translate(71.8 143.5) rotate(-38) scale(0.80)">
                <Rect x="-13" y="-7" width="26" height="18" rx="3" />
                <Path d="M-6 -14l6 7l6 -7" />
              </G>
              <G transform="translate(212.1 180.7) rotate(4) scale(0.93)">
                <Path d="M-11 -3l4 15h14l4 -15z" />
                <Path d="M-4 -2l2 13M4 -2l-2 13" />
                <Path d="M-10 -4a4 4 0 0 1 6 -4a5 5 0 0 1 8 0a4 4 0 0 1 6 4" />
              </G>
              <G transform="translate(285.1 222.6) rotate(26) scale(0.78)">
                <Rect x="-13" y="-10" width="26" height="20" rx="3" />
                <Path d="M-7 -10v20M7 -10v20M-13 -3h6M-13 4h6M7 -3h6M7 4h6" />
              </G>
              <G transform="translate(335.4 99.4) rotate(20) scale(0.81)">
                <Circle cx="0" cy="0" r="12" />
                <Path d="M-4 -6v12l10 -6z" />
              </G>
              <G transform="translate(262.6 137.8) rotate(-8) scale(0.80)">
                <Path d="M-13 -7h26v4a3 3 0 0 0 0 6v4h-26v-4a3 3 0 0 0 0 -6z" />
                <Path d="M4 -7v14" />
              </G>
              <G transform="translate(13.7 -6.5) rotate(18) scale(0.78)">
                <Path d="M0 -12l3 9l9 3l-9 3l-3 9l-3 -9l-9 -3l9 -3z" />
              </G>
              <G transform="translate(13.7 393.5) rotate(18) scale(0.78)">
                <Path d="M0 -12l3 9l9 3l-9 3l-3 9l-3 -9l-9 -3l9 -3z" />
              </G>
              <G transform="translate(413.7 -6.5) rotate(18) scale(0.78)">
                <Path d="M0 -12l3 9l9 3l-9 3l-3 9l-3 -9l-9 -3l9 -3z" />
              </G>
              <G transform="translate(413.7 393.5) rotate(18) scale(0.78)">
                <Path d="M0 -12l3 9l9 3l-9 3l-3 9l-3 -9l-9 -3l9 -3z" />
              </G>
              <G transform="translate(151.3 213.0) rotate(78) scale(0.88)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(51.5 109.1) rotate(69) scale(0.95)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(135.7 96.5) rotate(24) scale(0.93)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(368.5 283.5) rotate(33) scale(0.95)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(265.9 77.9) rotate(29) scale(1.20)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(198.0 240.2) rotate(52) scale(0.96)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(205.0 322.1) rotate(69) scale(0.85)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(364.5 174.1) rotate(53) scale(1.03)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(173.0 273.3) rotate(16) scale(0.96)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(274.6 202.0) rotate(17) scale(1.00)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(308.4 157.4) rotate(34) scale(0.95)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(70.9 82.7) rotate(35) scale(0.87)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(271.6 321.3) rotate(46) scale(0.86)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(199.9 348.6) rotate(44) scale(0.98)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(-0.8 122.3) rotate(17) scale(1.20)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(399.2 122.3) rotate(17) scale(1.20)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(34.5 11.2) rotate(4) scale(1.17)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(235.2 369.4) rotate(73) scale(0.87)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(247.9 101.6) rotate(62) scale(1.01)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(287.4 131.8) rotate(24) scale(0.89)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(243.9 287.2) rotate(67) scale(1.15)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(118.4 230.3) rotate(71) scale(1.22)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(102.0 347.1) rotate(17) scale(1.22)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(390.0 158.0) rotate(42) scale(1.21)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(90.8 54.0) rotate(22) scale(0.99)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(136.2 287.9) rotate(2) scale(0.90)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(16.2 350.2) rotate(79) scale(0.87)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(156.4 182.1) rotate(27) scale(0.93)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(218.0 263.1) rotate(28) scale(0.98)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(160.1 96.8) rotate(44) scale(1.21)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(139.8 139.6) rotate(28) scale(0.97)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(105.0 262.9) rotate(60) scale(0.98)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(300.5 282.6) rotate(43) scale(1.13)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(91.0 377.6) rotate(10) scale(1.15)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(41.4 265.6) rotate(73) scale(1.00)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(213.6 69.9) rotate(52) scale(1.03)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(315.9 240.5) rotate(75) scale(1.12)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(149.2 334.3) rotate(64) scale(1.21)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(146.8 28.2) rotate(57) scale(0.97)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(124.0 17.0) rotate(65) scale(1.15)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(106.4 39.2) rotate(26) scale(1.04)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(14.7 318.7) rotate(26) scale(0.97)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(301.3 374.2) rotate(17) scale(1.17)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(174.4 382.9) rotate(51) scale(0.98)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(317.5 339.7) rotate(71) scale(0.89)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(219.5 107.0) rotate(81) scale(1.18)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(114.6 67.4) rotate(78) scale(1.13)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(362.5 45.2) rotate(85) scale(0.90)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(34.5 221.7) rotate(79) scale(1.22)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(62.4 218.0) rotate(69) scale(1.20)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(80.0 164.4) rotate(80) scale(0.87)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(81.5 349.8) rotate(3) scale(0.87)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(95.6 207.3) rotate(36) scale(1.07)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(248.3 248.6) rotate(9) scale(0.89)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(379.6 101.4) rotate(76) scale(1.01)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(366.4 201.4) rotate(49) scale(1.14)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(351.6 333.7) rotate(31) scale(1.07)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(235.1 164.3) rotate(41) scale(0.95)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(55.8 159.3) rotate(44) scale(1.00)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(246.4 320.1) rotate(70) scale(1.08)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(190.0 158.9) rotate(20) scale(1.20)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(257.5 349.4) rotate(71) scale(1.17)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(195.3 284.6) rotate(15) scale(1.20)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(10.9 101.5) rotate(84) scale(1.18)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(340.9 180.2) rotate(18) scale(1.19)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(230.4 -3.9) rotate(2) scale(1.06)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(230.4 396.1) rotate(2) scale(1.06)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(367.4 375.8) rotate(79) scale(0.87)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(293.1 172.0) rotate(65) scale(0.90)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(346.6 156.2) rotate(77) scale(0.91)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(23.3 171.3) rotate(8) scale(1.23)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(360.4 302.8) rotate(6) scale(1.23)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(314.9 77.4) rotate(80) scale(0.96)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(117.7 329.3) rotate(48) scale(1.10)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(383.3 248.2) rotate(64) scale(0.96)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(347.1 220.5) rotate(63) scale(1.24)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(273.3 33.5) rotate(38) scale(1.16)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(244.5 195.6) rotate(15) scale(0.96)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(95.1 143.1) rotate(77) scale(1.07)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(365.2 239.2) rotate(46) scale(0.91)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(377.6 28.8) rotate(3) scale(1.23)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(42.4 289.9) rotate(71) scale(1.23)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(139.3 163.4) rotate(57) scale(1.05)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(265.7 236.6) rotate(20) scale(0.91)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(369.8 77.3) rotate(50) scale(0.90)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(332.3 287.7) rotate(13) scale(0.94)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(181.9 112.0) rotate(2) scale(1.24)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(221.4 203.7) rotate(47) scale(0.86)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(377.6 315.2) rotate(63) scale(1.20)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(386.5 54.6) rotate(63) scale(0.86)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(107.0 291.5) rotate(20) scale(1.15)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(66.5 -4.8) rotate(74) scale(1.05)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(66.5 395.2) rotate(74) scale(1.05)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(75.5 117.2) rotate(61) scale(1.19)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(213.6 363.8) rotate(52) scale(1.15)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(276.9 390.7) rotate(65) scale(1.18)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(178.8 51.9) rotate(51) scale(0.95)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(62.3 249.4) rotate(36) scale(1.16)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(310.8 113.6) rotate(77) scale(1.23)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(306.9 29.8) rotate(87) scale(0.94)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(126.2 385.4) rotate(2) scale(1.08)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(352.5 116.1) rotate(68) scale(0.92)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(205.5 219.5) rotate(74) scale(0.98)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(256.6 48.9) rotate(19) scale(0.88)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(296.4 204.4) rotate(40) scale(1.22)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(158.7 121.9) rotate(1) scale(1.23)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(162.2 246.5) rotate(84) scale(1.03)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(188.3 132.8) rotate(84) scale(0.88)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(165.8 34.5) rotate(44) scale(1.06)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(207.1 46.1) rotate(20) scale(0.86)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(208.9 10.5) rotate(49) scale(1.18)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(331.6 51.8) rotate(61) scale(0.91)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(-1.2 333.5) rotate(50) scale(1.08)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(398.8 333.5) rotate(50) scale(1.08)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(16.2 63.7) rotate(52) scale(0.93)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(167.1 323.3) rotate(67) scale(1.15)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(275.6 300.3) rotate(31) scale(1.04)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(299.5 304.5) rotate(46) scale(1.14)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(315.8 -1.3) rotate(83) scale(0.99)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(315.8 398.7) rotate(83) scale(0.99)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(78.6 185.1) rotate(35) scale(0.95)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(68.9 303.1) rotate(84) scale(1.13)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(37.5 346.4) rotate(84) scale(0.88)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(143.2 373.8) rotate(39) scale(1.25)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(316.3 180.7) rotate(7) scale(1.04)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(177.3 5.0) rotate(25) scale(0.86)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(177.3 405.0) rotate(25) scale(0.86)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(35.4 51.9) rotate(44) scale(1.01)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(223.9 240.8) rotate(18) scale(1.01)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(72.1 15.0) rotate(37) scale(1.24)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(115.5 96.9) rotate(53) scale(1.13)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(352.4 -6.6) rotate(88) scale(0.95)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(352.4 393.4) rotate(88) scale(0.95)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(186.6 184.3) rotate(82) scale(0.99)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(310.3 264.6) rotate(76) scale(1.11)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(127.9 36.7) rotate(5) scale(1.14)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(23.7 202.7) rotate(11) scale(1.19)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(-6.4 385.4) rotate(16) scale(1.02)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(393.6 385.4) rotate(16) scale(1.02)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(295.8 243.4) rotate(23) scale(1.06)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(58.7 348.2) rotate(8) scale(1.12)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(261.4 12.1) rotate(48) scale(0.97)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(390.2 223.1) rotate(66) scale(1.16)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(239.1 267.5) rotate(37) scale(1.10)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(160.5 298.3) rotate(37) scale(0.96)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(0.6 10.7) rotate(79) scale(0.87)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(400.6 10.7) rotate(79) scale(0.87)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(135.5 187.5) rotate(73) scale(0.91)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(300.0 326.6) rotate(85) scale(0.88)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(356.4 92.8) rotate(73) scale(1.12)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(283.8 152.6) rotate(36) scale(0.89)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(91.6 278.4) rotate(10) scale(1.08)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(358.3 19.2) rotate(80) scale(1.14)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(100.2 187.5) rotate(78) scale(1.07)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(50.3 67.4) rotate(52) scale(1.08)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(76.6 327.5) rotate(88) scale(0.96)">
                <Circle cx="0" cy="0" r="3.2" />
              </G>
              <G transform="translate(11.2 270.7) rotate(60) scale(0.97)">
                <Path d="M0 -5l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 3.5l-1.5 -3.5l-3.5 -1.5l3.5 -1.5z" />
              </G>
              <G transform="translate(88.8 26.7) rotate(54) scale(1.17)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(14.7 371.9) rotate(77) scale(1.11)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(179.0 233.6) rotate(20) scale(1.21)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(134.4 119.8) rotate(10) scale(1.15)">
                <Circle cx="0" cy="0" r="1.8" />
              </G>
              <G transform="translate(140.9 231.6) rotate(3) scale(1.12)">
                <Path d="M-5 2q5 -7 10 0" />
              </G>
              <G transform="translate(384.7 270.4) rotate(34) scale(0.87)">
                <Path d="M0 -4v8M-4 0h8" />
              </G>
              <G transform="translate(236.4 118.0) rotate(89) scale(1.17)">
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

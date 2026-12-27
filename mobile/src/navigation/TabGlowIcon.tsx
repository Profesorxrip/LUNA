import React, { useRef } from "react";
import { s } from "../utils/screenScale";
import { View } from "react-native";
import Svg, { Defs, Filter, FeGaussianBlur, Path, Circle, G } from "react-native-svg";

type NodeDef = { tag: "path"; d: string } | { tag: "circle"; cx: string; cy: string; r: string; dot?: boolean };

// Lucide'nin KENDI ham path verisi (node_modules/lucide-react-native/.../icons/*.mjs) -
// TabBar.tsx'teki 4 sekme ikonuyla (Compass/Users/User/Settings) BIREBIR AYNI cizim.
// Burada elle kopyalanmasinin SEBEBI: lucide-react-native'in Icon bileseni KENDI
// kapali <Svg>'ini olusturuyor, disaridan gercek bir SVG <Filter>/<FeGaussianBlur>
// (LunaSpinner.tsx'teki AYNI, native'de de calisan teknik) enjekte edilemiyor - CSS
// "filter: blur()" ise SADECE web'de calisiyor, gercek cihazda (Android/iOS) hic
// yok sayilip ham, keskin kenarli ikon kopyalarinin ust uste binmesi "yildiz
// patlamasi" gibi cirkin bir goruntu veriyordu (bkz. kullanicinin gercek cihaz
// ekran goruntusu). Gercek SVG filter ile BLUR, platform farki olmadan calisiyor.
const ICON_NODES: Record<string, NodeDef[]> = {
  Discover: [
    { tag: "circle", cx: "12", cy: "12", r: "10" },
    { tag: "path", d: "m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z" },
  ],
  Friends: [
    { tag: "path", d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" },
    { tag: "path", d: "M16 3.128a4 4 0 0 1 0 7.744" },
    { tag: "path", d: "M22 21v-2a4 4 0 0 0-3-3.87" },
    { tag: "circle", cx: "9", cy: "7", r: "4" },
  ],
  Profile: [
    { tag: "path", d: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" },
    { tag: "circle", cx: "12", cy: "7", r: "4" },
  ],
  // Kullanici: "3 nokta ikonu yuvarlak içinde 3 nokta olucaktı" (daire +
  // 3 nokta) sonra "noktalar yuvarlak olmalı ve biraz büyümeli" - lucide'nin
  // KENDI "h.01" cizgi hilesi yerine (stroke genisligine bagli, buyutmesi
  // zor), net yuvarlak DOLU daireler kullaniyoruz - boyutlari stroke'tan
  // bagimsiz, "r" ile direkt ayarlanabiliyor.
  // Bu sekme eskiden uygulama ayarlarini aciyordu (anahtar ismi de
  // "Settings"ti) - artik DM listesini aciyor, ayarlara profildeki
  // carktan gidiliyor (bkz. RootNavigator.tsx AppSettingsRoute).
  DMs: [
    { tag: "circle", cx: "12", cy: "12", r: "10" },
    // Kullanici: "noktaları 3 px yapalım" - 28px gosterimde cap ~3px icin r=1.29.
    { tag: "circle", cx: "17", cy: "12", r: "1.29", dot: true },
    { tag: "circle", cx: "12", cy: "12", r: "1.29", dot: true },
    { tag: "circle", cx: "7", cy: "12", r: "1.29", dot: true },
  ],
};

function renderNodes(nodes: NodeDef[], strokeWidth: number, color: string) {
  const common = { fill: "none", stroke: color, strokeWidth, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return nodes.map((n, i) => {
    if (n.tag === "circle") {
      // "dot" - cizgi cercevesi degil, DOLU yuvarlak bir nokta (bkz.
      // Settings'in ic noktalari) - boyutu "r" ile ayarlanir, strokeWidth'ten
      // bagimsizdir.
      return n.dot ? (
        <Circle key={i} cx={n.cx} cy={n.cy} r={n.r} fill={color} stroke="none" />
      ) : (
        <Circle key={i} cx={n.cx} cy={n.cy} r={n.r} {...common} />
      );
    }
    return <Path key={i} d={n.d} {...common} />;
  });
}

let idSeq = 0;

export type TabGlowIconName = keyof typeof ICON_NODES;

interface Props {
  name: TabGlowIconName;
  size?: number;
  color: string;
  glow?: boolean;
  strokeWidth?: number;
}

/** Sekme ikonlarinin "aktifken kendi cizgilerinden isik yayma" efekti - gercek
 * bir SVG Gaussian blur ile (bkz. yukaridaki yorum), bu yuzden native'de de
 * web'deki gibi yumusak gorunuyor. `glow` false/undefined iken SADECE normal
 * ikon ciziliyor (TabBar.tsx'teki pasif durum). */
export default function TabGlowIcon({ name, size: rawSize = 22, color, glow = false, strokeWidth = 1.8 }: Props) {
  // Ekran olcegi (bkz. utils/screenScale.ts)
  const size = s(rawSize);
  const filterId = useRef(`tgi-${name}-${idSeq++}`).current;
  const nodes = ICON_NODES[name] ?? ICON_NODES.Discover;
  // 24 birimlik lucide viewBox'inin etrafinda, blur tasmasina yer birak -
  // kenarlara kirpilmasin diye.
  const MARGIN = 8;
  const VB = 24 + MARGIN * 2;
  const box = size * (VB / 24);
  // DIKKAT: Svg'nin kendisi (box) ikonun GERCEK boyutundan (size) daha
  // buyuk - blur'un kenarlara KIRPILMADAN tasabilmesi icin. Ama bu fazladan
  // alan TabBar.tsx'teki flex duzenine (ikon-yazi arasindaki bosluk)
  // YANSIMASIN diye disarida TAM OLARAK "size x size" sabit boyutunda, tasan
  // icerigi KIRPMAYAN (overflow "visible", RN'in zaten varsayilani) bir
  // kap var - Svg bu kabin icinde ortalanip gorsel olarak tasiyor, ama
  // komsu Text (etiket) hala sanki ikon TAM OLARAK size kadarmis gibi
  // konumlaniyor.
  // (size-box)/2 negatif - Svg'yi, buyuk olan "box" kadar yerine TAM OLARAK
  // ortalayan sabit bir offset (RN'de "position:absolute" verilince
  // alignItems/justifyContent artik ETKILI OLMUYOR, elle hesaplamak gerekiyor).
  const offset = (size - box) / 2;
  return (
    <View style={{ width: size, height: size }}>
      <Svg
        width={box}
        height={box}
        viewBox={`${-MARGIN} ${-MARGIN} ${VB} ${VB}`}
        style={{ position: "absolute", left: offset, top: offset }}
      >
        {glow && (
          <>
            <Defs>
              <Filter id={filterId} x="-120%" y="-120%" width="340%" height="340%">
                <FeGaussianBlur stdDeviation={1.7} />
              </Filter>
            </Defs>
            <G filter={`url(#${filterId})`} opacity={0.95}>
              {renderNodes(nodes, strokeWidth + 1.4, color)}
            </G>
          </>
        )}
        {renderNodes(nodes, strokeWidth, color)}
      </Svg>
    </View>
  );
}

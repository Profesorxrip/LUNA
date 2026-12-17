import React from "react";
import Svg, { Circle, G, Path } from "react-native-svg";

interface Props {
  size?: number;
  color?: string;
  /** "arched": kalcadan tekme yemis, bel yay gibi, bas geride (oda ekranindaki
   *  "+" paneli). "launched": one dogru firlamis (sohbetteki "atildi" bilgi
   *  kutusu). Ikisinde de bot kisinin kalcasina deger. */
  variant?: "arched" | "launched";
}

// Kisinin govde/kol/bacak cizgileri (24'luk cizim alaninda).
const BODY: Record<NonNullable<Props["variant"]>, { head: [number, number]; lines: string[] }> = {
  arched: {
    head: [13.9, 3.3],
    lines: ["M14 11.6c1.7-1.5 2.3-3.6 1.6-5.6", "M15.6 6.2l3.9-2.3", "M15.6 6.2l-4.3-.5", "M14 11.6l4.4 1.6-.8 4.8", "M14 11.6l2.2 4.4-1.8 3.8"],
  },
  launched: {
    head: [20.7, 5.5],
    lines: ["M13.6 11.6c2.2-.4 4.2-1.8 5.2-4", "M18.6 7.8l3.7 2.9", "M18.6 7.8l-3.5-2.9", "M13.6 11.6l4.6 1.8-.8 4.8", "M13.6 11.6l2.4 4.4-1.8 3.8"],
  },
};

/** "Odadan atma" ikonu - bir bot, kisinin kalcasina tekme atiyor. Hazir
 * ikon kutuphanelerinde boyle bir ikon olmadigi icin elle cizildi. */
export default function KickIcon({ size = 24, color = "#F5F5F7", variant = "arched" }: Props) {
  const body = BODY[variant];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {/* Bot: burnu sag-yukari bakar, burnu kisinin kalcasinda. */}
      <G transform="translate(-0.9 11.6) rotate(-35) scale(0.7)">
        <Path d="M1 0h5.5v7l5.2 2.1c1.4.6 2.3 1.9 2.3 3.4V14H1z" fill={color} stroke={color} strokeWidth={1.2} strokeLinejoin="round" />
      </G>
      <Circle cx={body.head[0]} cy={body.head[1]} r={2} fill={color} />
      {body.lines.map((d) => (
        <Path key={d} d={d} stroke={color} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </Svg>
  );
}

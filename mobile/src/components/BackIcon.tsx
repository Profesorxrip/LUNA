import React from "react";
import { ChevronLeft } from "../scaled/lucide";

interface Props {
  size?: number;
  color?: string;
}

/** Uygulamadaki TEK "geri" ikonu: cercevesiz, sade aci isareti (‹).
 * Kullanici secimi - eskiden bazi ekranlarda daire icinde ok, bazilarinda
 * baska bir aci isareti vardi. Geri tusu nerede olursa olsun bu kullanilir. */
export default function BackIcon({ size = 28, color = "#FFFFFF" }: Props) {
  return <ChevronLeft size={size} color={color} strokeWidth={2.2} />;
}

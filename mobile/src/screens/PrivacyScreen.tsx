import React from "react";
import { useTranslation } from "react-i18next";
import InfoScreen from "./InfoScreen";
import { getLegalTexts } from "../legal";

interface Props {
  onBack?: () => void;
}

// Metinler src/legal/<dil>.ts dosyalarinda - secili uygulama dilinde gosterilir.
export default function PrivacyScreen({ onBack }: Props) {
  const { i18n } = useTranslation();
  const texts = getLegalTexts(i18n.language);
  return <InfoScreen title={texts.privacyTitle} sections={texts.privacy} onBack={onBack} />;
}

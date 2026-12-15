import React from "react";
import { useTranslation } from "react-i18next";
import InfoScreen from "./InfoScreen";
import { getGuide } from "../guide";

interface Props {
  onBack?: () => void;
}

// Ayarlar > Kullanim Kilavuzu. Metinler src/guide/<dil>.ts dosyalarinda -
// secili uygulama dilinde gosterilir (yasal metinlerle ayni sayfa duzeni).
export default function GuideScreen({ onBack }: Props = {}) {
  const { t, i18n } = useTranslation();
  return <InfoScreen title={t("profile.userGuideTitle")} sections={getGuide(i18n.language)} onBack={onBack} />;
}

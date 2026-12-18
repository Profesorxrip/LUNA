import i18n from "../i18n";

/** Ekran okuyucu (VoiceOver / TalkBack) icin dugme adi. Sadece simgeden
 * olusan dugmelerde kullanilir: a11y("back") -> "Geri". Bilesenin icinde
 * useTranslation olmasina gerek kalmasin diye dogrudan i18n'den okur. */
export function a11y(key: string): string {
  return i18n.t(`a11y.${key}`);
}

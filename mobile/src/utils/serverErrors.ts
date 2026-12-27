import i18n from "../i18n";

// Sunucunun gonderdigi hata yazilari Turkce harfsiz ve yalnizca Turkce
// (orn. "Cok hizli mesaj gonderiyorsun."). Burada bilinen her yazi bir
// ceviri anahtarina eslenir; kullanici kendi dilinde, duzgun yazilmis
// halini gorur. Bilinmeyen yazi oldugu gibi kalir.
const SERVER_ERROR_KEYS: Record<string, string> = {
  "Cok fazla arama denemesi, biraz bekle.": "tooMany",
  "Cok fazla deneme, biraz bekle.": "tooMany",
  "Cok fazla istek, biraz bekle.": "tooMany",
  "Cok fazla oda acildi, biraz bekle.": "tooMany",
  "Cok fazla rapor, biraz bekle.": "tooMany",
  "Cok hizli deniyorsun, biraz bekle.": "tooMany",
  "Çok fazla deneme, biraz bekle.": "tooMany",
  "Cok hizli mesaj gonderiyorsun.": "tooFastMessage",
  "Gecersiz gizlilik degeri.": "invalid",
  "Gecersiz hiz.": "invalid",
  "Gecersiz isim.": "invalid",
  "Gecersiz istek.": "invalid",
  "Gecersiz kullanici.": "invalid",
  "Gecersiz medya kaynagi.": "invalid",
  "Gecersiz oy.": "invalid",
  "Gecersiz playback degeri.": "invalid",
  "accessToken gerekli.": "invalid",
  "Begenilemedi, tekrar dene.": "generic",
  "Begenilenler alinamadi.": "generic",
  "GIF olusturulamadi.": "generic",
  "GIF yuklenemedi.": "generic",
  "Gecmis alinamadi.": "generic",
  "Gorunurluk degistirilemedi.": "generic",
  "Grup olusturulamadi.": "generic",
  "Istatistikler alinamadi.": "generic",
  "Kaldirilamadi.": "generic",
  "Konusma acilamadi.": "generic",
  "Platform istatistikleri alinamadi.": "generic",
  "Sayi alinamadi.": "generic",
  "Sunucu yapilandirilmamis.": "generic",
  "Veriler hazırlanamadı, tekrar dene.": "generic",
  "Mesaj gonderilemedi.": "generic",
  "Bir odada degilsin.": "notInRoom",
  "Once bir odaya katil.": "notInRoom",
  "Oda bulunamadi.": "roomNotFound",
  "Oda bulunamadi. Kodu kontrol et.": "roomNotFoundCode",
  "Bu islemi sadece lider/moderator yapabilir.": "leaderOnly",
  "Sadece lider ayarlari degistirebilir.": "leaderOnly",
  "Sadece lider oynatma hizini degistirebilir.": "leaderOnly",
  "Sadece lider secebilir.": "leaderOnly",
  "Lider/moderator sohbete yazmani kapatti.": "chatBanned",
  "Once giris yapmalisin.": "loginRequired",
  "Giriş yapmalısın.": "loginRequired",
  "Bu odaya katilmak icin giris yapmalisin.": "loginRequired",
  "Gecersiz oturum.": "loginRequired",
  "Hesabin uzaklastirildi.": "accountBanned",
  "Bu odadan atildin, tekrar katilamazsin.": "kickedFromRoom",
  "Bu oda sadece odadakilerin arkadaslarina acik.": "roomFriendsOnly",
  "Bu oda sadece yakinindaki (150 km) kullanicilara acik.": "roomNearbyOnly",
  "Bu kisi davet almiyor.": "noInvites",
  "Bu kisi sadece arkadaslarindan davet aliyor.": "invitesFriendsOnly",
  "Bu kisi odadan atildi, sadece lider ya da moderator tekrar davet edebilir.": "inviteKicked",
  "Bu kisiye cok fazla davet gonderdin, biraz bekle.": "inviteTooMany",
  "Bu kisiyi davet edemezsin.": "cannotInvite",
  "Bu arama artik gecerli degil.": "callInvalid",
  "Bu aramada degilsin.": "callInvalid",
  "Bu arama baska bir cihazinda acildi.": "callOtherDevice",
  "Bu kisi zaten aramada.": "userInCall",
  "Kullanici su an baska bir aramada.": "userInCall",
  "Bu kullanıcı aramaları kabul etmiyor.": "callsOff",
  "Kendini arayamazsin.": "selfCall",
  "Zaten bir aramadasin.": "alreadyInCall",
  "Kullanici su an cevrimdisi.": "userOffline",
  "Kullanici bulunamadi.": "userNotFound",
  "Grup bulunamadi.": "groupNotFound",
  "Aktif bir oylama yok.": "noActiveVote",
  "Bu modda oylama yok.": "noVoteInMode",
  "Bu ozellik bu modda/odada kullanilamaz.": "featureUnavailable",
  "Bu ozellik sadece 'Sadece Oynat' modunda kullanilabilir.": "featureUnavailable",
  "Bu ozellik senin icin gecerli degil.": "featureUnavailable",
  "Henuz oynayan video yok.": "noVideoPlaying",
  "Su an oynatilan bir video yok.": "noVideoPlaying",
  "Donulecek video yok.": "noPreviousVideo",
  "Geri donulecek video yok.": "noPreviousVideo",
  "Su an konusma iznin yok.": "noSpeakPermission",
};

export function translateServerError(text: string): string {
  const key = SERVER_ERROR_KEYS[text];
  return key ? i18n.t(`serverErrors.${key}`) : text;
}

/** Sunucu cevabindaki (ack) "error" yazisini yerinde cevirir. */
export function translateAckArgs(args: unknown[]): void {
  for (const a of args) {
    if (a && typeof a === "object" && typeof (a as { error?: unknown }).error === "string") {
      (a as { error: string }).error = translateServerError((a as { error: string }).error);
    }
  }
}

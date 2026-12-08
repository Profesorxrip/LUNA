// LUNA SPINNER AYARLARI
// ----------------------
// Uygulamadaki her yukleniyor gostergesi (spinner) asagidaki gruplardan
// birine ait. Bir grubun spinner'ini degistirmek icin sadece o satirdaki
// harfi degistir:
//   "A" = Yorunge   - beyazdan maviye donen ince halka
//   "B" = Hilal     - kendi etrafinda donen ince hilal
//   "C" = Yildizlar - LUNA logosundaki 3 yildiz sirayla parliyor
// (bkz. Spinner.tsx)

export type SpinnerVariant = "A" | "B" | "C";

export const SPINNER_PLACES = {
  // Uygulama ilk acilirken (oturum kontrol edilirken) ortadaki buyuk spinner
  acilis: "C",
  // Sayfa yuklenirken: Kesfet, Arkadaslar, Mesajlar, Grup sohbeti, DM,
  // Oda onizleme, Engellenenler, Istatistik
  sayfaYukleniyor: "C",
  // Giris ekrani: Google/Twitch/Spotify/GitHub/X butonlari, e-posta kodu
  // gonder/dogrula butonlari
  girisButonlari: "A",
  // Profili kaydet (ust sagdaki ok) ve gonderi paylas butonu
  kaydetButonlari: "A",
  // Profil fotografi / kapak fotografi yuklenirken
  fotoYukleme: "A",
  // Gonder butonlari: odada resim gonderme, DM ve grupta sesli mesaj
  // gonderme, medya gonderme penceresi
  gonderButonlari: "A",
  // Odadaki video yuklenirken (tamponlanirken) videonun ORTASINDA, DRM'li
  // oynatici acilirken
  videoYukleniyor: "B",
  // Medya acilirken: foto buyutulurken, galeri, oynatma
  // listesi / gecmis / begenilenler, YouTube basligi alinirken
  medyaAcilirken: "A",
  // Indirme: foto/video indir, dosya mesaji indir, DM bilgi sayfasindaki
  // dosyalar
  indirme: "A",
  // Konum: konum ara, konumumu bul, gonderiye konum eklerken
  konum: "A",
  // Cikartma / GIF olustururken
  cikartmaGif: "A",
  // Profil sayfasindaki baglanti testi satirlari
  baglantiTesti: "A",
} satisfies Record<string, SpinnerVariant>;

export type SpinnerPlace = keyof typeof SPINNER_PLACES;

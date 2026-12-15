import type { InfoSection } from "../screens/InfoScreen";

// Ayarlar > Kullanim Kilavuzu metni. Diger diller ayni siradaki ayni
// basliklari cevirir (bkz. index.ts).
const guide: InfoSection[] = [
  {
    heading: "LUNA nedir?",
    body: "LUNA'da arkadaşlarınla aynı videoyu aynı anda izler, izlerken yazışır ve sesli konuşursun. Herkes kendi telefonundan izler ama video hepinizde aynı saniyede oynar.",
  },
  {
    heading: "Oda açmak",
    body: "Alt ortadaki + düğmesine dokun, izlemek istediğin içeriği seç. Oda hemen açılır ve sen odanın lideri olursun. Açılan odalar Keşif sayfasında görünür.",
  },
  {
    heading: "Odaya katılmak ve davet etmek",
    body: "Keşif sayfasında bir odaya dokunarak katılabilirsin. Kendi odana arkadaş çağırmak için oda içindeki davet düğmesini kullan; davet arkadaşına bildirim olarak gider.",
  },
  {
    heading: "Oda ayarları",
    body: "Oda içindeki çark simgesinden odaya kimlerin girebileceğini (herkes, yakındakiler, arkadaşlar, yalnızca davetliler) ve videoyu kimin yöneteceğini seçersin. Her odada aynı ayarla başlamak için Ayarlar > Oda Ayarları sayfasını kullan.",
  },
  {
    heading: "Sesli sohbet",
    body: "Oda içinde mikrofon düğmesine dokunarak konuşmaya başlarsın. Lider mikrofonları herkese açabilir ya da kapatabilir. Sohbet sesini ve video sesini ayrı ayrı kısabilirsin.",
  },
  {
    heading: "Arkadaşlar, mesajlar ve aramalar",
    body: "Arkadaşlar sekmesinden kişi arayıp arkadaşlık isteği gönderirsin. Mesajlar sekmesinden birebir ya da grup halinde yazışır, sesli ve görüntülü arama yaparsın.",
  },
  {
    heading: "Profil ve gönderiler",
    body: "Profilinde fotoğrafını, kapak resmini ve hakkında yazını düzenlersin. Yazı, fotoğraf, video ya da anket paylaşabilir, her gönderiyi kimlerin göreceğini seçebilirsin.",
  },
  {
    heading: "Gizlilik ve bildirimler",
    body: "Ayarlar > Gizlilik sayfasından sana kimlerin mesaj atabileceğini, arayabileceğini ve davet gönderebileceğini belirlersin. Ayarlar > Bildirim sayfasından istemediğin bildirimleri kapatır, rahatsız etme saatlerini ayarlarsın.",
  },
  {
    heading: "Rahatsız eden biri olursa",
    body: "Kişinin profilindeki menüden onu engelleyebilir ya da şikâyet edebilirsin. Engellediğin kişi sana yazamaz, seni arayamaz ve davet gönderemez. Engellediklerini Ayarlar > Gizlilik > Engellenenler sayfasında görürsün.",
  },
];

export default guide;

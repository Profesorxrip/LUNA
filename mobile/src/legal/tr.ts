import type { LegalTexts } from "./types";

const tr: LegalTexts = {
  privacyTitle: "GİZLİLİK POLİTİKASI",
  privacy: [
    {
      heading: "Hangi verileri topluyoruz",
      body:
        "Giriş yaparken kullandığın e-posta adresini ya da bağladığın hesabın (Google, Twitch, Spotify, GitHub veya X) temel bilgilerini (e-posta, ad, profil fotoğrafı) Supabase üzerinden saklıyoruz. LUNA'da şifre kullanılmaz: e-posta ile girişte adresine tek kullanımlık bir kod gönderilir, bu kod saklanmaz. Profilinde doldurduğun isim, kullanıcı adı, biyografi ve profil fotoğrafı; paylaştığın gönderiler, fotoğraflar ve videolar; katıldığın/oluşturduğun odalar, oda sohbeti ve özel mesajların (DM); arkadaşlık istekleri ve arkadaş listen; bildirim tercihlerin; IP adresinden tahmin edilen ülke bilgin de bizde tutulur. Ayarlar'daki \"Konumu Gizle\" kapalıysa IP adresinden tahmin edilen il bilgin de saklanır ve oda haritasında konumun diğer katılımcılara görünür; açıksa (varsayılan) bunlar yapılmaz. \"Yakındakiler\" özelliğinde ise telefonunun konumu yalnızca 150 km mesafe hesabı için kullanılır: kaydedilmez, kimseye gösterilmez ve \"Konumu Gizle\" bu özelliği kapatmaz. Bu özelliği kendin Yakındakiler'e oda açarak ya da oradaki bir odaya girerek kullanırsın.",
    },
    {
      heading: "Verilerini nasıl kullanıyoruz",
      body:
        "Bu veriler sadece LUNA'nın temel özelliklerini çalıştırmak için kullanılır: profilini göstermek, odalarda ve DM'lerde mesajlaşmanı sağlamak, arkadaşlık sistemini yürütmek ve (izin verirsen) bildirim göndermek. Verilerini reklam amacıyla satmıyor veya üçüncü taraflarla paylaşmıyoruz.",
    },
    {
      heading: "Kullandığımız alt yapı sağlayıcıları",
      body:
        "Hesap, veritabanı ve dosya depolama altyapımız Supabase üzerinde çalışır. Oda içi sesli sohbet ile sesli ve görüntülü aramalar doğrudan cihazlar arasında (WebRTC) kurulur; ses ve görüntü sunucularımızda saklanmaz. Bazı ağlarda bağlantı kurulabilmesi için şifreli ses/görüntü, içeriğini göremeyen bir aktarım sunucusundan (TURN) geçebilir. Push bildirimleri Expo'nun bildirim servisi üzerinden gönderilir. Bu sağlayıcılar yalnızca LUNA'nın onlara ilettiği kadar veri görür ve kendi gizlilik politikalarına tabidir.",
    },
    {
      heading: "Verilerinin kontrolü",
      body:
        "Profilindeki gizlilik ayarlarından biyografini, istatistiklerini, gönderilerini, geçmişini ve çevrimiçi durumunu kimlerin görebileceğini sen belirlersin. Ayarlar > Bildirimler'den hangi bildirimleri alacağını seçebilirsin. Ayarlar ekranındaki \"Hesabı Sil\" seçeneğiyle hesabını ve ona bağlı tüm verileri (profil, mesajlar, arkadaşlıklar, yüklediğin fotoğraf ve videolar) kalıcı ve geri alınamaz şekilde silebilirsin.",
    },
    {
      heading: "Bize ulaş",
      body: "Gizlilikle ilgili sorularının için Ayarlar > Bize Ulaşın üzerinden bize yazabilirsin.",
    },
  ],
  termsTitle: "HİZMET KOŞULLARI",
  terms: [
    {
      heading: "Kabul",
      body:
        "LUNA'yı kullanarak bu Hizmet Koşulları'nı kabul etmiş olursun. Koşulları kabul etmiyorsan uygulamayı kullanmamalısın.",
    },
    {
      heading: "Hesabın",
      body:
        "Hesap oluştururken verdiğin bilgilerin doğru olmasından sen sorumlusun. Hesabının güvenliğinden (e-posta adresin ve bağlı giriş yöntemlerin) sen sorumlusun - şüpheli bir aktivite fark edersen bize Ayarlar > Bize Ulaşın üzerinden haber ver.",
    },
    {
      heading: "Kullanım kuralları",
      body:
        "LUNA'da başka kullanıcılara taciz, nefret söylemi veya tehdit içeren davranışlarda bulunamaz; yasa dışı içerik paylaşamaz, başkalarının hesaplarını veya telif haklarını ihlal edemez, uygulamayı kötüye kullanamaz (spam, dolandırıcılık, botlar) veya başkalarının kişisel bilgilerini izinsiz paylaşamazsın. Yetişkin içeriği yalnızca 18 yaşından büyük kullanıcılar görüntüleyebilir. Bu kurallara uymayan hesaplar askıya alınabilir veya kalıcı olarak silinebilir.",
    },
    {
      heading: "Paylaşılan içerik",
      body:
        "Oda içinde paylaştığın video/içerik linklerinin, gönderilerinin ve sohbet mesajlarının sorumluluğu sana aittir. LUNA, üçüncü taraf platformlardan (YouTube, Netflix, Spotify vb.) gelen içeriği barındırmaz, yalnızca senkronizasyon ve sohbeti sağlar - bu platformların kendi kullanım şartları da geçerlidir.",
    },
    {
      heading: "Hesabın sonlandırılması",
      body:
        "Ayarlar ekranındaki \"Hesabı Sil\" seçeneğiyle hesabını istediğin zaman kapatabilirsin. Kurallarımızı ciddi veya tekrarlayan şekilde ihlal eden hesapları biz de sonlandırabiliriz.",
    },
    {
      heading: "Sorumluluk sınırı",
      body:
        "LUNA, hizmeti \"olduğu gibi\" sunar; kesintisiz veya hatasız çalışacağını garanti etmeyiz. Üçüncü taraf platformların (giriş sağlayıcıları, paylaşılan video kaynakları) kendi hizmetlerindeki aksaklıklardan sorumlu değiliz.",
    },
    {
      heading: "Değişiklikler",
      body: "Bu koşulları zaman zaman güncelleyebiliriz. Önemli değişikliklerde uygulama içinden haberdar ederiz.",
    },
    {
      heading: "Bize ulaş",
      body: "Hizmet koşullarıyla ilgili sorularının için Ayarlar > Bize Ulaşın üzerinden bize yazabilirsin.",
    },
  ],
};

export default tr;

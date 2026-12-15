import type { LegalTexts } from "./types";

const az: LegalTexts = {
  privacyTitle: "MƏXFİLİK SİYASƏTİ",
  privacy: [
    {
      heading: "Hansı məlumatları toplayırıq",
      body:
        "Daxil olarkən istifadə etdiyin e-poçt ünvanını və ya bağladığın hesabın (Google, Twitch, Spotify, GitHub və ya X) əsas məlumatlarını (e-poçt, ad, profil şəkli) Supabase üzərində saxlayırıq. LUNA-da parol istifadə olunmur: e-poçtla daxil olarkən ünvanına birdəfəlik kod göndərilir, bu kod saxlanmır. Profilində doldurduğun ad, istifadəçi adı, bioqrafiya və profil şəkli; paylaşdığın göndərişlər, şəkillər və videolar; qatıldığın/yaratdığın otaqlar, otaq çatı və şəxsi mesajların (DM); dostluq sorğuları və dost siyahın; bildiriş seçimlərin; IP ünvanından təxmin edilən ölkə məlumatın da bizdə saxlanır. Ayarlar-dakı \"Məkan\" (məkanı gizlət) seçimi bağlıdırsa, IP ünvanından təxmin edilən şəhər məlumatın da saxlanır və otaq xəritəsində məkanın digər iştirakçılara görünür; açıqdırsa (susmaya görə), bunların heç biri olmur. \"Yaxınlıqdakılar\" funksiyasında isə telefonunun məkanı yalnız 150 km məsafə hesabı üçün istifadə olunur: saxlanmır, heç kimə göstərilmir və \"Məkan\" seçimi bu funksiyanı söndürmür. Bu funksiyadan özün Yaxınlıqdakılar bölməsində otaq açmaqla və ya orada olan bir otağa qoşulmaqla istifadə edirsən.",
    },
    {
      heading: "Məlumatlarını necə istifadə edirik",
      body:
        "Bu məlumatlar yalnız LUNA-nın əsas funksiyalarını işlətmək üçün istifadə olunur: profilini göstərmək, otaqlarda və DM-lərdə yazışmanı təmin etmək, dostluq sistemini işlətmək və (icazə versən) bildiriş göndərmək. Məlumatlarını reklam məqsədilə satmırıq və üçüncü tərəflərlə paylaşmırıq.",
    },
    {
      heading: "İstifadə etdiyimiz infrastruktur provayderləri",
      body:
        "Hesab, verilənlər bazası və fayl saxlama infrastrukturumuz Supabase üzərində işləyir. Otaq daxili səsli çat, həmçinin səsli və görüntülü zənglər birbaşa cihazlar arasında (WebRTC) qurulur; səs və görüntü serverlərimizdə saxlanmır. Bəzi şəbəkələrdə əlaqənin qurula bilməsi üçün şifrələnmiş səs/görüntü məzmununu görməyən bir ötürücü serverdən (TURN) keçə bilər. Push bildirişləri Expo-nun bildiriş xidməti vasitəsilə göndərilir. Bu provayderlər yalnız LUNA-nın onlara ötürdüyü qədər məlumat görür və öz məxfilik siyasətlərinə tabedir.",
    },
    {
      heading: "Məlumatlarının idarə olunması",
      body:
        "Profilindəki məxfilik ayarlarından bioqrafiyanı, statistikanı, göndərişləri, tarixçəni və onlayn statusunu kimlərin görə biləcəyini özün təyin edirsən. Ayarlar > Bildirişlər bölməsindən hansı bildirişləri alacağını seçə bilərsən. Ayarlar ekranındakı \"Hesabı Sil\" seçimi ilə hesabını və ona bağlı bütün məlumatları (profil, mesajlar, dostluqlar, yüklədiyin şəkil və videolar) həmişəlik və geri qaytarılmaz şəkildə silə bilərsən.",
    },
    {
      heading: "Bizimlə əlaqə",
      body: "Məxfiliklə bağlı suallarınla bağlı Ayarlar > Bizimlə Əlaqə vasitəsilə bizə yaza bilərsən.",
    },
  ],
  termsTitle: "XİDMƏT ŞƏRTLƏRİ",
  terms: [
    {
      heading: "Qəbul",
      body:
        "LUNA-dan istifadə etməklə bu Xidmət Şərtlərini qəbul etmiş olursan. Şərtləri qəbul etmirsənsə, tətbiqdən istifadə etməməlisən.",
    },
    {
      heading: "Hesabın",
      body:
        "Hesab yaradarkən verdiyin məlumatların doğru olmasına görə özün məsuliyyət daşıyırsan. Hesabının təhlükəsizliyinə (e-poçt ünvanın və bağlı giriş üsulların) görə də özün məsuliyyət daşıyırsan - şübhəli fəaliyyət görsən, bizə Ayarlar > Bizimlə Əlaqə vasitəsilə xəbər ver.",
    },
    {
      heading: "İstifadə qaydaları",
      body:
        "LUNA-da digər istifadəçilərə qarşı təcavüz, nifrət nitqi və ya təhdid xarakterli davranışlar edə bilməzsən; qeyri-qanuni məzmun paylaşa, başqalarının hesablarını və ya müəllif hüquqlarını pozala, tətbiqdən sui-istifadə edə (spam, fırıldaqçılıq, botlar) və ya başqalarının şəxsi məlumatlarını icazəsiz paylaşa bilməzsən. Yetkinlərə aid məzmunu yalnız 18 yaşdan yuxarı istifadəçilər görə bilər. Bu qaydalara əməl etməyən hesablar dayandırıla və ya həmişəlik silinə bilər.",
    },
    {
      heading: "Paylaşılan məzmun",
      body:
        "Otaqda paylaşdığın video/məzmun linklərinə, göndərişlərinə və çat mesajlarına görə məsuliyyət sənə aiddir. LUNA üçüncü tərəf platformalardan (YouTube, Netflix, Spotify və s.) gələn məzmunu saxlamır, yalnız sinxronizasiya və çatı təmin edir - bu platformaların öz istifadə şərtləri də qüvvədədir.",
    },
    {
      heading: "Hesabın bağlanması",
      body:
        "Ayarlar ekranındakı \"Hesabı Sil\" seçimi ilə hesabını istədiyin vaxt bağlaya bilərsən. Qaydalarımızı ciddi və ya təkrarlanan şəkildə pozan hesabları biz də bağlaya bilərik.",
    },
    {
      heading: "Məsuliyyətin məhdudlaşdırılması",
      body:
        "LUNA xidməti \"olduğu kimi\" təqdim edir; fasiləsiz və ya xətasız işləyəcəyinə zəmanət vermirik. Üçüncü tərəf platformaların (giriş provayderləri, paylaşılan video mənbələri) öz xidmətlərindəki nasazlıqlara görə məsuliyyət daşımırıq.",
    },
    {
      heading: "Dəyişikliklər",
      body: "Bu şərtləri zaman-zaman yeniləyə bilərik. Əhəmiyyətli dəyişikliklərdə tətbiqin daxilindən məlumat veririk.",
    },
    {
      heading: "Bizimlə əlaqə",
      body: "Xidmət şərtləri ilə bağlı suallarınla bağlı Ayarlar > Bizimlə Əlaqə vasitəsilə bizə yaza bilərsən.",
    },
  ],
};

export default az;

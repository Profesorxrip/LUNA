/* GECICI TANI eklentisi - sebep bulununca kaldirilacak.
 *
 * Gercek uygulama (APK) acilirken cokuyorsa nedenini gormenin baska yolu
 * yok. Bu eklenti Android acilis dosyasina kucuk bir "cokme yakalayici"
 * ekler: uygulama cokerken hata metnini sunucudaki /tani adresine yollar
 * (en fazla 6 sn bekler), sonra normal sekilde kapanir. */
const { withMainApplication, withGradleProperties } = require("expo/config-plugins");

const SUNUCU = "https://luna-28pb.onrender.com/tani";

const KOD = `
    // GECICI TANI: cokme nedenini sunucuya bildir
    val oncekiYakalayici = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { thread, hata ->
      try {
        val yazi = java.io.StringWriter()
        hata.printStackTrace(java.io.PrintWriter(yazi))
        val metin = android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL + " Android " + android.os.Build.VERSION.RELEASE + " [" + thread.name + "]\\n" + yazi.toString()
        val gonderici = Thread {
          try {
            val baglanti = java.net.URL("${SUNUCU}").openConnection() as java.net.HttpURLConnection
            baglanti.requestMethod = "POST"
            baglanti.connectTimeout = 5000
            baglanti.readTimeout = 5000
            baglanti.doOutput = true
            baglanti.setRequestProperty("Content-Type", "text/plain; charset=utf-8")
            baglanti.outputStream.use { it.write(metin.toByteArray(Charsets.UTF_8)) }
            baglanti.responseCode
            baglanti.disconnect()
          } catch (e: Throwable) {
          }
        }
        gonderici.start()
        gonderici.join(6000)
      } catch (e: Throwable) {
      }
      oncekiYakalayici?.uncaughtException(thread, hata)
    }
`;

module.exports = function withCokmeTanisi(config) {
  // Yayin surumundeki kod kucultme (R8) cokme suphelilerinden biri: kapat.
  config = withGradleProperties(config, (cfg) => {
    const ad = "android.enableMinifyInReleaseBuilds";
    cfg.modResults = cfg.modResults.filter((satir) => !(satir.type === "property" && satir.key === ad));
    cfg.modResults.push({ type: "property", key: ad, value: "false" });
    return cfg;
  });
  return withMainApplication(config, (cfg) => {
    const isaret = "super.onCreate()";
    if (!cfg.modResults.contents.includes("GECICI TANI") && cfg.modResults.contents.includes(isaret)) {
      cfg.modResults.contents = cfg.modResults.contents.replace(isaret, isaret + KOD);
    }
    return cfg;
  });
};

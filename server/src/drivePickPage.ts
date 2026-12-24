/** Google Drive'dan video secme sayfasi (SERVER_URL/drive/pick).
 *
 * Uygulama bu sayfayi telefonun GERCEK tarayicisinda acar (uygulama ici
 * pencerede Google girisine Google izin vermez). Akis:
 *  1. Kullanici Google ile giris yapar; istenen izin YALNIZCA "drive.file"
 *     (uygulama sadece kullanicinin SECTIGI dosyaya erisir).
 *  2. Google'in kendi dosya secme penceresi (Picker) acilir, video secilir.
 *  3. Kullanici ONAYLARSA dosya "baglantiya sahip herkes goruntuleyebilir"
 *     yapilir (odadakiler izleyebilsin diye) ve uygulamaya geri donulur.
 *
 * Google erisim anahtari adresin "#" kismiyla gelir: sunucuya HIC ulasmaz,
 * yalnizca bu sayfada (tarayicida) kullanilir ve bir yere kaydedilmez.
 *
 * Gerekli ortam degiskenleri (gizli degil, Google panelinden alinir):
 *  GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_API_KEY, GOOGLE_DRIVE_APP_ID */

type Strings = {
  title: string;
  info: string;
  start: string;
  confirmTitle: string;
  confirmBody: string;
  confirmYes: string;
  dontAsk: string;
  cancel: string;
  pickAgain: string;
  working: string;
  error: string;
  notVideo: string;
  notConfigured: string;
};

const TEXT: Record<string, Strings> = {
  tr: {
    title: "Google Drive'dan video seç",
    info: "LUNA yalnızca seçtiğin dosyaya erişir. Drive'ındaki diğer dosyaları göremez.",
    start: "Google ile devam et",
    confirmTitle: "Paylaşım açılsın mı?",
    confirmBody: "“{name}” bağlantıya sahip herkes tarafından izlenebilir olacak. Odadakilerin izleyebilmesi için bu gerekli.",
    confirmYes: "Paylaş ve odaya ekle",
    dontAsk: "Bir daha sorma",
    cancel: "Vazgeç",
    pickAgain: "Başka video seç",
    working: "Hazırlanıyor…",
    error: "Bir sorun oluştu. Tekrar dene.",
    notVideo: "Bu dosya bir video değil.",
    notConfigured: "Google Drive bağlantısı henüz ayarlanmadı.",
  },
  en: {
    title: "Choose a video from Google Drive",
    info: "LUNA can only access the file you choose. It cannot see your other Drive files.",
    start: "Continue with Google",
    confirmTitle: "Turn on sharing?",
    confirmBody: "“{name}” will be viewable by anyone with the link. This is needed so people in the room can watch it.",
    confirmYes: "Share and add to room",
    dontAsk: "Don't ask again",
    cancel: "Cancel",
    pickAgain: "Choose another video",
    working: "Preparing…",
    error: "Something went wrong. Try again.",
    notVideo: "This file is not a video.",
    notConfigured: "Google Drive is not set up yet.",
  },
  de: {
    title: "Video aus Google Drive auswählen",
    info: "LUNA kann nur auf die Datei zugreifen, die du auswählst. Deine anderen Drive-Dateien bleiben unsichtbar.",
    start: "Mit Google fortfahren",
    confirmTitle: "Freigabe aktivieren?",
    confirmBody: "„{name}“ kann dann von allen mit dem Link angesehen werden. Das ist nötig, damit die Personen im Raum es sehen können.",
    confirmYes: "Freigeben und zum Raum hinzufügen",
    dontAsk: "Nicht mehr fragen",
    cancel: "Abbrechen",
    pickAgain: "Anderes Video auswählen",
    working: "Wird vorbereitet…",
    error: "Etwas ist schiefgelaufen. Versuche es erneut.",
    notVideo: "Diese Datei ist kein Video.",
    notConfigured: "Google Drive ist noch nicht eingerichtet.",
  },
  fr: {
    title: "Choisir une vidéo dans Google Drive",
    info: "LUNA n’accède qu’au fichier que tu choisis. Tes autres fichiers Drive restent invisibles.",
    start: "Continuer avec Google",
    confirmTitle: "Activer le partage ?",
    confirmBody: "« {name} » sera visible par toute personne disposant du lien. C’est nécessaire pour que les personnes du salon puissent la regarder.",
    confirmYes: "Partager et ajouter au salon",
    dontAsk: "Ne plus demander",
    cancel: "Annuler",
    pickAgain: "Choisir une autre vidéo",
    working: "Préparation…",
    error: "Un problème est survenu. Réessaie.",
    notVideo: "Ce fichier n’est pas une vidéo.",
    notConfigured: "Google Drive n’est pas encore configuré.",
  },
  es: {
    title: "Elige un vídeo de Google Drive",
    info: "LUNA solo puede acceder al archivo que elijas. No puede ver tus otros archivos de Drive.",
    start: "Continuar con Google",
    confirmTitle: "¿Activar el uso compartido?",
    confirmBody: "“{name}” podrá verlo cualquier persona que tenga el enlace. Es necesario para que quienes están en la sala puedan verlo.",
    confirmYes: "Compartir y añadir a la sala",
    dontAsk: "No volver a preguntar",
    cancel: "Cancelar",
    pickAgain: "Elegir otro vídeo",
    working: "Preparando…",
    error: "Algo salió mal. Inténtalo de nuevo.",
    notVideo: "Este archivo no es un vídeo.",
    notConfigured: "Google Drive aún no está configurado.",
  },
  ru: {
    title: "Выберите видео из Google Диска",
    info: "LUNA получает доступ только к выбранному файлу. Остальные файлы на Диске ей не видны.",
    start: "Продолжить с Google",
    confirmTitle: "Открыть доступ?",
    confirmBody: "«{name}» сможет посмотреть любой, у кого есть ссылка. Это нужно, чтобы участники комнаты могли смотреть видео.",
    confirmYes: "Открыть доступ и добавить в комнату",
    dontAsk: "Больше не спрашивать",
    cancel: "Отмена",
    pickAgain: "Выбрать другое видео",
    working: "Подготовка…",
    error: "Что-то пошло не так. Попробуйте ещё раз.",
    notVideo: "Этот файл не является видео.",
    notConfigured: "Google Диск ещё не настроен.",
  },
  ar: {
    title: "اختر فيديو من Google Drive",
    info: "يمكن لـ LUNA الوصول فقط إلى الملف الذي تختاره، ولا يمكنه رؤية ملفاتك الأخرى.",
    start: "المتابعة باستخدام Google",
    confirmTitle: "هل تريد تفعيل المشاركة؟",
    confirmBody: "سيتمكن أي شخص لديه الرابط من مشاهدة «{name}». هذا ضروري ليتمكن الموجودون في الغرفة من المشاهدة.",
    confirmYes: "شارك وأضف إلى الغرفة",
    dontAsk: "لا تسأل مرة أخرى",
    cancel: "إلغاء",
    pickAgain: "اختر فيديو آخر",
    working: "جارٍ التحضير…",
    error: "حدث خطأ ما. حاول مرة أخرى.",
    notVideo: "هذا الملف ليس فيديو.",
    notConfigured: "لم يتم إعداد Google Drive بعد.",
  },
  az: {
    title: "Google Drive-dan video seç",
    info: "LUNA yalnız seçdiyin fayla daxil ola bilir. Drive-dakı digər fayllarını görə bilmir.",
    start: "Google ilə davam et",
    confirmTitle: "Paylaşım açılsın?",
    confirmBody: "“{name}” keçidi olan hər kəs tərəfindən izlənilə biləcək. Otaqdakıların izləyə bilməsi üçün bu lazımdır.",
    confirmYes: "Paylaş və otağa əlavə et",
    dontAsk: "Bir daha soruşma",
    cancel: "Ləğv et",
    pickAgain: "Başqa video seç",
    working: "Hazırlanır…",
    error: "Xəta baş verdi. Yenidən cəhd et.",
    notVideo: "Bu fayl video deyil.",
    notConfigured: "Google Drive bağlantısı hələ qurulmayıb.",
  },
  el: {
    title: "Επίλεξε βίντεο από το Google Drive",
    info: "Το LUNA έχει πρόσβαση μόνο στο αρχείο που επιλέγεις. Δεν βλέπει τα υπόλοιπα αρχεία σου στο Drive.",
    start: "Συνέχεια με Google",
    confirmTitle: "Ενεργοποίηση κοινής χρήσης;",
    confirmBody: "Το «{name}» θα μπορεί να το δει οποιοσδήποτε έχει τον σύνδεσμο. Αυτό χρειάζεται για να το δουν όσοι είναι στο δωμάτιο.",
    confirmYes: "Κοινή χρήση και προσθήκη στο δωμάτιο",
    dontAsk: "Να μην ερωτηθώ ξανά",
    cancel: "Ακύρωση",
    pickAgain: "Επιλογή άλλου βίντεο",
    working: "Προετοιμασία…",
    error: "Κάτι πήγε στραβά. Δοκίμασε ξανά.",
    notVideo: "Αυτό το αρχείο δεν είναι βίντεο.",
    notConfigured: "Το Google Drive δεν έχει ρυθμιστεί ακόμη.",
  },
  ku: {
    title: "Ji Google Drive vîdyoyekê hilbijêre",
    info: "LUNA tenê dikare bigihîje pelê ku tu hildibijêrî. Pelên te yên din ên Drive nabîne.",
    start: "Bi Google re bidomîne",
    confirmTitle: "Parvekirin were vekirin?",
    confirmBody: "“{name}” dê ji aliyê her kesê ku lînk pê re ye were temaşekirin. Ji bo ku kesên di odeyê de temaşe bikin ev pêwîst e.",
    confirmYes: "Parve bike û li odeyê zêde bike",
    dontAsk: "Careke din nepirse",
    cancel: "Betal bike",
    pickAgain: "Vîdyoyeke din hilbijêre",
    working: "Tê amadekirin…",
    error: "Tiştek xelet çû. Dîsa biceribîne.",
    notVideo: "Ev pel ne vîdyo ye.",
    notConfigured: "Girêdana Google Drive hê nehatiye sazkirin.",
  },
};

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Uygulamaya donus adresi: yalnizca uygulamanin kendi semalari kabul edilir
 * (baska bir siteye yonlendirme yapilamasin). */
export function isAllowedDriveReturn(url: string): boolean {
  return /^(luna|exp|exps):\/\/[^\s<>"']{0,400}$/i.test(url);
}

export interface DrivePickConfig {
  clientId: string;
  apiKey: string;
  appId: string;
}

export function drivePickConfigFromEnv(): DrivePickConfig {
  return {
    clientId: (process.env.GOOGLE_DRIVE_CLIENT_ID || "").trim(),
    apiKey: (process.env.GOOGLE_DRIVE_API_KEY || "").trim(),
    appId: (process.env.GOOGLE_DRIVE_APP_ID || "").trim(),
  };
}

/** skipConfirm: kullanici daha once "Bir daha sorma"yi isaretlediyse
 * (tercih uygulamada saklanir) onay ekrani atlanir. */
export function renderDrivePickPage(config: DrivePickConfig, langRaw: string, returnRaw: string, skipConfirm = false): string {
  const asked = langRaw.slice(0, 2).toLowerCase();
  const lang = TEXT[asked] ? asked : "en";
  const t = TEXT[lang];
  const configured = Boolean(config.clientId && config.apiKey && config.appId);
  const ret = isAllowedDriveReturn(returnRaw) ? returnRaw : "";
  // "<" kacirilir: yapilandirma metni <script> icinden cikamasin.
  const cfg = JSON.stringify({ ...config, ret, lang, skip: skipConfirm, all: TEXT }).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(t.title)}</title>
<style>
  html,body{margin:0;height:100%;background:#0B0F1A;color:#fff;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
  .wrap{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:28px;box-sizing:border-box;text-align:center}
  h1{font-size:21px;margin:0 0 12px}
  p{font-size:15px;line-height:1.5;color:rgba(255,255,255,.75);margin:0 0 22px;max-width:340px}
  button{font:inherit;font-size:16px;font-weight:600;border:0;border-radius:14px;height:50px;width:100%;max-width:340px;margin-bottom:10px;cursor:pointer}
  .main{background:#fff;color:#0B0F1A}
  .ghost{background:rgba(255,255,255,.12);color:#fff}
  .err{color:#FF8A8A}
  label{display:flex;align-items:center;gap:10px;font-size:15px;color:rgba(255,255,255,.85);margin:0 0 18px;cursor:pointer}
  input[type=checkbox]{width:22px;height:22px;accent-color:#fff}
  [hidden]{display:none!important}
</style>
</head>
<body>
<div class="wrap">
  <h1 id="title">${esc(configured ? t.title : t.notConfigured)}</h1>
  <p id="body">${configured ? esc(t.info) : ""}</p>
  <label id="dontAskRow" hidden><input type="checkbox" id="dontAsk"><span id="dontAskText"></span></label>
  <button id="main" class="main"${configured ? "" : " hidden"}>${esc(t.start)}</button>
  <button id="alt" class="ghost" hidden></button>
  <button id="cancel" class="ghost">${esc(t.cancel)}</button>
</div>
<script>
(function () {
  var CFG = ${cfg};
  var $ = function (id) { return document.getElementById(id); };
  // Dil, Google'a gidip gelirken sekmede saklanir (donuste adreste dil yok).
  var lang = CFG.lang;
  try {
    if (/[?&]lang=/.test(location.search)) sessionStorage.setItem("lunaDriveLang", lang);
    else lang = sessionStorage.getItem("lunaDriveLang") || lang;
  } catch (e) {}
  var T = CFG.all[lang] || CFG.all.en;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.title = T.title;
  $("cancel").textContent = T.cancel;
  $("main").textContent = T.start;
  var SCOPE = "https://www.googleapis.com/auth/drive.file";
  // Donus adresi Google'a gidip gelirken sekmede saklanir.
  if (CFG.ret) { try { sessionStorage.setItem("lunaDriveRet", CFG.ret); sessionStorage.setItem("lunaDriveSkip", CFG.skip ? "1" : ""); } catch (e) {} }
  var skip = CFG.skip;
  if (!CFG.ret) { try { skip = sessionStorage.getItem("lunaDriveSkip") === "1"; } catch (e) {} }
  var ret = CFG.ret;
  if (!ret) { try { ret = sessionStorage.getItem("lunaDriveRet") || ""; } catch (e) {} }
  if (!/^(luna|exp|exps):\\/\\//i.test(ret)) ret = "";
  function back(params) {
    if (!ret) { $("cancel").hidden = true; return; }
    location.href = ret + (ret.indexOf("?") === -1 ? "?" : "&") + params;
  }
  function show(title, body, isError) {
    $("title").textContent = title;
    $("body").textContent = body || "";
    $("body").className = isError ? "err" : "";
  }
  $("cancel").onclick = function () { back("cancel=1"); };
  if (!CFG.clientId || !CFG.apiKey || !CFG.appId) { show(T.notConfigured, "", false); return; }
  // Uygulamaya donus adresi yoksa (sayfa uygulamanin disindan acilmis)
  // hicbir sey yapilmaz: giris de, paylasim da baslamaz.
  if (!ret) { show(T.error, "", true); $("main").hidden = true; $("cancel").hidden = true; return; }
  show(T.title, T.info, false);

  var hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  var token = hash.get("access_token");
  var state = hash.get("state");
  var saved = "";
  try { saved = sessionStorage.getItem("lunaDriveState") || ""; } catch (e) {}
  // Anahtar adres cubugunda kalmasin.
  if (location.hash) history.replaceState(null, "", location.pathname);

  function signIn() {
    var s = Math.random().toString(36).slice(2) + Date.now().toString(36);
    try { sessionStorage.setItem("lunaDriveState", s); } catch (e) {}
    location.href = "https://accounts.google.com/o/oauth2/v2/auth?response_type=token" +
      "&client_id=" + encodeURIComponent(CFG.clientId) +
      "&redirect_uri=" + encodeURIComponent(location.origin + location.pathname) +
      "&scope=" + encodeURIComponent(SCOPE) +
      "&state=" + encodeURIComponent(s);
  }
  $("main").onclick = signIn;
  if (hash.get("error")) { show(T.error, "", true); return; }
  // Giris yapilmamis ya da istek bu sekmeden baslamamis: baslangic ekrani kalir.
  if (!token || !state || state !== saved) return;

  var picked = null;
  function openPicker() {
    show(T.title, T.working);
    $("main").hidden = true;
    $("alt").hidden = true;
    $("dontAskRow").hidden = true;
    var view = new google.picker.DocsView(google.picker.ViewId.DOCS_VIDEOS);
    view.setMode(google.picker.DocsViewMode.LIST);
    var picker = new google.picker.PickerBuilder()
      .addView(view)
      .setOAuthToken(token)
      .setDeveloperKey(CFG.apiKey)
      .setAppId(CFG.appId)
      .setLocale(lang)
      .setCallback(function (data) {
        if (data.action === google.picker.Action.CANCEL) { askAgain(T.title, T.info, false); return; }
        if (data.action !== google.picker.Action.PICKED || !data.docs || !data.docs[0]) return;
        var doc = data.docs[0];
        if (String(doc.mimeType || "").indexOf("video/") !== 0) { askAgain(T.notVideo, "", true); return; }
        picked = { id: String(doc.id), name: String(doc.name || "") };
        if (skip) share(); else confirmShare();
      })
      .build();
    picker.setVisible(true);
  }
  function askAgain(title, body, isError) {
    show(title, body, isError);
    $("main").hidden = false;
    $("main").textContent = T.pickAgain;
    $("main").onclick = openPicker;
    $("alt").hidden = true;
    $("dontAskRow").hidden = true;
  }
  // Paylasim YALNIZCA kullanici onaylarsa acilir.
  function confirmShare() {
    show(T.confirmTitle, T.confirmBody.replace("{name}", picked.name));
    $("main").hidden = false;
    $("main").textContent = T.confirmYes;
    $("main").onclick = share;
    $("alt").hidden = false;
    $("alt").textContent = T.pickAgain;
    $("alt").onclick = openPicker;
    $("dontAskText").textContent = T.dontAsk;
    $("dontAskRow").hidden = false;
  }
  function share() {
    $("dontAskRow").hidden = true;
    show(T.confirmTitle, T.working);
    $("main").hidden = true;
    $("alt").hidden = true;
    fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(picked.id) + "/permissions", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ role: "reader", type: "anyone" }),
    }).then(function (r) {
      if (!r.ok) throw new Error("drive " + r.status);
      back("id=" + encodeURIComponent(picked.id) + "&name=" + encodeURIComponent(picked.name) + ($("dontAsk").checked ? "&dontask=1" : ""));
    }).catch(function () {
      show(T.error, "", true);
      $("main").hidden = false;
      $("main").textContent = T.confirmYes;
      $("main").onclick = share;
      $("alt").hidden = false;
      $("alt").textContent = T.pickAgain;
      $("alt").onclick = openPicker;
      if (!skip) $("dontAskRow").hidden = false;
    });
  }
  show(T.title, T.working);
  $("main").hidden = true;
  var sc = document.createElement("script");
  sc.src = "https://apis.google.com/js/api.js";
  sc.onload = function () { gapi.load("picker", { callback: openPicker, onerror: function () { askAgain(T.error, "", true); } }); };
  sc.onerror = function () { show(T.error, "", true); };
  document.head.appendChild(sc);
})();
</script>
</body>
</html>`;
}

import type { SupabaseClient } from "@supabase/supabase-js";

/** Paylasilan profil linkinin (SERVER_URL/u/HANDLE) acildigi kucuk web
 * sayfasi. "luna://profile/HANDLE" linki SADECE uygulamasi yuklu olanlarda
 * calisiyordu; bu sayfa herkeste acilir:
 *  - Uygulama yukluyse otomatik olarak uygulamadaki profile gecer
 *    (ve "Uygulamada ac" butonu da var).
 *  - Android'de yuklu degilse ayni buton Play Store'a goturur.
 *  - WhatsApp/Telegram gibi uygulamalarda link onizlemesinde kisinin adi
 *    ve profil fotografi gorunur (Open Graph etiketleri). */

const ANDROID_PACKAGE = "com.luna.app";

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const TEXT = {
  tr: {
    title: (name: string) => `${name} LUNA'da`,
    desc: "Birlikte izlemek için LUNA'da profilime göz at.",
    open: "UYGULAMADA AÇ",
    hint: "LUNA yüklü değilse önce uygulamayı indir, sonra bu linke tekrar dokun.",
    notFound: "Bu profil bulunamadı.",
  },
  en: {
    title: (name: string) => `${name} on LUNA`,
    desc: "Check out my profile on LUNA to watch together.",
    open: "OPEN IN APP",
    hint: "If LUNA isn't installed, download the app first, then tap this link again.",
    notFound: "This profile couldn't be found.",
  },
};

export async function renderProfileLinkPage(db: SupabaseClient | null, rawHandle: string, acceptLanguage: string): Promise<{ status: number; html: string }> {
  const lang = /^\s*tr/i.test(acceptLanguage) || /(^|,)\s*tr/i.test(acceptLanguage) ? "tr" : "en";
  const t = TEXT[lang];
  const handle = rawHandle.toLowerCase();
  const validHandle = /^[a-z0-9._]{1,30}$/.test(handle);

  let profile: { name: string | null; avatar_url: string | null } | null = null;
  if (validHandle && db) {
    const { data } = await db.from("profiles").select("name, avatar_url").eq("handle", handle).maybeSingle();
    profile = (data as any) || null;
  }

  const appLink = `luna://profile/${handle}`;
  const androidLink = `intent://profile/${handle}#Intent;scheme=luna;package=${ANDROID_PACKAGE};end`;
  const name = profile?.name || `@${handle}`;
  const avatar = profile?.avatar_url || "";
  const found = !!profile;
  const title = found ? t.title(name) : "LUNA";

  const html = `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(found ? `@${handle} · ${t.desc}` : t.notFound)}">
${avatar ? `<meta property="og:image" content="${esc(avatar)}">` : ""}
<meta name="theme-color" content="#0B1220">
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;
    background:radial-gradient(120% 80% at 50% 0%,#1E2A4A 0%,#0B1220 60%,#05080F 100%);
    color:#fff;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
  .card{width:100%;max-width:360px;text-align:center}
  .logo{font-size:15px;font-weight:800;letter-spacing:6px;color:rgba(255,255,255,.75);margin-bottom:28px}
  .avatar{width:112px;height:112px;border-radius:50%;margin:0 auto 16px;padding:3px;
    background:linear-gradient(135deg,#4F8BFF,#FFFFFF)}
  .avatar div{width:100%;height:100%;border-radius:50%;background:#111827 center/cover no-repeat;
    display:flex;align-items:center;justify-content:center;font-size:42px;font-weight:700}
  h1{font-size:24px;font-weight:700;margin-bottom:4px;white-space:nowrap;overflow:hidden}
  .handle{font-size:15px;color:rgba(255,255,255,.6);margin-bottom:28px}
  .btn{display:block;width:100%;padding:15px 0;border-radius:999px;border:1.5px solid rgba(255,255,255,.85);
    background:#000;color:#fff;font-weight:800;font-size:15px;letter-spacing:1px;text-decoration:none}
  .hint{margin-top:16px;font-size:13px;line-height:18px;color:rgba(255,255,255,.55)}
</style>
</head>
<body>
<div class="card">
  <div class="logo">LUNA</div>
  ${
    found
      ? `<div class="avatar"><div style="${avatar ? `background-image:url('${esc(avatar)}')` : ""}">${avatar ? "" : esc(name.trim().charAt(0).toUpperCase())}</div></div>
  <h1>${esc(name)}</h1>
  <div class="handle">@${esc(handle)}</div>`
      : `<h1 style="margin-bottom:28px">${esc(t.notFound)}</h1>`
  }
  <a class="btn" id="open" href="${esc(appLink)}">${esc(t.open)}</a>
  <p class="hint">${esc(t.hint)}</p>
</div>
<script>
  (function(){
    // Isim her zaman TEK satir - sigmazsa yazi kuculur (uygulamadaki FitText gibi).
    var h=document.querySelector("h1");
    if(h){var f=24;while(h.scrollWidth>h.clientWidth&&f>12){f-=0.5;h.style.fontSize=f+"px";}}
    var isAndroid=/android/i.test(navigator.userAgent);
    var link=isAndroid?${JSON.stringify(androidLink)}:${JSON.stringify(appLink)};
    document.getElementById("open").setAttribute("href",link);
    ${found ? "setTimeout(function(){window.location.href=link;},300);" : ""}
  })();
</script>
</body>
</html>`;
  return { status: found ? 200 : 404, html };
}

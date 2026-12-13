import { SERVER_URL } from "../services/socket";

/** Paylasilan profil linki - "luna://" linki sadece uygulamasi yuklu olanlarda
 * aciliyordu; bu https linki herkeste acilir (sunucudaki /u/HANDLE sayfasi,
 * bkz. server/src/profileLinkPage.ts): uygulama yukluyse profile gecer. */
export function profileShareLink(handle: string): string {
  return `${SERVER_URL.replace(/\/+$/, "")}/u/${handle}`;
}

/** Uygulama ICINDE (orn. mesajda) bu linke basilinca tarayiciya gitmeden
 * dogrudan uygulamadaki profile gecmek icin "luna://profile/HANDLE"e cevirir. */
export function toInAppLink(url: string): string {
  const base = SERVER_URL.replace(/\/+$/, "");
  const m = url.startsWith(base) ? url.slice(base.length).match(/^\/u\/([A-Za-z0-9._]+)\/?$/) : null;
  return m ? `luna://profile/${m[1]}` : url;
}

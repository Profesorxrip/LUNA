import { isSafeUrl } from "./linkPreview";

// Kullanicinin verdigi bir adresten sunucunun dosya indirdigi HER yer bunu
// kullanir (sohbet fotografi +18 denetimi, site ikonu, sayfa basligi).
//
// Guvenlik: (1) ic aga / localhost'a giden adresler reddedilir, (2)
// yonlendirmeler elle izlenir ve her adim yeniden denetlenir, (3) yanit
// govdesi en fazla maxBytes kadar okunur - dev bir dosya sunucunun bellegini
// dolduramaz.

const MAX_REDIRECTS = 3;

/** Guvenli adresten yaniti getirir; adres guvenli degilse ya da yonlendirme
 * zinciri bozuksa null. Govde OKUNMAMIS doner (cagiran sinirli okumali). */
export async function safeFetch(
  rawUrl: string,
  timeoutMs: number,
  headers?: Record<string, string>
): Promise<Response | null> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  const signal = AbortSignal.timeout(timeoutMs);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!(await isSafeUrl(url))) return null;
    const res = await fetch(url.toString(), { redirect: "manual", signal, headers });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      res.body?.cancel().catch(() => {});
      if (!location) return null;
      try {
        url = new URL(location, url);
      } catch {
        return null;
      }
      continue;
    }
    return res;
  }
  return null;
}

/** Guvenli adresten en fazla maxBytes boyutunda dosya indirir. Adres guvenli
 * degilse, yanit basarisizsa ya da dosya siniri asiyorsa null doner. */
export async function safeFetchBuffer(rawUrl: string, maxBytes: number, timeoutMs: number): Promise<Buffer | null> {
  const res = await safeFetch(rawUrl, timeoutMs);
  if (!res) return null;
  if (!res.ok || !res.body) {
    res.body?.cancel().catch(() => {});
    return null;
  }
  const declared = Number(res.headers.get("content-length") || 0);
  if (declared > maxBytes) {
    res.body.cancel().catch(() => {});
    return null;
  }
  const reader = res.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

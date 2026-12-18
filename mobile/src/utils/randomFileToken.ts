/** Yuklenen dosyalarin adina eklenen UZUN rastgele parca. Sohbet dosyalari
 * herkese acik bir adresten gosterildigi icin (bkz. migration 0015/0069),
 * dosyayi koruyan tek sey adresinin TAHMIN EDILEMEMESI. Eskiden sadece 6
 * karakterdi (saat + 6 karakter denenerek bulunabilirdi); simdi 32 karakter. */
const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

export function randomFileToken(length = 32): string {
  const bytes = new Uint8Array(length);
  const secure = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (secure?.getRandomValues) {
    secure.getRandomValues(bytes);
  } else {
    // Guvenli rastgelelik yoksa (cok eski cihaz) yine de uzun bir deger uret.
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

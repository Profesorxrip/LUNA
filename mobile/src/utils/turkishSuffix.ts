// Turkce bulunma eki (-da/-de/-ta/-te) - kelimenin YAZILISINA degil
// OKUNUSUNA gore secilir. "Netflix'de" yerine "Netflix'te", "Drive'de"
// yerine "Drive'da" gibi.

// Yabanci platform adlari yazildigi gibi okunmadigi icin (Drive = "drayv",
// Twitch = "tviç") okunusa gore ek elle belirlendi.
const KNOWN: Record<string, string> = {
  youtube: "da", // yutub
  netflix: "te", // netfliks
  "prime video": "da",
  "disney+": "ta", // disni plas
  "hbo max": "ta", // maks
  twitch: "te", // tviç
  drive: "da", // drayv
  icloud: "da", // aykılaud
  spotify: "da", // spotifay
  crunchyroll: "da", // krançirol
  "vk video": "da",
  x: "te", // iks
  web: "de",
};

const BACK_VOWELS = "aıou";
const FRONT_VOWELS = "eiöü";
const HARD_CONSONANTS = "fsthçşkp";

// Turkce okunan bir kelime icin yazilisa gore kural.
function bySpelling(word: string): string {
  const w = word.toLocaleLowerCase("tr");
  let vowel = "e";
  for (let i = w.length - 1; i >= 0; i--) {
    if (BACK_VOWELS.includes(w[i])) { vowel = "a"; break; }
    if (FRONT_VOWELS.includes(w[i])) { vowel = "e"; break; }
  }
  const last = w[w.length - 1] ?? "";
  return (HARD_CONSONANTS.includes(last) ? "t" : "d") + vowel;
}

// Kesme isaretinden SONRA gelecek eki dondurur: "te", "da" ...
export function locativeSuffix(word: string): string {
  return KNOWN[word.trim().toLowerCase()] ?? bySpelling(word.trim());
}

// Sayilarin OKUNUSUNA gore ek: 3 = "üç" -> "te", 30 = "otuz" -> "da".
const ONES = ["", "de", "de", "te", "te", "te", "da", "de", "de", "da"]; // bir iki üç dört beş altı yedi sekiz dokuz
const TENS = ["", "da", "de", "da", "ta", "de", "ta", "te", "de", "da"]; // on yirmi otuz kırk elli altmış yetmiş seksen doksan
function numberSuffix(n: number): string {
  if (n === 0) return "da"; // sıfır
  if (n % 10 !== 0) return ONES[n % 10];
  if (n % 100 !== 0) return TENS[(n % 100) / 10];
  return n % 1000 !== 0 ? "de" : "de"; // yüz, bin
}

// "14:30" -> "da" (on dört otuz), "14:00" -> "te" (on dört), "09:05" -> "te".
export function timeSuffix(hhmm: string): string {
  const [h, m] = hhmm.split(":").map((x) => parseInt(x, 10));
  if (!Number.isNaN(m) && m !== 0) return numberSuffix(m);
  return numberSuffix(Number.isNaN(h) ? 0 : h);
}

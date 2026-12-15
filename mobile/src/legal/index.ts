import type { LegalTexts } from "./types";
import tr from "./tr";
import en from "./en";
import de from "./de";
import fr from "./fr";
import ar from "./ar";
import ku from "./ku";
import el from "./el";
import ru from "./ru";
import az from "./az";
import es from "./es";

const TEXTS: Record<string, LegalTexts> = { tr, en, de, fr, ar, ku, el, ru, az, es };

/** Gizlilik Politikasi ve Hizmet Kosullari metinleri - uygulamanin secili
 * dilinde (eskiden her dilde Turkce gorunuyordu). Bilinmeyen dilde Ingilizce. */
export function getLegalTexts(language: string | undefined): LegalTexts {
  const code = (language || "").split("-")[0];
  return TEXTS[code] ?? en;
}

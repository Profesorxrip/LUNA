import type { InfoSection } from "../screens/InfoScreen";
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

const guides: Record<string, InfoSection[]> = { tr, en, de, fr, ar, ku, el, ru, az, es };

// Dil kodunun ilk 2 harfine gore kilavuzu dondurur; bulunamazsa Ingilizce.
export function getGuide(lang: string): InfoSection[] {
  const code = (lang || "").slice(0, 2).toLowerCase();
  return guides[code] ?? en;
}

import i18n from "../i18n";

/**
 * Locale-aware uppercase for user-visible text.
 *
 * Turkish and Azerbaijani uppercase "i" to dotted "İ". `toUpperCase()` without a
 * locale (and `textTransform: "uppercase"` on iOS/web) produce "I" instead, and
 * Hermes' `toLocaleUpperCase` is not reliable, so "i" is mapped explicitly first.
 */
export function upper(text: string | null | undefined, lang?: string): string {
  if (text == null) return "";
  const s = String(text);
  const code = (lang ?? i18n.language ?? "").toLowerCase();
  if (code.startsWith("tr") || code.startsWith("az")) {
    return s.replace(/i/g, "İ").toUpperCase();
  }
  return s.toUpperCase();
}

export default upper;

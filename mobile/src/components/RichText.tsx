import React from "react";
import { Text, StyleSheet } from "react-native";
import AnimatedEmoji from "./AnimatedEmoji";
import { splitEmoji } from "../utils/messageText";

// WhatsApp ile ayni yazim: *kalin*, _italik_, ~ustu cizili~. Isaretin hemen
// icinde bosluk olamaz ve isaret bir kelimenin ortasinda sayilmaz
// (orn. "dosya_adi_v2" ya da "2*3*4" bicimlenmez).
const RICH_RE = /(^|[\s.,!?;:()\[\]"'])([*_~])(?=\S)([^\n]*?\S)\2(?=$|[\s.,!?;:()\[\]"'])/g;

const styles = StyleSheet.create({
  "*": { fontWeight: "700" },
  _: { fontStyle: "italic" },
  "~": { textDecorationLine: "line-through" },
});

/** Yazidaki emojileri HAREKETLI emojiyle degistirir (kullanici: emoji
 * panelindeki animasyon mesajlarda da gorunsun). <Text> icine konur. */
export function emojiNodes(text: string, size = 20, keyPrefix: string | number = "e"): React.ReactNode[] {
  if (!text) return [text];
  const parts = splitEmoji(text);
  if (!parts.some((p) => p.emoji)) return [text];
  return parts.map((p, i) => (p.emoji ? <AnimatedEmoji key={`${keyPrefix}-e${i}`} emoji={p.text} size={size} /> : p.text));
}

/** Duz yaziyi bicimli parcalara boler; <Text> icine konacak dugumler dondurur. */
export function richNodes(text: string, keyPrefix: string | number = "r"): React.ReactNode[] {
  if (!text || !/[*_~]/.test(text)) return emojiNodes(text, 20, keyPrefix);
  const out: React.ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(RICH_RE)) {
    const start = (m.index ?? 0) + m[1].length;
    if (start > last) out.push(...emojiNodes(text.slice(last, start), 20, `${keyPrefix}-p${n}`));
    out.push(
      <Text key={`${keyPrefix}-${n++}`} style={styles[m[2] as "*" | "_" | "~"]}>
        {richNodes(m[3], `${keyPrefix}-${n}n`)}
      </Text>
    );
    last = start + m[3].length + 2;
  }
  if (last < text.length) out.push(...emojiNodes(text.slice(last), 20, `${keyPrefix}-t`));
  return out;
}

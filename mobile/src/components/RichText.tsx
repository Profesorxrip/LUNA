import React from "react";
import { Text, StyleSheet } from "react-native";

// WhatsApp ile ayni yazim: *kalin*, _italik_, ~ustu cizili~. Isaretin hemen
// icinde bosluk olamaz ve isaret bir kelimenin ortasinda sayilmaz
// (orn. "dosya_adi_v2" ya da "2*3*4" bicimlenmez).
const RICH_RE = /(^|[\s.,!?;:()\[\]"'])([*_~])(?=\S)([^\n]*?\S)\2(?=$|[\s.,!?;:()\[\]"'])/g;

const styles = StyleSheet.create({
  "*": { fontWeight: "700" },
  _: { fontStyle: "italic" },
  "~": { textDecorationLine: "line-through" },
});

/** Duz yaziyi bicimli parcalara boler; <Text> icine konacak dugumler dondurur. */
export function richNodes(text: string, keyPrefix: string | number = "r"): React.ReactNode[] {
  if (!text || !/[*_~]/.test(text)) return [text];
  const out: React.ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(RICH_RE)) {
    const start = (m.index ?? 0) + m[1].length;
    if (start > last) out.push(text.slice(last, start));
    out.push(
      <Text key={`${keyPrefix}-${n++}`} style={styles[m[2] as "*" | "_" | "~"]}>
        {richNodes(m[3], `${keyPrefix}-${n}n`)}
      </Text>
    );
    last = start + m[3].length + 2;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

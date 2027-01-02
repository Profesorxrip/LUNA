# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

# Test screenshots MUST reflect reality

When building a throwaway test harness (fake socket + test `App.tsx`) to
screenshot a screen for the user, ALWAYS wrap it with the SAME real
chrome the production `App.tsx` uses for that screen (e.g. `AppBackground`,
`SafeAreaProvider`, real theme) - never a bare `<View>` with a plain
white/default background. Never strip, simplify, or omit a visual layer
"to make the test easier" on your own judgement. The user has said
explicitly: everything must reflect the real app's actual appearance, or
they cannot evaluate it properly - do not make them repeat this after
every context compaction.

# Kullaniciyla konusma kurali: "KISA MOD" (KESIN)

Kullaniciya HER ZAMAN Turkce konus. Iki mod var; kullanici adini soyleyerek
degistirir, degistirmedikce son soyledigi gecerlidir:

- **Kisa mod ACIK (varsayilan, su an ACIK):** TEK CUMLE ile cevap ver
  ("Cerceve kaldirildi, goruntu sohbette." gibi). Aciklama, liste, not,
  "telefonda denenmedi" uyarisi, teklif ya da ek soru EKLEME - kullanici
  ozellikle sormadikca. Uzun cevap kullanicinin dikkatini dagitiyor.
- **Kisa mod KAPALI** (kullanici "kisa modu kapat" derse): ayrintili,
  uzun anlatabilirsin. "Kisa modu ac" deyince tekrar tek cumleye don.

Mod degisince bu dosyadaki "su an ACIK/KAPALI" yazisini guncelle.

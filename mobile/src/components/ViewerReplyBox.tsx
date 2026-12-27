import React, { useEffect, useRef, useState } from "react";
import { View, TextInput, TouchableOpacity, Keyboard, Platform, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { Send, Smile, Check } from "lucide-react-native";
import EmojiKeyboardPanel, { PANEL_HEIGHT } from "./EmojiKeyboardPanel";
import { theme } from "../theme";
import { upper } from "../utils/upper";

export const VIEWER_EMOJI_PANEL_HEIGHT = PANEL_HEIGHT;

/** Fotograf ve video izleme ekranlarinin alt panelindeki ORTAK yanit kutusu:
 * sohbetteki mesaj cubuguyla ayni gorunumde hap kutu (emoji tusu, yazi
 * alani, gonder tusu) ve klavyenin yerine acilan emoji paneli. Yazilan
 * metin onReply(text) ile dogrudan o mesaja yanit olarak gonderilir.
 *
 * box: alt panelin icine konur. panel: ekranin (Modal'in kok gorunumu)
 * dogrudan cocugu olarak konur. typingRef: klavye/emoji paneli acikken
 * true - ekrana dokunma once dismiss() cagirmalidir. */
export function useViewerReply(onReply: ((text?: string) => void) | undefined, uri: string | null) {
  const { t } = useTranslation();
  const [replyText, setReplyText] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  // Gonderince tus kisa sure onay isaretine doner ("gitti" geri bildirimi).
  const [justSent, setJustSent] = useState(false);
  const sentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const emojiNoop = useRef(() => {}).current;
  const emojiNone = useRef<never[]>([]).current;
  useEffect(() => {
    if (!uri) {
      setReplyText("");
      setEmojiOpen(false);
      setJustSent(false);
    }
  }, [uri]);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
      if (sentTimerRef.current) clearTimeout(sentTimerRef.current);
    };
  }, []);
  // Klavye ya da emoji paneli acikken fotografa dokunmak once onlari
  // kapatir (yazarken panellerin kaybolup yazinin gozden kaybolmamasi icin).
  const typingRef = useRef(false);
  typingRef.current = emojiOpen || keyboardOpen;
  function dismiss() {
    Keyboard.dismiss();
    setEmojiOpen(false);
  }
  function sendReply() {
    const text = replyText.trim();
    if (!text || !onReply) return;
    setReplyText("");
    setEmojiOpen(false);
    Keyboard.dismiss();
    onReply(text);
    setJustSent(true);
    if (sentTimerRef.current) clearTimeout(sentTimerRef.current);
    sentTimerRef.current = setTimeout(() => setJustSent(false), 1400);
  }

  const box = onReply ? (
    // Sohbetteki mesaj cubuguyla AYNI gorunum: koyu lacivert hap kutu,
    // icinde yazi alani, sag altinda beyaz gonder tusu.
    <View style={styles.replyPill}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t("a11y.emoji")}
        onPress={() => {
          Keyboard.dismiss();
          setEmojiOpen((v) => !v);
        }}
        hitSlop={6}
        style={styles.replyEmojiBtn}
      >
        <Smile size={24} color="#E5E7EB" strokeWidth={1.9} />
      </TouchableOpacity>
      <TextInput
        style={styles.replyInput}
        value={replyText}
        onChangeText={setReplyText}
        placeholder={`${upper(t("a11y.reply"))}...`}
        placeholderTextColor={theme.textMuted}
        multiline
        maxLength={2000}
        onFocus={() => setEmojiOpen(false)}
        // Tarayicida Enter gonderir, Shift+Enter alt satira gecer.
        onKeyPress={(e) => {
          const ev = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
          if (Platform.OS === "web" && ev.key === "Enter" && !ev.shiftKey) {
            (e as unknown as { preventDefault?: () => void }).preventDefault?.();
            sendReply();
          }
        }}
        // Web'de cok satirli kutu varsayilan olarak 2 satir acilir.
        {...(Platform.OS === "web" ? { rows: 1 } : null)}
      />
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t("a11y.send")}
        style={[styles.replySendBtn, !replyText.trim() && !justSent && styles.replySendBtnOff]}
        onPress={sendReply}
        disabled={!replyText.trim()}
        hitSlop={8}
      >
        <View style={{ transform: [{ translateX: -1 }, { translateY: 1 }] }}>
          {justSent && !replyText.trim() ? (
            <Check size={22} color="#141210" strokeWidth={2.6} />
          ) : (
            <Send size={22} color="#141210" strokeWidth={2.1} />
          )}
        </View>
      </TouchableOpacity>
    </View>
  ) : null;

  const panel =
    onReply && emojiOpen ? (
      <EmojiKeyboardPanel
        emojiOnly
        onClose={() => setEmojiOpen(false)}
        onSelect={(emoji) => setReplyText((v) => v + emoji)}
        onSendSticker={emojiNoop}
        customStickers={emojiNone}
        onCreateSticker={emojiNoop}
        customGifs={emojiNone}
        onCreateGif={emojiNoop}
      />
    ) : null;

  return { box, panel, emojiOpen, typingRef, dismiss };
}

const styles = StyleSheet.create({
  // Olculer ve renkler DMScreen.tsx inputPill / input / barSendBtnAbs ile ayni.
  replyPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#15202B",
    borderRadius: 26,
    minHeight: 52,
    paddingLeft: 5,
    paddingRight: 54,
  },
  replyInput: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 14,
    lineHeight: 20,
    maxHeight: 120,
    paddingTop: 16,
    paddingBottom: 16,
    textAlignVertical: "center",
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  replyEmojiBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center", alignSelf: "flex-end", marginBottom: 5, marginRight: 10 },
  replySendBtn: { position: "absolute", right: 5, bottom: 5, width: 42, height: 42, borderRadius: 21, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  replySendBtnOff: { opacity: 0.45 },
});

import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, Linking, Share } from "react-native";
import * as Clipboard from "expo-clipboard";
import { LinearGradient } from "expo-linear-gradient";
import FontAwesome5 from "@expo/vector-icons/FontAwesome5";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import { useTranslation } from "react-i18next";
import Icon from "./Icon";
import { showAlert } from "./CustomAlert";

const TEXT = "#F5F0E6";

interface Props {
  // Gonderilecek tam metin (aciklama + link).
  text: string;
  // Sadece link - Telegram link ve aciklamayi ayri alanlarda ister.
  link: string;
  // Linksiz kisa aciklama (Telegram).
  caption: string;
  // Instagram/TikTok metni onceden dolduramadigi icin metin kopyalanir -
  // kullaniciya gosterilecek aciklama.
  instagramCopiedBody: string;
  tiktokCopiedBody: string;
}

/** "Uygulamayla paylas" satiri - WhatsApp, Telegram, Instagram, TikTok, X ve
 * cihazin kendi paylasim sayfasi ("Diger"). Oda davetinde (ShareRoomContent)
 * ve profil paylasiminda (ShareProfileContent) AYNI satir kullanilir. */
export default function ShareAppsRow({ text, link, caption, instagramCopiedBody, tiktokCopiedBody }: Props) {
  const { t } = useTranslation();

  function openWhatsapp() {
    Linking.openURL(`whatsapp://send?text=${encodeURIComponent(text)}`).catch(() =>
      showAlert(t("common.couldntOpenTitle"), t("shareRoom.whatsappNotInstalled"))
    );
  }

  function openTelegram() {
    Linking.openURL(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(caption)}`).catch(() =>
      showAlert(t("common.couldntOpenTitle"), t("shareRoom.telegramFailed"))
    );
  }

  function openSystemShare() {
    Share.share({ message: text }).catch(() => {});
  }

  // Instagram'in DM/hikaye paylasimini METIN ile ONCEDEN doldurabilecek
  // resmi bir URL semasi yok (sadece fotograf/hikaye icin var) - bu yuzden
  // metni kopyalayip uygulamayi aciyoruz, kullanici bir sohbete yapistiriyor.
  function openInstagram() {
    Clipboard.setStringAsync(text);
    Linking.openURL("instagram://").catch(() => Linking.openURL("https://instagram.com").catch(() => {}));
    showAlert(t("shareRoom.copiedTitle"), instagramCopiedBody);
  }

  // TikTok'un da (Instagram gibi) metni onceden doldurabilecek resmi bir
  // paylasim semasi yok - metni kopyalayip uygulamayi aciyoruz.
  function openTikTok() {
    Clipboard.setStringAsync(text);
    Linking.openURL("tiktok://").catch(() => Linking.openURL("https://www.tiktok.com").catch(() => {}));
    showAlert(t("shareRoom.copiedTitle"), tiktokCopiedBody);
  }

  function openX() {
    Linking.openURL(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`).catch(() =>
      showAlert(t("common.couldntOpenTitle"), t("shareRoom.xFailed"))
    );
  }

  return (
    <View style={styles.appsRow}>
      <TouchableOpacity style={styles.appButton} onPress={openWhatsapp}>
        <View style={[styles.appIconCircle, { backgroundColor: "#25D366" }]}>
          <FontAwesome5 name="whatsapp" size={22} color="#FFFFFF" />
        </View>
        <Text style={styles.appLabel}>WhatsApp</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.appButton} onPress={openTelegram}>
        <View style={[styles.appIconCircle, { backgroundColor: "#229ED9" }]}>
          <FontAwesome5 name="telegram-plane" size={22} color="#FFFFFF" />
        </View>
        <Text style={styles.appLabel}>Telegram</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.appButton} onPress={openInstagram}>
        <LinearGradient colors={["#F9CE34", "#EE2A7B", "#6228D7"]} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={styles.appIconCircle}>
          <FontAwesome5 name="instagram" size={22} color="#FFFFFF" />
        </LinearGradient>
        <Text style={styles.appLabel}>Instagram</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.appButton} onPress={openTikTok}>
        <View style={[styles.appIconCircle, styles.appIconBlack]}>
          <FontAwesome6 name="tiktok" size={20} color="#FFFFFF" />
        </View>
        <Text style={styles.appLabel}>TikTok</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.appButton} onPress={openX}>
        <View style={[styles.appIconCircle, styles.appIconBlack]}>
          <FontAwesome6 name="x-twitter" size={20} color="#FFFFFF" />
        </View>
        <Text style={styles.appLabel}>X</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.appButton} onPress={openSystemShare}>
        <View style={[styles.appIconCircle, styles.appIconDark]}>
          <Icon name="shareBox" size={22} color={TEXT} />
        </View>
        <Text style={styles.appLabel}>{t("shareRoom.other")}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  // Ekranin solundan sagina kadar yayilsin diye - "Diger" boylece en sagda kalir.
  appsRow: { flexDirection: "row", justifyContent: "space-between" },
  appButton: { alignItems: "center", gap: 6 },
  // Telefonun kendi uygulama ikonlari gibi YUVARLAK degil, kose yumusatilmis
  // kare ("squircle").
  appIconCircle: { width: 52, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  // Siyaha yakin butonlar (X, Diger) saf siyah arka planda kaybolmasin diye
  // ince beyaz bir cerceve.
  appIconDark: { backgroundColor: "#2A2A2E", borderWidth: 1, borderColor: "rgba(255,255,255,0.35)" },
  // X'in gercek marka rengi saf siyah - ekran da siyah oldugu icin ayirt
  // edilebilsin diye SADECE ince beyaz cerceve ekleniyor, arka plan gri DEGIL.
  appIconBlack: { backgroundColor: "#000000", borderWidth: 1, borderColor: "rgba(255,255,255,0.35)" },
  appLabel: { color: TEXT, fontSize: 12, fontWeight: "600" },
});

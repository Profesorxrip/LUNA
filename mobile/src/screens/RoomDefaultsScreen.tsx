import { st } from "../utils/safeTop";
import BackIcon from "../components/BackIcon";
import { s as scalePx } from "../utils/screenScale";
import { readMyPrivateColumn } from "../utils/privateSettings";
import React, { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useFonts, BebasNeue_400Regular } from "@expo-google-fonts/bebas-neue";
import Icon from "../components/Icon";
import { RoomSettingsBody } from "../components/RoomSettingsSheet";
import { showAlert } from "../components/CustomAlert";
import { supabase } from "../services/supabase";
import { getSocket } from "../services/socket";
import type { PrivacyLevel, PlaybackMode } from "../services/socket";
import { upper } from "../utils/upper";
import {
  FALLBACK_ROOM_DEFAULTS,
  RoomDefaults,
  parseRoomDefaults,
  saveRoomDefaults,
  getDefaultVolumes,
  setDefaultVoiceVolume,
  setDefaultVideoVolume,
} from "../utils/roomDefaults";

interface Props {
  onBack: () => void;
}

/** Ayarlar > Oda Ayarlari - odadaki ayarlar panelinin (RoomSettingsSheet)
 * BIREBIR aynisi, ama bir odaya degil HESABIMA bagli: burada sectiklerim
 * kendi actigim her odanin baslangic ayari olur; ses seviyeleri ve
 * "yetiskin icerigini gizle" ise girdigim her odada gecerlidir. Oda icinde
 * yine degistirilebilir - bu sayfa sadece BASLANGICI belirler. */
export default function RoomDefaultsScreen({ onBack }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [fontsLoaded] = useFonts({ BebasNeue_400Regular });
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [defaults, setDefaults] = useState<RoomDefaults>(FALLBACK_ROOM_DEFAULTS);
  const defaultsRef = useRef<RoomDefaults>(FALLBACK_ROOM_DEFAULTS);
  const [autoTranslate, setAutoTranslate] = useState(false);
  const [hideAdult, setHideAdult] = useState(true);
  const [voiceVolume, setVoiceVolume] = useState(1);
  const [videoVolume, setVideoVolume] = useState(1);

  useEffect(() => {
    getDefaultVolumes().then(({ voice, video }) => {
      setVoiceVolume(voice);
      setVideoVolume(video);
    });
    supabase.auth.getUser().then(({ data }) => {
      const userId = data.user?.id;
      if (!userId) return;
      setMyUserId(userId);
      // Once eski sutunlar (her kurulumda var), sonra yeni sutun (migration
      // 0063) - yenisi henuz uygulanmadiysa sayfa yine acilir.
      supabase
        .from("profiles")
        .select("default_auto_translate,hide_adult_content")
        .eq("id", userId)
        .maybeSingle()
        .then(({ data: profile }) => {
          if (!profile) return;
          setAutoTranslate(profile.default_auto_translate === true);
          setHideAdult(profile.hide_adult_content !== false);
        });
      readMyPrivateColumn(userId, "room_defaults")
        .then(({ data: profile }) => {
          if (!profile) return;
          const parsed = parseRoomDefaults(profile.room_defaults);
          defaultsRef.current = parsed;
          setDefaults(parsed);
        });
    });
  }, []);

  async function applyDefaults(patch: Partial<RoomDefaults>) {
    if (!myUserId) return;
    const previous = defaultsRef.current;
    const next = { ...previous, ...patch };
    defaultsRef.current = next;
    setDefaults(next);
    const ok = await saveRoomDefaults(myUserId, next);
    if (!ok) {
      defaultsRef.current = previous;
      setDefaults(previous);
      showAlert(t("userProfile.historySaveFailed"));
    }
  }

  async function applyAutoTranslate(next: boolean) {
    if (!myUserId) return;
    setAutoTranslate(next);
    const { error } = await supabase.from("profiles").update({ default_auto_translate: next }).eq("id", myUserId);
    if (error) {
      setAutoTranslate(!next);
      showAlert(t("userProfile.historySaveFailed"));
    }
  }

  // Ayarlar'daki "Yetiskin Icerigi" satiriyla AYNI kural: gostermeden once
  // yas onayi sorulur, gizlemek icin onay gerekmez (bkz. ProfileScreen.tsx).
  function applyHideAdult(next: boolean) {
    const save = (value: boolean) => {
      setHideAdult(value);
      getSocket().emit("profile:hideAdultContent", { enabled: value }, () => {});
    };
    if (!next) {
      showAlert(t("profile.adultConfirmTitle"), t("profile.adultConfirmMessage"), [
        { text: t("common.cancel"), style: "cancel" },
        { text: t("profile.adultConfirmYes"), onPress: () => save(false) },
      ]);
      return;
    }
    save(true);
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.back")} onPress={onBack} hitSlop={10} style={styles.backTouch}>
          <BackIcon color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={[styles.title, fontsLoaded && styles.titleFontLoaded]}>{upper(t("roomDefaults.title"))}</Text>
        <View style={styles.headerSpacer} />
      </View>
      <Text style={styles.note}>{t("roomDefaults.note")}</Text>
      {/* Renk ve ic bosluklar odadaki panelle AYNI (bkz. RoomSettingsSheet
          styles.sheet) - sadece surukleme tutamaci yok, cunku bu bir sayfa. */}
      <View style={[styles.panel, { paddingBottom: scalePx(30) + insets.bottom }]}>
        <ScrollView showsVerticalScrollIndicator={false}>
          <RoomSettingsBody
            isHost
            privacy={defaults.privacy}
            playbackMode={defaults.playbackMode}
            autoTranslateChat={autoTranslate}
            hideAdultContent={hideAdult}
            onChangePrivacy={(privacy: PrivacyLevel) => applyDefaults({ privacy })}
            onChangePlaybackMode={(playbackMode: PlaybackMode) => applyDefaults({ playbackMode })}
            onToggleAutoTranslate={applyAutoTranslate}
            onToggleHideAdultContent={applyHideAdult}
            micOpenToAll={defaults.micOpenToAll}
            onSetMicOpenToAll={(micOpenToAll) => applyDefaults({ micOpenToAll })}
            voiceVolume={voiceVolume}
            onVoiceVolumeChange={(v) => {
              setVoiceVolume(v);
              setDefaultVoiceVolume(v);
            }}
            videoVolume={videoVolume}
            onVideoVolumeChange={(v) => {
              setVideoVolume(v);
              setDefaultVideoVolume(v);
            }}
          />
        </ScrollView>
      </View>
    </View>
  );
}

// Ust kisim PrivacySettingsScreen.tsx ile AYNI olculer (ayni alt-ekran ailesi).
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "transparent" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingTop: st(54),
    paddingBottom: 14,
  },
  backTouch: { width: 36, height: 36, alignItems: "flex-start", justifyContent: "center" },
  headerSpacer: { width: 36 },
  title: { color: "#FFFFFF", fontSize: 16, fontWeight: "800", letterSpacing: 0.3 },
  titleFontLoaded: { fontFamily: "BebasNeue_400Regular", fontWeight: "400", fontSize: 22, letterSpacing: 1.4 },
  note: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 12.5,
    fontWeight: "500",
    lineHeight: 17,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  panel: {
    flex: 1,
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    backgroundColor: "#122238",
    paddingTop: 18,
  },
});

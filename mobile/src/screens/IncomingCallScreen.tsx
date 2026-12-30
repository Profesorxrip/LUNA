import React, { useEffect, useRef, useState } from "react";
import { s as scalePx } from "../utils/screenScale";
import { View, Text, StyleSheet, Animated, PanResponder, TouchableOpacity, Vibration } from "react-native";
import { useAudioPlayer } from "expo-audio";
import { useTranslation } from "react-i18next";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Phone } from "../scaled/lucide";
import { MicrophoneIcon as MicrophoneOutline } from "../scaled/heroOutline";
import { VideoLineIcon } from "../components/CustomIcons";
import { LocalCallVideo } from "./VideoCallScreen";
import { theme } from "../theme";
import Avatar from "../components/Avatar";
import AppBackground from "../components/AppBackground";
import type { DMPeer } from "./DMScreen";

interface Props {
  peer: DMPeer;
  peerAvatarUrl: string | null;
  // Gelen arama goruntulu mu - ustteki yazi buna gore degisir.
  isVideo?: boolean;
  // Devam eden bir GRUP aramasina cagriliyorsak, aramada zaten olanlarin
  // adlari (bos ise normal bire bir arama).
  groupMemberNames?: string[];
  onAccept: () => void;
  onDecline: () => void;
  // Gelen GORUNTULU aramada, cevaplamadan once kendi kameranin on izlemesi
  // (WhatsApp'taki gibi). Karsi taraf bu sirada seni GORMEZ - baglanti
  // ancak kabul edince kurulur. Buradaki tuslarla kamerayi kapatir ya da
  // sessize alirsan arama o sekilde baslar.
  preview?: {
    stream: MediaStream | null;
    cameraOn: boolean;
    micOn: boolean;
    mirrored: boolean;
    onToggleCamera: () => void;
    onToggleMic: () => void;
    onFlipCamera: () => void;
  };
}

// Kaydirma mesafeleri - DMScreen.tsx'teki yanitlama (reply) kaydirmasiyla
// AYNI mantik: elin ortadaki tutamaci sola/saga ittigi mesafe, tetiklenme
// esigi ve en fazla gidebilecegi nokta.
// Serit 400 genisligindeydi, 390 genisligindeki ekrandan TASIYORDU (iki ucu
// kesik gorunuyordu). 340 yapildi; tutamacin gidebilecegi en uzak nokta ve
// esik de seridin icinde kalacak sekilde ayni oranda kisaltildi.
const SWIPE_TRIGGER = scalePx(85);
const SWIPE_MAX = scalePx(130);
const HANDLE_SIZE = 72;

/** Gelen arama ekrani (sesli, goruntulu, grup) - gercek aramaya baglidir
 * (bkz. CallEngineContext.tsx). Ortadaki tutamaci kirmiziya (reddet) ya da
 * yesile (kabul et) kaydirarak ya da uclardaki ikonlara dokunarak
 * yanitlanir. Goruntulu aramada, cevaplamadan once kendi kameranin on
 * izlemesi ve kamera / mikrofon / cevir tuslari gosterilir. */
export default function IncomingCallScreen({ peer, peerAvatarUrl, isVideo, groupMemberNames, onAccept, onDecline, preview }: Props) {
  const { t } = useTranslation();
  // Kamera goruntusu ekrani dolduruyor mu (kamera acik ve akis geldi).
  const showCamera = !!preview && !!preview.stream && preview.cameraOn;
  const isGroup = !!groupMemberNames && groupMemberNames.length > 0;
  // Zil sesi + titresim: ekran acik kaldigi surece (cevaplanana, reddedilene
  // ya da arama dusene kadar) doner. Telefon sessizdeyse ses calmaz, sadece
  // titrer. Ses dosyasi sifirdan uretildi (assets/sounds/ringtone.wav).
  const ringPlayer = useAudioPlayer(require("../../assets/sounds/ringtone.wav"));
  useEffect(() => {
    try {
      ringPlayer.loop = true;
      ringPlayer.play();
    } catch {
      // ses calinamadiysa arama yine de cevaplanabilir
    }
    Vibration.vibrate([0, 700, 1300], true);
    return () => {
      Vibration.cancel();
      try {
        ringPlayer.pause();
      } catch {
        // oynatici zaten kapanmis olabilir
      }
    };
  }, [ringPlayer]);
  const translateX = useRef(new Animated.Value(0)).current;
  // Tutamacin GERCEK ikon rengi (stroke) - Animated.Value interpolate'i
  // sadece style prop'larini (transform/backgroundColor) animasyonlu
  // GUNCELLEYEBILIR, lucide ikonunun "color" prop'u duz bir string bekler -
  // bu yuzden esigi gecince NORMAL state ile degistiriliyor (surekli degil,
  // sadece bolge degisince render tetikleniyor).
  const [handleZone, setHandleZone] = useState<"left" | "center" | "right">("center");

  useEffect(() => {
    const id = translateX.addListener(({ value }) => {
      const next = value <= -SWIPE_MAX ? "left" : value >= SWIPE_MAX ? "right" : "center";
      setHandleZone((prev) => (prev === next ? prev : next));
    });
    return () => translateX.removeListener(id);
  }, [translateX]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, g) => Math.abs(g.dx) > 6,
      onPanResponderMove: (_evt, g) => {
        translateX.setValue(Math.max(-SWIPE_MAX, Math.min(SWIPE_MAX, g.dx)));
      },
      onPanResponderRelease: (_evt, g) => {
        if (g.dx >= SWIPE_TRIGGER) {
          onAccept();
          return;
        }
        if (g.dx <= -SWIPE_TRIGGER) {
          onDecline();
          return;
        }
        Animated.spring(translateX, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
      },
    })
  ).current;

  const declineOpacity = translateX.interpolate({
    inputRange: [-SWIPE_TRIGGER, 0],
    outputRange: [1, 0.45],
    extrapolate: "clamp",
  });
  const acceptOpacity = translateX.interpolate({
    inputRange: [0, SWIPE_TRIGGER],
    outputRange: [0.45, 1],
    extrapolate: "clamp",
  });
  // Tutamacin icindeki ikonun donusu - sol ucta "Reddet" ikonuyla (135deg),
  // sag ucta "Kabul Et" ikonuyla (0deg, dondurulmemis) AYNI acida duruyor -
  // ama SADECE tutamac GERCEKTEN o ikonun UZERINE gelince (SWIPE_MAX, yani
  // gidebilecegi en uc nokta), tetiklenme esigi (SWIPE_TRIGGER) gecilir
  // gecilmez DEGIL.
  const handleIconRotate = translateX.interpolate({
    inputRange: [-SWIPE_MAX, 0, SWIPE_MAX],
    outputRange: ["135deg", "90deg", "0deg"],
    extrapolate: "clamp",
  });
  // Tutamac her zaman beyaz kalir - renk degisimi arkaplanda degil,
  // SADECE icindeki ikonun kendisinde: en uca gelince yesil/kirmizi olur.
  const handleIconColor = handleZone === "right" ? "#22C55E" : handleZone === "left" ? theme.danger : theme.bg;

  return (
    <View style={styles.screen}>
      <AppBackground />
      {showCamera && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <LocalCallVideo stream={preview!.stream!} mirrored={preview!.mirrored} />
          {/* Yazilar ve tuslar goruntunun ustunde okunakli kalsin */}
          <View style={styles.cameraShade} />
        </View>
      )}

      <Text style={styles.statusTop}>{t(isGroup ? "dm.incomingGroupCallStatus" : isVideo ? "dm.incomingVideoCallStatus" : "dm.incomingCallStatus")}</Text>

      <View style={styles.center}>
        <Text style={styles.name}>{peer.name}</Text>
        {!!peer.handle && <Text style={styles.handle}>@{peer.handle}</Text>}
        {isGroup && (
          <Text style={styles.groupMembers} numberOfLines={2}>
            {t("dm.incomingGroupMembers", { names: groupMemberNames!.join(", ") })}
          </Text>
        )}
        <View style={styles.avatarWrap}>
          {!showCamera && <Avatar name={peer.name} avatarUrl={peerAvatarUrl} size={128} ring={false} />}
        </View>
      </View>

      {!!preview && (
        <View style={styles.previewRow}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("a11y.cameraToggle")}
            accessibilityState={{ selected: preview.cameraOn }}
            style={[styles.previewButton, preview.cameraOn && styles.previewButtonActive]}
            onPress={preview.onToggleCamera}
          >
            <VideoLineIcon size={21} color={preview.cameraOn ? theme.bg : "#FFFFFF"} strokeWidth={2.5} />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("a11y.microphone")}
            accessibilityState={{ selected: !preview.micOn }}
            style={[styles.previewButton, !preview.micOn && styles.previewButtonActive]}
            onPress={preview.onToggleMic}
          >
            <MicrophoneOutline size={22} color={!preview.micOn ? theme.danger : "#FFFFFF"} strokeWidth={2.4} />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("a11y.flipCamera")}
            style={[styles.previewButton, !preview.cameraOn && { opacity: 0.4 }]}
            disabled={!preview.cameraOn}
            onPress={preview.onFlipCamera}
          >
            <MaterialCommunityIcons name="camera-flip-outline" size={scalePx(24)} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.swipeWrap}>
        <View style={styles.track}>
          {/* Kaydirmanin YANINDA dokunarak da yanitlanabilir - ekran okuyucu
              kullananlar ve kaydiramayanlar icin (iki ucu da gercek tus). */}
          <Animated.View style={[styles.trackIcon, { opacity: declineOpacity }]}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.decline")} onPress={onDecline} hitSlop={14}>
              <View style={{ transform: [{ rotate: "135deg" }] }}>
                <Phone size={30} color={theme.danger} />
              </View>
            </TouchableOpacity>
          </Animated.View>
          <Animated.View style={[styles.trackIcon, { opacity: acceptOpacity }]}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("a11y.accept")} onPress={onAccept} hitSlop={14}>
              <Phone size={30} color="#22C55E" />
            </TouchableOpacity>
          </Animated.View>
          <Animated.View
            style={[styles.dragHandle, { transform: [{ translateX }] }]}
            {...pan.panHandlers}
          >
            <Animated.View style={{ transform: [{ rotate: handleIconRotate }] }}>
              <Phone size={36} color={handleIconColor} />
            </Animated.View>
          </Animated.View>
        </View>
        <Text style={styles.swipeHint}>{t(preview && !preview.cameraOn ? "dm.acceptWithoutVideo" : "dm.swipeToAnswer")}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "transparent" },
  center: { flex: 1, alignItems: "center", gap: 6 },
  name: { color: theme.text, fontSize: 35, fontWeight: "700", marginTop: 14 },
  handle: { color: theme.textMuted, fontSize: 14 },
  dragHandle: {
    position: "absolute",
    top: 4,
    left: "50%",
    marginLeft: -HANDLE_SIZE / 2,
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
    borderRadius: HANDLE_SIZE / 2,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  statusTop: { color: theme.textMuted, fontSize: 15, textAlign: "center", paddingTop: 60 },
  swipeWrap: { alignItems: "center", gap: 14, paddingBottom: 72 },
  track: {
    width: 340,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(255,255,255,0.12)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 22,
  },
  trackIcon: { alignItems: "center", justifyContent: "center" },
  groupMembers: { color: theme.textMuted, fontSize: 14, textAlign: "center", marginTop: 8, paddingHorizontal: 32 },
  cameraShade: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.28)" },
  previewRow: { flexDirection: "row", justifyContent: "center", gap: 22, paddingBottom: 26 },
  previewButton: {
    width: 56,
    height: 56,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  previewButtonActive: { backgroundColor: "#FFFFFF" },
  swipeHint: { color: theme.textMuted, fontSize: 13, fontWeight: "600" },
});

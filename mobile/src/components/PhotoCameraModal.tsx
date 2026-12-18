import { a11y } from "../utils/a11y";
import React, { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Modal } from "react-native";
import { CameraView, useCameraPermissions, useMicrophonePermissions } from "expo-camera";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Image as ImageIcon } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import Icon from "./Icon";
import CameraFilmstrip, { type FilmstripPickedAsset } from "./CameraFilmstrip";
import { showAlert } from "./CustomAlert";
import { formatDuration } from "../utils/format";

interface Props {
  visible: boolean;
  onClose: () => void;
  // Deklansorle cekilen ya da seritten secilen fotograf
  onPhoto: (uri: string) => void;
  // Sol alttaki galeri ikonu / serit yukari kaydirilinca
  onOpenGallery: () => void;
  // Verilirse Fotograf/Video mod secici gorunur ve video da cekilebilir
  // (mesajlardaki kameranin AYNISI, en fazla 60 sn).
  onVideo?: (uri: string) => void;
}

/** Kullanici: "kamera ikonuna basinca da mesajlar kisminda acilan kamera
 * kismi acilsin" - DMScreen.tsx'teki hizli kamera ekraninin (quickCamera*)
 * BIREBIR AYNI gorunumu; DMScreen'e dokunmamak icin ayri bilesen. onVideo
 * verilmezse SADECE fotograf modu var ve seritte sadece fotograflar
 * listelenir; verilirse Video modu ve videolar da eklenir.
 * Gonderi ekrani bir <Modal> oldugu icin bu da <Modal> icinde aciliyor. */
export default function PhotoCameraModal({ visible, onClose, onPhoto, onOpenGallery, onVideo }: Props) {
  const { t } = useTranslation();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [facing, setFacing] = useState<"back" | "front">("back");
  const [flash, setFlash] = useState<"off" | "on">("off");
  const [capturing, setCapturing] = useState(false);
  const [mode, setMode] = useState<"photo" | "video">("photo");
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [micPermission, requestMicPermission] = useMicrophonePermissions();
  const videoEnabled = !!onVideo;

  useEffect(() => {
    if (!visible) return;
    setReady(false);
    setFacing("back");
    setFlash("off");
    setCapturing(false);
    setMode("photo");
    setRecording(false);
    if (permission?.granted) return;
    (async () => {
      const res = await requestPermission();
      if (!res.granted) {
        onClose();
        showAlert(t("dm.permissionRequiredTitle"), t("dm.cameraPermissionRequiredBody"));
      }
    })();
  }, [visible]);

  // expo-camera web'de "onCameraReady" ilk kareden ONCE de tetiklenebiliyor
  // - DMScreen handleQuickPhotoShutterPress ile AYNI, birkac deneme.
  async function handleShutter() {
    if (capturing || !ready) return;
    setCapturing(true);
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const photo = await cameraRef.current?.takePictureAsync({ quality: 0.8 });
        if (photo?.uri) {
          setCapturing(false);
          onPhoto(photo.uri);
          return;
        }
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
    setCapturing(false);
  }

  // DMScreen handleQuickVideoShutterPress ile AYNI: ilk basis kaydi baslatir,
  // ikinci basis durdurur (recordAsync stopRecording'de/60 sn'de cozulur).
  async function handleVideoShutter() {
    if (!ready) return;
    if (recording) {
      cameraRef.current?.stopRecording();
      return;
    }
    if (!micPermission?.granted) {
      const res = await requestMicPermission();
      if (!res.granted) {
        showAlert(t("dm.permissionRequiredTitle"), t("dm.cameraPermissionRequiredBody"));
        return;
      }
    }
    setRecording(true);
    setElapsedSec(0);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    try {
      const video = await cameraRef.current?.recordAsync({ maxDuration: 60 });
      if (video?.uri) onVideo?.(video.uri);
    } catch {
      // kayit basarisiz/iptal - ekran acik kalir, tekrar denenebilir
    } finally {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setRecording(false);
    }
  }

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current);
  }, []);

  function handlePickAsset(asset: FilmstripPickedAsset) {
    if (asset.type === "image") onPhoto(asset.uri);
    else if (asset.type === "video" && onVideo) onVideo(asset.uri);
  }

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.overlay}>
        {permission?.granted && (
          <CameraView
            ref={cameraRef}
            style={styles.cameraView}
            facing={facing}
            flash={flash}
            mode={mode === "video" ? "video" : "picture"}
            onCameraReady={() => setReady(true)}
          />
        )}
        <View style={styles.topBar}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("close")} style={styles.roundBtn} onPress={onClose} hitSlop={10}>
            <Icon name="close" size={28} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("flash")} style={styles.roundBtn} onPress={() => setFlash((f) => (f === "off" ? "on" : "off"))} hitSlop={10}>
            <Ionicons name={flash === "on" ? "flash-outline" : "flash-off-outline"} size={26} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        {recording && (
          <View style={styles.recTimerWrap} pointerEvents="none">
            <View style={styles.recTimerPill}>
              <View style={styles.recDot} />
              <Text style={styles.recTimerText}>{formatDuration(elapsedSec)}</Text>
            </View>
          </View>
        )}
        <View style={styles.filmstripWrap} pointerEvents="box-none">
          <CameraFilmstrip visible={visible} photosOnly={!videoEnabled} onOpenGallery={onOpenGallery} onPickAsset={handlePickAsset} />
        </View>
        <View style={styles.bottomBar}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("gallery")} style={styles.roundBtn} onPress={onOpenGallery} hitSlop={10}>
            <ImageIcon size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("shutter")}
            style={[styles.shutterOuter, mode === "video" && styles.shutterOuterVideo]}
            onPress={mode === "video" ? handleVideoShutter : handleShutter}
            disabled={!ready || (mode === "photo" && capturing)}
            hitSlop={8}
          >
            <View
              style={[
                styles.shutterInner,
                mode === "video" && styles.shutterInnerVideo,
                capturing && styles.shutterInnerActive,
                recording && styles.shutterInnerRecording,
              ]}
            />
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("flipCamera")}
            style={styles.roundBtn}
            onPress={() => setFacing((f) => (f === "back" ? "front" : "back"))}
            disabled={recording}
            hitSlop={10}
          >
            <MaterialCommunityIcons name="camera-flip-outline" size={26} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        <View style={styles.modeRow}>
          {videoEnabled && (
            <TouchableOpacity onPress={() => !recording && setMode("video")} hitSlop={10}>
              <Text style={[styles.modeText, mode === "video" && styles.modeTextActive]}>{t("dm.cameraModeVideo")}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={() => !recording && setMode("photo")} hitSlop={10}>
            <Text style={[styles.modeText, mode === "photo" && styles.modeTextActive]}>{t("dm.cameraModePhoto")}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

// DMScreen.tsx quickCamera* stilleriyle AYNI degerler.
const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "#000000" },
  cameraView: { flex: 1, marginTop: 50, marginBottom: 70 },
  topBar: {
    position: "absolute",
    top: 70,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  roundBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  filmstripWrap: { position: "absolute", bottom: 168, left: 0, right: 0 },
  bottomBar: {
    position: "absolute",
    bottom: 86,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  shutterOuter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: "#FFFFFF" },
  shutterInnerActive: { backgroundColor: "rgba(255,255,255,0.5)" },
  shutterOuterVideo: { borderColor: "#FF3B30" },
  shutterInnerVideo: { backgroundColor: "#FF3B30" },
  shutterInnerRecording: { width: 28, height: 28, borderRadius: 6 },
  recTimerWrap: { position: "absolute", top: 70, left: 0, right: 0, height: 36, alignItems: "center", justifyContent: "center" },
  recTimerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  recDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#FF3B30" },
  recTimerText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  modeRow: {
    position: "absolute",
    bottom: 50,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    gap: 24,
  },
  modeText: { color: "rgba(255,255,255,0.55)", fontSize: 13, fontWeight: "700" },
  modeTextActive: { color: "#FFFFFF" },
});

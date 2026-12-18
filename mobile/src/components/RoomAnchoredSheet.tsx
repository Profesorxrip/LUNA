import { useRoomHeight } from "../utils/roomFrame";
import React, { useRef } from "react";
import { View, StyleSheet, PanResponder, useWindowDimensions } from "react-native";

export interface RoomAnchor {
  videoHidden: boolean;
  videoNaturalHeight: number | null;
  topBarHeight: number;
  onSetVideoHidden: (hide: boolean) => void;
}

interface Props extends RoomAnchor {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

/** Ataç menüsündeki 6 seçeneğin (Galeri/Konum/Dosya-Müzik/Anket/Kişi) açtığı
 * sayfaları - RoomScreen.tsx'te eskiden hepsi tam ekran <Modal> idi -
 * kamera sayfasıyla (quickCameraOverlay) AYNI "yarım/tam açık" davranışına
 * sokmak için ortak sarmalayıcı. Kullanıcı: "üstlerinde kaydırmasını
 * yapabildiğimiz hap" + "kamera sayfası gibi" (drag -> videoyu göster/gizle,
 * fazla aşağı çekince KAPAT) - kamera sayfasındaki camDragPanResponder ile
 * BİREBİR AYNI mantık, sadece onClose/onSetVideoHidden prop olarak
 * dışarıdan (RoomScreen'den) veriliyor.
 *
 * DM/GroupChatScreen gibi video'su OLMAYAN ekranlarda bu bileşen HİÇ
 * kullanılmıyor - oralarda ilgili bileşenler (GalleryPickerModal vb.)
 * kendi eski <Modal> davranışını aynen koruyor (bkz. her birindeki
 * "roomAnchor" prop'u - verilmezse eski hal).
 */
export default function RoomAnchoredSheet({ visible, onClose, videoHidden, videoNaturalHeight, topBarHeight, onSetVideoHidden, children }: Props) {
  const windowHeight = useRoomHeight();
  const shownHeight = Math.max(0, windowHeight - (topBarHeight + (videoNaturalHeight ?? 0)));
  const hiddenHeight = Math.max(0, windowHeight - topBarHeight);
  const shownHeightRef = useRef(shownHeight);
  shownHeightRef.current = shownHeight;
  const hiddenHeightRef = useRef(hiddenHeight);
  hiddenHeightRef.current = hiddenHeight;
  const videoHiddenRef = useRef(videoHidden);
  videoHiddenRef.current = videoHidden;
  const dragStartHeightRef = useRef(0);
  const CLOSE_DRAG_PX = 80;

  function finishDrag(gesture: { dy: number }) {
    const current = dragStartHeightRef.current - gesture.dy;
    const minH = shownHeightRef.current;
    const maxH = hiddenHeightRef.current;
    if (current < minH - CLOSE_DRAG_PX) {
      onClose();
      return;
    }
    onSetVideoHidden(current >= (minH + maxH) / 2);
  }

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_evt, gesture) => Math.abs(gesture.dy) > 6,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        dragStartHeightRef.current = videoHiddenRef.current ? hiddenHeightRef.current : shownHeightRef.current;
      },
      onPanResponderRelease: (_evt, gesture) => finishDrag(gesture),
      onPanResponderTerminate: (_evt, gesture) => finishDrag(gesture),
    })
  ).current;

  if (!visible) return null;

  return (
    <View style={[styles.sheet, { height: videoHidden ? hiddenHeight : shownHeight }]}>
      {/* Icerik HER ZAMAN sabit (en buyuk - hiddenHeight) yukseklikte -
          EmojiKeyboardPanel'deki AYNI sebep: icindeki FlatList/ScrollView'in
          layout hesabi boylece asla degismiyor, sadece disaridaki "sheet"
          kutusu (overflow:hidden ile) kirpiyor. */}
      <View style={[styles.content, { height: hiddenHeight }]}>
        <View style={styles.dragHandleWrap} {...panResponder.panHandlers}>
          <View style={styles.dragHandle} />
        </View>
        <View style={styles.childrenWrap}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Kullanici: "hiçbiri tam manasıyla videonun ve üstbarın altına
  // yapışmamış" - panel GERCEKTEN video'nun/ustbarin tam altindan
  // basliyordu (DOM-olcumle dogrulandi), ama SADECE icerideki sayfanin
  // KENDI "screen" View'i (orn. LocationPickerModal styles.screen)
  // opaktı - bu sarmalayicinin (sheet/content) KENDISI SEFFAFTI, bu
  // yuzden tutamacin durdugu en UST ~18px'lik serit boyunca ARKADAKI
  // sohbet mesaji GORUNUYORDU (panel "yapismamis" gibi duruyordu).
  // EmojiKeyboardPanel/quickCameraOverlay'deki gibi arka plan rengini
  // BURAYA (en disariya) da koyunca sorun cozuluyor.
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 15, overflow: "hidden", backgroundColor: "#15202B" },
  content: {},
  dragHandleWrap: { height: 18, alignItems: "center", justifyContent: "center" },
  dragHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.3)" },
  childrenWrap: { flex: 1 },
});

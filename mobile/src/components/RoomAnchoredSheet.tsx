import { useRoomHeight } from "../utils/roomFrame";
import { s as scalePx } from "../utils/screenScale";
import React, { useRef } from "react";
import { Animated, View, StyleSheet, PanResponder } from "react-native";

export interface RoomAnchor {
  videoHidden: boolean;
  videoNaturalHeight: number | null;
  topBarHeight: number;
  onSetVideoHidden: (hide: boolean) => void;
  // Videonun acik/kapali orani (1 = video gorunuyor, 0 = gizli) - kutu
  // suruklenirken PARMAGI TAKIP ETSIN diye dogrudan bu deger degistirilir
  // (video da ayni anda kuculur/buyur).
  collapseAnim: Animated.Value;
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
export default function RoomAnchoredSheet({ visible, onClose, videoHidden, videoNaturalHeight, topBarHeight, onSetVideoHidden, collapseAnim, children }: Props) {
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
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onSetVideoHiddenRef = useRef(onSetVideoHidden);
  onSetVideoHiddenRef.current = onSetVideoHidden;
  // Yarim halin de ALTINA cekilen kisim (kapatma hareketi) - kutu o kadar asagi kayar.
  const extraY = useRef(new Animated.Value(0)).current;

  function finishDrag(gesture: { dy: number }) {
    const current = dragStartHeightRef.current - gesture.dy;
    const minH = shownHeightRef.current;
    const maxH = hiddenHeightRef.current;
    if (current < minH - CLOSE_DRAG_PX) {
      // Kutu parmagin biraktigi yerden asagi kayarak kapanir (birden kaybolmaz).
      Animated.timing(extraY, { toValue: minH, duration: 160, useNativeDriver: false }).start(() => {
        onCloseRef.current();
        extraY.setValue(0);
        onSetVideoHiddenRef.current(false);
      });
      return;
    }
    Animated.timing(extraY, { toValue: 0, duration: 150, useNativeDriver: false }).start();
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
      onPanResponderMove: (_evt, gesture) => {
        const current = dragStartHeightRef.current - gesture.dy;
        const minH = shownHeightRef.current;
        const maxH = hiddenHeightRef.current;
        if (maxH > minH) collapseAnim.setValue(Math.max(0, Math.min(1, (maxH - current) / (maxH - minH))));
        extraY.setValue(Math.max(0, minH - current));
      },
      onPanResponderRelease: (_evt, gesture) => finishDrag(gesture),
      onPanResponderTerminate: (_evt, gesture) => finishDrag(gesture),
    })
  ).current;

  if (!visible) return null;

  return (
    <Animated.View
      style={[
        styles.sheet,
        // Kutu HER ZAMAN en buyuk (tam) boyunda; yarim halde ASAGI KAYDIRILARAK
        // gosterilir (boyut degismedigi icin icerik yeniden yerlesmez, surukleme
        // akici olur). Kayma miktari videonun acik olma oranina bagli.
        {
          height: hiddenHeight,
          transform: [
            {
              translateY: Animated.add(
                collapseAnim.interpolate({ inputRange: [0, 1], outputRange: [0, hiddenHeight - shownHeight], extrapolate: "clamp" }),
                extraY
              ),
            },
          ],
        },
      ]}
    >
      {/* Icerik HER ZAMAN sabit (en buyuk - hiddenHeight) yukseklikte -
          EmojiKeyboardPanel'deki AYNI sebep: icindeki FlatList/ScrollView'in
          layout hesabi boylece asla degismiyor, sadece disaridaki "sheet"
          kutusu (overflow:hidden ile) kirpiyor. */}
      <View style={[styles.content, { height: hiddenHeight }]}>
        <View style={styles.dragHandleWrap} hitSlop={{ top: scalePx(12), bottom: scalePx(14), left: 0, right: 0 }} {...panResponder.panHandlers}>
          <View style={styles.dragHandle} />
        </View>
        <View style={styles.childrenWrap}>{children}</View>
      </View>
    </Animated.View>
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

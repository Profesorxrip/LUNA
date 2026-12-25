import { useEffect, useRef } from "react";
import { Animated, PanResponder, TouchableOpacity } from "react-native";

/** Alttan acilan kucuk kutular icin: tutamaci asagi cekince kutu PARMAGI
 * TAKIP EDER; yeterince cekilip birakilirsa asagi kayarak kapanir, az
 * cekilirse eski yerine doner. (Buyuk oda kutulariyla ayni davranis -
 * bkz. RoomAnchoredSheet / RoomSettingsSheet.)
 *
 * Kullanim:
 *   const drag = useSheetDragToClose(visible, onClose);
 *   <AnimatedSheet style={[styles.sheet, drag.sheetStyle]}> ...
 *     <View {...drag.handleProps}><View style={styles.handle} /></View>
 */
export const AnimatedSheet = Animated.createAnimatedComponent(TouchableOpacity);

const CLOSE_DRAG_PX = 80;
// Kutu ekranin altina tamamen ciksin diye yeterince buyuk bir kayma.
const OFFSCREEN_PX = 900;

export function useSheetDragToClose(visible: boolean, onClose: () => void) {
  const translateY = useRef(new Animated.Value(0)).current;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Yeniden acildiginda normal yerinde baslasin.
  useEffect(() => {
    if (visible) translateY.setValue(0);
  }, [visible, translateY]);

  const finish = (dy: number) => {
    if (dy > CLOSE_DRAG_PX) {
      Animated.timing(translateY, { toValue: OFFSCREEN_PX, duration: 180, useNativeDriver: false }).start(() => onCloseRef.current());
      return;
    }
    Animated.timing(translateY, { toValue: 0, duration: 150, useNativeDriver: false }).start();
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_evt, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderTerminationRequest: () => false,
      // Yalnizca asagi yonde: kutu zaten en acik halinde.
      onPanResponderMove: (_evt, g) => translateY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_evt, g) => finish(g.dy),
      onPanResponderTerminate: (_evt, g) => finish(g.dy),
    })
  ).current;

  return {
    sheetStyle: { transform: [{ translateY }] },
    handleProps: {
      ...panResponder.panHandlers,
      hitSlop: { top: 10, bottom: 14, left: 0, right: 0 },
      style: { alignSelf: "stretch" as const, alignItems: "center" as const },
    },
  };
}

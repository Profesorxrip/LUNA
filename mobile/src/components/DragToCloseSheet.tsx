import React, { useRef } from "react";
import { Animated, PanResponder } from "react-native";

/** Alttan acilan kutuyu saran ortak bilesen: kutu asagi dogru cekilince
 * PARMAGI TAKIP EDER; yeterince (80px) cekilip birakilirsa asagi kayarak
 * kapanir, az cekilirse yerine doner. Profil ekranindaki "Profili paylas"
 * kutusuyla ayni davranis (bkz. UserProfileScreen.tsx DragToCloseSheet).
 *
 * Kutunun HER yerinden cekilebilir; bu yuzden icinde kendi dikey kaydirmasi
 * ya da surgusu olan kutularda KULLANMA - onlarda yalnizca tutamactan
 * cekilen useSheetDragToClose kullanilir.
 */
export default function DragToCloseSheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const translateY = useRef(new Animated.Value(0)).current;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const finish = (dy: number) => {
    if (dy > 80) {
      Animated.timing(translateY, { toValue: 900, duration: 180, useNativeDriver: false }).start(() => onCloseRef.current());
      return;
    }
    Animated.timing(translateY, { toValue: 0, duration: 150, useNativeDriver: false }).start();
  };

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_evt, g) => translateY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_evt, g) => finish(g.dy),
      onPanResponderTerminate: (_evt, g) => finish(g.dy),
    })
  ).current;

  return (
    <Animated.View style={{ transform: [{ translateY }] }} {...panResponder.panHandlers}>
      {children}
    </Animated.View>
  );
}

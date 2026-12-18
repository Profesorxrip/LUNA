import { useContext, useEffect, useRef, useState } from "react";
import { BackHandler, Platform } from "react-native";
import { NavigationContext } from "@react-navigation/native";

/** Android GERI tusu: "enabled" iken (orn. ekranda acik bir panel varken)
 * tus ekrandan cikmak yerine "onBack"i calistirir. Ekran odakta degilken
 * (ustune baska ekran acilmisken) karismaz. En son acilan panel en once
 * kapanir (BackHandler son eklenen dinleyiciyi once cagirir). */
export function useAndroidBack(enabled: boolean, onBack: () => void): void {
  const navigation = useContext(NavigationContext);
  const [focused, setFocused] = useState(() => (navigation ? navigation.isFocused() : true));
  useEffect(() => {
    if (!navigation) return;
    setFocused(navigation.isFocused());
    const offFocus = navigation.addListener("focus", () => setFocused(true));
    const offBlur = navigation.addListener("blur", () => setFocused(false));
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);

  const handlerRef = useRef(onBack);
  handlerRef.current = onBack;
  useEffect(() => {
    if (Platform.OS !== "android" || !enabled || !focused) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      handlerRef.current();
      return true;
    });
    return () => sub.remove();
  }, [enabled, focused]);
}

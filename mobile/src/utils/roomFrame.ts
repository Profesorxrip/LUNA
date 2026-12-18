import { useSyncExternalStore } from "react";
import { useWindowDimensions } from "react-native";

// Oda ekraninin GERCEK (olculen) yuksekligi. Video altina yapisan kutular
// (ayarlar, katilimcilar, emoji, galeri...) eskiden "pencere yuksekligi"nden
// hesaplaniyordu; Android'de bu sayi ustteki durum cubugunu / alttaki tus
// cubugunu her zaman saymadigi icin kutularin ustunde ya da altinda bosluk
// kaliyordu. Artik RoomScreen kendi kok kutusunu olcup buraya yazar, kutular
// da bu degeri kullanir (olcum yoksa pencere yuksekligine duser).
let measured: number | null = null;
const listeners = new Set<() => void>();

export function setRoomFrameHeight(height: number | null): void {
  const next = height != null && height > 0 ? Math.round(height) : null;
  if (next === measured) return;
  measured = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useRoomHeight(): number {
  const { height: windowHeight } = useWindowDimensions();
  const value = useSyncExternalStore(subscribe, () => measured, () => measured);
  return value ?? windowHeight;
}

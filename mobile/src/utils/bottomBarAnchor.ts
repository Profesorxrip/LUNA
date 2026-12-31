import type { ElementRef } from "react";
import type { View } from "react-native";

type BarView = ElementRef<typeof View>;

/** Ekranin altindaki cubuklarin (alt sekme cubugu, mesaj yazma cubugu)
 * yerini disari acan kucuk kayit. Arkadaslik istegi seridi
 * (FriendRequestCard) navigasyon agacinin DISINDA durdugu icin, o an acik
 * ekrandaki cubugun tam USTUNE oturabilmek icin cubugun ekrandaki yerini
 * buradan olcer. Anahtar: ekranin route adi ("Room", "DM", "GroupChat") ya
 * da sekmeler icin "tabs". */
const anchors = new Map<string, BarView>();

export function registerBottomBar(key: string) {
  return (view: BarView | null) => {
    if (view) anchors.set(key, view);
    else anchors.delete(key);
  };
}

/** Cubugun ust kenarinin pencere icindeki y degeri; cubuk yoksa null. */
export function measureBottomBarTop(key: string, cb: (top: number | null) => void) {
  const view = anchors.get(key);
  if (!view) return cb(null);
  view.measureInWindow((_x: number, y: number, _w: number, h: number) => cb(h > 0 ? y : null));
}

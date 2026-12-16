import { useCallback, useEffect, useRef, useState } from "react";
import type { FlatList, NativeScrollEvent, NativeSyntheticEvent } from "react-native";

// Alttan bu kadar uzaklasinca "en alta in" dugmesi gorunur.
const AWAY_DISTANCE = 500;

/** Sohbette yukari kaydirinca cikan "en alta in" dugmesi + o sirada gelen
 * yeni mesaj sayaci (kisi mesaji ve grup ekrani ortak kullanir).
 *  - onScroll: listenin onScroll'una baglanir,
 *  - noteIncoming: BASKASINDAN yeni mesaj gelince cagrilir (kullanici
 *    yukaridaysa sayaci artirir),
 *  - jump: en alta iner ve sayaci sifirlar. */
export function useJumpToBottom(listRef: React.RefObject<FlatList<any> | null>, resetKey: string) {
  const [visible, setVisible] = useState(false);
  const [newCount, setNewCount] = useState(0);
  const awayRef = useRef(false);

  useEffect(() => {
    awayRef.current = false;
    setVisible(false);
    setNewCount(0);
  }, [resetKey]);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const distance = contentSize.height - layoutMeasurement.height - contentOffset.y;
    const away = distance > AWAY_DISTANCE;
    if (away === awayRef.current) return;
    awayRef.current = away;
    setVisible(away);
    if (!away) setNewCount(0);
  }, []);

  const noteIncoming = useCallback(() => {
    if (awayRef.current) setNewCount((c) => c + 1);
  }, []);

  const jump = useCallback(() => {
    listRef.current?.scrollToOffset({ offset: 999999, animated: true });
    setNewCount(0);
  }, [listRef]);

  const isAway = useCallback(() => awayRef.current, []);

  return { visible, newCount, onScroll, noteIncoming, jump, isAway };
}

import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import type { FlatList, NativeScrollEvent, NativeSyntheticEvent } from "react-native";

/** Sohbet gecmisini SAYFA SAYFA yukleme (kisi mesaji ve grup sohbeti ORTAK).
 *
 * Eskiden sohbet acilinca TUM mesajlar tek seferde geliyordu. Artik sunucu
 * sadece en yeni sayfayi gonderir (bkz. server/src/dm.ts DM_PAGE_SIZE);
 * kullanici yukari kaydirip listenin basina yaklasinca bu hook bir onceki
 * sayfayi ister ve listenin BASINA ekler.
 *
 * Basa ekleme liste yuksekligini buyuttugu icin, hicbir sey yapilmazsa
 * ekrandaki mesajlar asagi kayar (kullanici okudugu yeri kaybeder). Bunu
 * onlemek icin: eklemeden hemen once bir "sabitleme penceresi" acilir, o
 * pencere boyunca kullanicinin LISTENIN SONUNA OLAN UZAKLIGI sabit tutulur
 * (basa ne eklenirse eklensin sona uzaklik degismez). Liste yeni satirlari
 * parca parca cizdigi icin yukseklik birkac adimda buyur - her adimda konum
 * yeniden hesaplanir. Kullanici bu sirada kendi kaydirirsa yeni konumu esas
 * alinir.
 *
 * DIKKAT - iki ayri yol var:
 *  - TELEFON (iOS/Android): konumu React Native'in KENDI ozelligi korur
 *    (FlatList'e verilen listProps.maintainVisibleContentPosition - basa
 *    satir eklenince gorunen ilk satiri yerinde tutar). Burada elle
 *    kaydirma YAPILMAZ (ikisi birden cift duzeltme olurdu).
 *  - WEB: o ozellik react-native-web'de yok, yukaridaki elle sabitleme
 *    kullanilir (liste satirlari tahmini yukseklikle cizdigi icin birkac
 *    mesajlik sapma olabilir).
 *
 * Ekranin KENDI "en alta in" davranislari (yeni mesaj gelince vb.) bu
 * pencere acikken calismamali - bkz. isPrepending(). */

const TRIGGER_DISTANCE = 160; // listenin basina bu kadar yaklasinca yukle
const NEAR_BOTTOM_DISTANCE = 260;
// Web'de liste, basa eklenen sayfadan sonra kalan satirlari ~1.5-2 sn
// GECIKMEYLE ve parca parca ciziyor (olculdu) - pencere bunu kapsamali.
const ANCHOR_WINDOW_MS = 3000;
const ANCHOR_MAX_MS = 8000;
const INITIAL_QUIET_MS = 2000; // acilista en alta inilirken yanlislikla tetiklenmesin

// Telefonda konumu koruyan yerlesik ozellik (bkz. dosya basi). Sabit nesne:
// her cizimde yeni nesne verilirse liste gereksiz yere yeniden ayarlanir.
const LIST_PROPS = Platform.OS === "web" ? {} : { maintainVisibleContentPosition: { minIndexForVisible: 0 } };

export function useOlderMessages<T extends { id: string }>(opts: {
  listRef: React.RefObject<FlatList<any> | null>;
  /** Sohbet kimligi - degisince durum sifirlanir. */
  chatKey: string;
  /** Yuklu en eski mesajin id'si (yoksa null). */
  oldestId: string | null;
  fetchOlder: (beforeMessageId: string) => Promise<{ messages: T[]; hasMore: boolean } | null>;
  onPrepend: (older: T[]) => void;
}) {
  const { listRef, chatKey, oldestId, fetchOlder, onPrepend } = opts;
  const [hasMore, setHasMoreState] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const hasMoreRef = useRef(false);
  const loadingRef = useRef(false);
  const quietUntilRef = useRef(0);
  const scrollYRef = useRef(0);
  const contentHRef = useRef(0);
  const nearBottomRef = useRef(true);
  const anchorUntilRef = useRef(0);
  const distFromBottomRef = useRef(0);
  const anchorHardStopRef = useRef(0);
  const lastProgrammaticAtRef = useRef(0);
  const lastSizeChangeAtRef = useRef(0);
  const chatKeyRef = useRef(chatKey);
  chatKeyRef.current = chatKey;
  const latest = useRef({ oldestId, fetchOlder, onPrepend });
  latest.current = { oldestId, fetchOlder, onPrepend };

  useEffect(() => {
    hasMoreRef.current = false;
    setHasMoreState(false);
    loadingRef.current = false;
    setLoadingOlder(false);
    anchorUntilRef.current = 0;
    nearBottomRef.current = true;
  }, [chatKey]);

  /** Ilk sayfa geldiginde cagrilir. */
  const setInitialHasMore = useCallback((value: boolean) => {
    hasMoreRef.current = value;
    setHasMoreState(value);
    quietUntilRef.current = Date.now() + INITIAL_QUIET_MS;
  }, []);

  const loadOlderRef = useRef<() => void>(() => {});

  const loadOlder = useCallback(async () => {
    const { oldestId: before, fetchOlder: fetch, onPrepend: prepend } = latest.current;
    if (!before || !hasMoreRef.current || loadingRef.current) return;
    // Bir onceki sayfa hala yerlesirken (gecis anindaki ara kaydirma
    // olaylari basa yakin gorunur) zincirleme yeni sayfa ISTENMEZ.
    if (Date.now() < anchorUntilRef.current) return;
    loadingRef.current = true;
    setLoadingOlder(true);
    const key = chatKeyRef.current;
    let res: { messages: T[]; hasMore: boolean } | null = null;
    try {
      res = await fetch(before);
    } catch {
      res = null;
    }
    if (key !== chatKeyRef.current) return; // bu arada baska sohbete gecildi
    if (res) {
      hasMoreRef.current = res.hasMore;
      setHasMoreState(res.hasMore);
      if (res.messages.length) {
        distFromBottomRef.current = contentHRef.current - scrollYRef.current;
        anchorUntilRef.current = Date.now() + ANCHOR_WINDOW_MS;
        anchorHardStopRef.current = Date.now() + ANCHOR_MAX_MS;
        prepend(res.messages);
      }
    }
    // Istek basarisizsa hasMore degismez - kullanici tekrar yukari kaydirinca
    // yeniden denenir.
    loadingRef.current = false;
    setLoadingOlder(false);
    // Kullanici sayfa yuklenirken kaydirmaya devam edip listenin TAM basina
    // dayanmis olabilir - orada artik kaydirma olayi olusmaz (konum
    // degismiyor), bir sonraki sayfa hic istenmezdi. Sabitleme penceresi
    // kapaninca hala bastaysa siradaki sayfa kendiliginden istenir.
    if (res?.messages.length && res.hasMore) {
      setTimeout(() => {
        if (key === chatKeyRef.current && scrollYRef.current < TRIGGER_DISTANCE) loadOlderRef.current();
      }, ANCHOR_MAX_MS + 60);
    }
  }, []);
  loadOlderRef.current = loadOlder;

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
      const prevY = scrollYRef.current;
      scrollYRef.current = contentOffset.y;
      contentHRef.current = contentSize.height;
      const fromBottom = contentSize.height - (contentOffset.y + layoutMeasurement.height);
      // "Alta yapisik" durumu: SADECE kullanici yukari dogru kaydirip alttan
      // uzaklasinca birakilir (icerik buyudu diye uzak gorunmek birakmaz).
      if (fromBottom < NEAR_BOTTOM_DISTANCE) nearBottomRef.current = true;
      // Icerik boyutu degisince liste konumu kendiliginden geri cekebilir
      // (kirpma) - bu kullanicinin kaydirmasi degildir, o yuzden boyut
      // degisiminin hemen ardindaki olaylar sayilmaz.
      else if (contentOffset.y < prevY - 2 && Date.now() - lastSizeChangeAtRef.current > 300) nearBottomRef.current = false;
      // Sabitleme penceresinde kullanici kendi kaydirdiysa yeni konumu esas al.
      // (Kendi yaptigimiz kaydirmanin olayi haric - o, icerik henuz kisa
      // oldugu icin kirpilmis bir konum bildirebilir ve hedefi bozar.)
      if (Date.now() < anchorUntilRef.current && Date.now() - lastProgrammaticAtRef.current > 200) {
        distFromBottomRef.current = contentSize.height - contentOffset.y;
      }
      if (contentOffset.y < TRIGGER_DISTANCE && Date.now() > quietUntilRef.current) loadOlder();
    },
    [loadOlder]
  );

  /** FlatList onContentSizeChange'den cagrilir. true donerse boyut degisimi
   * "basa eklenen sayfa" icindi ve konum sabitlendi - cagiran taraf kendi
   * "en alta in" mantigini CALISTIRMAMALI. */
  const handleContentSizeChange = useCallback(
    (_w: number, h: number) => {
      contentHRef.current = h;
      lastSizeChangeAtRef.current = Date.now();
      if (Date.now() >= anchorUntilRef.current) return false;
      // Liste hala yeni satir ciziyor (boyut degismeye devam ediyor) -
      // pencereyi biraz uzat, ama ANCHOR_MAX_MS'i asma.
      anchorUntilRef.current = Math.min(anchorHardStopRef.current, Math.max(anchorUntilRef.current, Date.now() + 1000));
      const next = Math.max(0, h - distFromBottomRef.current);
      if (Platform.OS === "web" && Math.abs(next - scrollYRef.current) > 1) {
        scrollYRef.current = next;
        lastProgrammaticAtRef.current = Date.now();
        listRef.current?.scrollToOffset({ offset: next, animated: false });
      }
      return true;
    },
    [listRef]
  );

  const isPrepending = useCallback(() => Date.now() < anchorUntilRef.current, []);
  // Acilistaki ilk saniyelerde liste parca parca cizilirken ara konumlar
  // "alttan uzak" gorunur - o surede her zaman "altta" sayilir ki acilis
  // en alta inebilsin.
  const isNearBottom = useCallback(() => nearBottomRef.current || Date.now() < quietUntilRef.current, []);

  return { hasMore, loadingOlder, setInitialHasMore, onScroll, handleContentSizeChange, isPrepending, isNearBottom, listProps: LIST_PROPS };
}

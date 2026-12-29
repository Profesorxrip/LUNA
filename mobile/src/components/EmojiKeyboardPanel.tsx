import { useRoomHeight } from "../utils/roomFrame";
import Icon from "./Icon";
import { raw as rawPx } from "../utils/screenScale";
import { s as scalePx } from "../utils/screenScale";
import { a11y } from "../utils/a11y";
import React, { useMemo, useRef, useState, useEffect } from "react";
import { Animated, View, Text, Image, TextInput, TouchableOpacity, StyleSheet, FlatList, ScrollView, PanResponder } from "react-native";
import Spinner from "./Spinner";
import type { ImageSourcePropType } from "react-native";
import { Search, X, Smile, Plus, Hand, PawPrint, Utensils, Plane, Volleyball, Lightbulb, Heart, Flag } from "../scaled/lucide";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { getEmojiCategories } from "../data/emojiCategories";
import { searchEmojis } from "../data/emojiSearch";
import { STICKER_PACKS, StickerPack } from "../data/stickerPacks";
import GifMedia from "./GifMedia";
import { CustomSticker } from "../utils/customStickers";
import { CustomGif } from "../utils/customGifs";
import AnimatedEmoji from "./AnimatedEmoji";

const COLS = 7;
const ROW_HEIGHT = scalePx(44);
// DMScreen'in composer'i KAC px yukari itecegini (bos bir "spacer" ile)
// hesaplayabilmesi icin disari aciliyor - bkz. asagidaki "position:absolute"
// aciklamasi.
export const PANEL_HEIGHT = scalePx(300);

type ListItem = { type: "row"; emojis: string[] };

// Emoji turleri arasinda gecis ikonlari - emojiCategories'teki 9 grubun
// sirasiyla (yuzler, insanlar, hayvanlar, yiyecek, seyahat, etkinlik,
// nesneler, semboller, bayraklar).
const CATEGORY_ICONS = [Smile, Hand, PawPrint, Utensils, Plane, Volleyball, Lightbulb, Heart, Flag];
type Tab = "emoji" | "gif" | "sticker";
// Bundle edilmis (isCustom: false, stickerId ile gonderilir) YA DA
// kullanicinin kendi yukledigi (isCustom: true, url/mediaUrl ile gonderilir)
// bir GIF - bkz. GifMasonryGrid.
type GifItem = { id: string; source: ImageSourcePropType; width: number; height: number; isCustom: boolean; url?: string };

// Esit genislikte N sutuna, HER SUTUNUN TOPLAM (goreli) yuksekligini
// dengelemeye calisarak dagitir - duzensiz (masonry) GIF akisi icin
// (bkz. GifMasonryGrid). Gercek piksel genisligi bilinmedigi icin
// goreli yukseklik olarak sadece en-boy oranı (height/width) kullanilir.
function splitMasonryColumns(items: GifItem[], numColumns: number): GifItem[][] {
  const columns: GifItem[][] = Array.from({ length: numColumns }, () => []);
  const heights = new Array(numColumns).fill(0);
  for (const item of items) {
    const relHeight = item.height / item.width;
    let shortest = 0;
    for (let i = 1; i < numColumns; i++) {
      if (heights[i] < heights[shortest]) shortest = i;
    }
    columns[shortest].push(item);
    heights[shortest] += relHeight;
  }
  return columns;
}

function chunk<T>(arr: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < arr.length; i += size) rows.push(arr.slice(i, i + size));
  return rows;
}

interface Props {
  // Verilirse tutamac en kucuk halin de altina cekilince panel kapanir.
  onClose?: () => void;
  onSelect: (emoji: string) => void;
  // Bundle edilmis hazir paketten (stickerId) YA DA kullanicinin kendi
  // yukledigi bir cikartmadan (mediaUrl) biri dolu olur, digeri null.
  onSendSticker: (stickerId: string | null, mediaUrl: string | null) => void;
  // "Çıkartma oluştur" ile eklenen kisisel cikartmalar - bkz.
  // ../utils/customStickers.ts (AsyncStorage'da tutulur, yuklemeyi/kaydetmeyi
  // DMScreen yapar, bu panel sadece GOSTERIR).
  customStickers: CustomSticker[];
  onCreateSticker: () => void;
  creatingSticker?: boolean;
  // GIF sekmesi icin AYNI gonderme pipeline'i (onSendSticker) kullanilir -
  // bkz. ../data/gifPacks.ts (Tenor/GIPHY gibi harici bir API'ye BAGLANMADAN,
  // kendi ozgun GIF'lerimiz) ve ../utils/customGifs.ts.
  customGifs: CustomGif[];
  onCreateGif: () => void;
  creatingGif?: boolean;
  // RoomSettingsSheet'teki "topOffset" ile AYNI deger (video'nun alt
  // kenarinin ekrandaki Y konumu) - panel "tam acik" haldeyken video'nun
  // HEMEN ALTINDAN baslasin diye (bkz. asagidaki videoAnchoredHeight). Video'su
  // olmayan ekranlarda (DMScreen/GroupChatScreen) verilmez - o zaman eski
  // sabit davranis (PANEL_HEIGHT*2) korunur.
  topOffset?: number;
  // RoomSettingsSheet'teki "fullTopOffset" ile AYNI deger (= topBarHeight,
  // video VAR/YOK fark etmeksizin) - kullanici: "videoyu yukari kaydirarak
  // gizlediğimizde ya da kendisi tam acikken yukari kaydirarak ... ustbarin
  // altina gelecek kadar uzayabilmeli" - yani panel ZATEN "tam acik"
  // (video'nun altina kadar - topOffset) haldeyken tutamac TEKRAR yukari
  // suruklenirse UCUNCU bir seviyeye (video'yu da gorup gormemesi FARK
  // ETMEKSIZIN ustbarin hemen altina kadar) daha genisleyebilsin diye.
  fullTopOffset?: number;
  // Yalnizca emoji: GIF/cikartma sekmeleri gizlenir (fotograf izleme
  // ekranindaki yanit kutusu yalnizca yazi gonderir).
  emojiOnly?: boolean;
}

/** Gulen yuz ikonuna basinca ataç paneliyle AYNI yerde (klavyenin yerini
 * alan inline panel - bkz. DMScreen "attachSheet") acilan panel - WhatsApp/
 * Telegram'daki gibi UC sekmeli: Emoji / GIF / Etiket (bkz. ustteki
 * mainTabsRow).
 * - Emoji sekmesi: bir emoji secmek paneli KAPATMAZ, mesaj kutusuna EKLENIR
 *   (gercek bir klavye gibi ard arda secilebilir). Kategoriler/arama
 *   EmojiPickerSheet (Hizli Tepki secimi) ile AYNI veri kaynagini
 *   (emojiCategories/emojiSearch) kullanir.
 * - GIF sekmesi: kullanici "Bu gif değil çıkartma paketi oldu" diyerek
 *   itiraz etti, "GIF'i gerçekten farklı hissettirecek şekilde yeniden
 *   tasarlayalım" dedi - bu yuzden Etiket sekmesinden BILINCLI olarak
 *   FARKLI: paket seçici YOK (bkz. GifMasonryGrid), yatay/video gibi
 *   oranli (bkz. ../data/gifPacks.ts width/height) duzensiz (masonry) iki
 *   sutunlu bir akis. Kendi gıf kütüphanemiz (Tenor/GIPHY'ye BAGLANMADAN,
 *   ozgun/telifsiz, Python/Pillow ile uretilmis) + "Kendi GIF'ini ekle" ile
 *   kullanicinin kendi GIF'leri AYNI akışa (paket ayrımı olmadan) karışır
 *   (bkz. ../utils/customGifs.ts).
 * - Etiket sekmesi: Kullanici "Etiket değil çıkartmaymış... whatsapp/
 *   telegram'daki gibi minik etiketler" dedi - buyuk emoji DEGIL, GERCEK
 *   gorsel cikartmalar (bkz. ../data/stickerPacks.ts - acik lisansli/ucretsiz
 *   OpenMoji seti).
 * - Hem GIF hem Etiket: birine basmak metne EKLEMEZ, WhatsApp/Telegram'daki
 *   gibi ANINDA kendi basina bir mesaj olarak GONDERILIR (bkz. DMScreen
 *   sendSticker - ikisi de AYNI stickerId/mediaUrl pipeline'ini kullanir),
 *   panel kapanir. "Oluştur"/"Ekle" hucresi her paketin basinda SABIT durur.
 */
export default function EmojiKeyboardPanel({
  onClose,
  onSelect,
  onSendSticker,
  customStickers,
  onCreateSticker,
  creatingSticker,
  customGifs,
  onCreateGif,
  creatingGif,
  topOffset,
  fullTopOffset,
  emojiOnly,
}: Props) {
  const { t, i18n } = useTranslation();
  const windowHeight = useRoomHeight();
  const [tab, setTab] = useState<Tab>("emoji");
  const [stickerPackIndex, setStickerPackIndex] = useState(0);

  // Kullanici: "videonun hemen altına ... yerleşmiyor onun gibi [olsun]" +
  // "videoyu yukari kaydirarak gizlediğimizde ya da kendisi tam acikken
  // yukari kaydirarak ... ustbarin altina gelecek kadar uzayabilmeli" -
  // RoomSettingsSheet'teki gibi IKI ayri "acik" hedefi var: video'nun alt
  // kenari (topOffset - video gizliyse zaten topBarHeight'a esit olur, bkz.
  // RoomScreen.tsx cagrisi) ve ustbarin hemen alti (fullTopOffset - video
  // VARLIGINI yoksayar). Boylece UC SEVIYE olusur: yari-acik (PANEL_HEIGHT),
  // video'nun-altina-kadar-acik (videoAnchoredHeight), ustbarin-altina-kadar
  // tam-acik (fullHeight). Math.max zinciri, video gizliyken (topOffset ===
  // fullTopOffset oldugunda) bu iki ortadaki/son seviyenin DOGAL olarak
  // CAKISMASINI (3'un 2'ye inmesini) saglar - ayri bir kosul YAZMAYA gerek
  // kalmaz.
  const videoAnchoredHeight = topOffset != null ? Math.max(PANEL_HEIGHT, windowHeight - topOffset) : PANEL_HEIGHT * 2;
  const fullHeight = fullTopOffset != null ? Math.max(videoAnchoredHeight, windowHeight - fullTopOffset) : videoAnchoredHeight;

  // Kullanici: "tam açılabilir yarı açılabilir ve bu halini koruyan bir
  // duruma getirebilir miyiz" - eskiden surukleme sirasinda SERBEST/analog
  // bir yukseklige birakiliyordu ve parmak cekilince oldugu yerde ASILI
  // kaliyordu. Artik SADECE UC sabit seviye var (0: yari, 1: video'nun
  // altina kadar, 2: ustbarin altina kadar tam) - RoomSettingsSheet'teki
  // ayni mantigin (manuallyExpanded/dragPanResponder) burasina tasinmis,
  // IKI basamakli hali. DIKKAT: ilk denemede Animated.Value +
  // heightAnim.setValue KULLANILMISTI, ama react-native-web'de buyuk bir
  // FlatList'in (1900+ emoji) icinde oldugu bir Animated.View'in
  // "height"ini her mousemove'da setValue ile degistirmek, surukleme
  // SIRASINDA tarayiciyi KILITLIYORDU (Playwright ile olculdu: "mouse down"
  // sorunsuz ama ardindan gelen "mouse move" bazen dakikalarca
  // TAKILIYORDU - DOM-olcum testiyle dogrulandi). Bu yuzden SADE React
  // state kullanilip (RoomSettingsSheet'teki gibi) surukleme sirasinda da
  // SADECE "release" aninda SERT bir sekilde sabit degere atlaniyor -
  // akici analog takip YOK, ama KILITLENME de YOK.
  type PanelLevel = 0 | 1 | 2;
  const [level, setLevel] = useState<PanelLevel>(0);
  const panelHeight = level === 0 ? PANEL_HEIGHT : level === 1 ? videoAnchoredHeight : fullHeight;
  // panResponder SADECE BIR KEZ (useRef ile) olusturuluyor, bu yuzden
  // handler'larin icindeki closure'lar state'in HER ZAMAN ILK RENDER'daki
  // degerini gorur - guncel degeri okumak icin ayrica birer ref tutup her
  // degisiklikte onlari da guncelliyoruz (video gizlenip/gosterilince
  // videoAnchoredHeight/fullHeight de degisebilir).
  const levelRef = useRef<PanelLevel>(0);
  const videoAnchoredHeightRef = useRef(videoAnchoredHeight);
  videoAnchoredHeightRef.current = videoAnchoredHeight;
  const fullHeightRef = useRef(fullHeight);
  fullHeightRef.current = fullHeight;
  const dragStartHeightRef = useRef(PANEL_HEIGHT);
  // PARMAGI TAKIP: panel HER ZAMAN en buyuk (fullHeight) boyunda durur ve
  // kucuk seviyelerde ASAGI KAYDIRILARAK gosterilir (transform - boyut/
  // yerlesim HIC degismez, bu yuzden yukarida anlatilan kilitlenme olmaz).
  // offsetAnim = panelin ne kadar asagi kaydigi (0 = tam acik).
  const offsetAnim = useRef(new Animated.Value(Math.max(0, fullHeight - PANEL_HEIGHT))).current;
  const draggingRef = useRef(false);
  useEffect(() => {
    if (draggingRef.current) return;
    Animated.timing(offsetAnim, { toValue: Math.max(0, fullHeight - panelHeight), duration: 160, useNativeDriver: false }).start();
  }, [fullHeight, panelHeight, offsetAnim]);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // En kucuk halin bu kadar altina cekilip birakilirsa panel kapanir
  // (yalnizca onClose verilen ekranlarda).
  const CLOSE_DRAG_PX = 80;
  const finishDrag = (gesture: { dy: number }) => {
    const current = dragStartHeightRef.current - gesture.dy;
    if (onCloseRef.current && current < PANEL_HEIGHT - CLOSE_DRAG_PX) {
      // Panel parmagin biraktigi yerden asagi kayarak kapanir.
      Animated.timing(offsetAnim, { toValue: fullHeightRef.current, duration: 160, useNativeDriver: false }).start(() => {
        draggingRef.current = false;
        levelRef.current = 0;
        setLevel(0);
        onCloseRef.current?.();
      });
      return;
    }
    draggingRef.current = false;
    const midpoint1 = (PANEL_HEIGHT + videoAnchoredHeightRef.current) / 2;
    const midpoint2 = (videoAnchoredHeightRef.current + fullHeightRef.current) / 2;
    const next: PanelLevel = current < midpoint1 ? 0 : current < midpoint2 ? 1 : 2;
    levelRef.current = next;
    setLevel(next);
    const heights = [PANEL_HEIGHT, videoAnchoredHeightRef.current, fullHeightRef.current];
    Animated.timing(offsetAnim, { toValue: Math.max(0, fullHeightRef.current - heights[next]), duration: 160, useNativeDriver: false }).start();
  };
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_evt, gesture) => Math.abs(gesture.dy) > 6,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const heights = [PANEL_HEIGHT, videoAnchoredHeightRef.current, fullHeightRef.current];
        dragStartHeightRef.current = heights[levelRef.current];
        draggingRef.current = true;
      },
      onPanResponderMove: (_evt, gesture) => {
        // Alt sinir: kapatilabilen ekranlarda panel en kucuk halin de altina iner.
        const minHeight = onCloseRef.current ? 0 : PANEL_HEIGHT;
        const current = Math.max(minHeight, Math.min(fullHeightRef.current, dragStartHeightRef.current - gesture.dy));
        offsetAnim.setValue(fullHeightRef.current - current);
      },
      onPanResponderRelease: (_evt, gesture) => finishDrag(gesture),
      onPanResponderTerminate: (_evt, gesture) => finishDrag(gesture),
    })
  ).current;
  const emojiListRef = useRef<FlatList<ListItem>>(null);
  const [query, setQuery] = useState("");
  const searching = query.trim().length > 0;
  const searchResults = useMemo(() => searchEmojis(query), [query]);
  const emojiCategories = useMemo(() => getEmojiCategories(), [i18n.language]);

  const emojiLayout = useMemo(() => buildLayout(emojiCategories, COLS, ROW_HEIGHT), [emojiCategories]);

  const allStickerPacks: StickerPack[] = useMemo(() => {
    if (!customStickers.length) return STICKER_PACKS;
    const customPack: StickerPack = {
      id: "custom",
      name: t("emoji.myStickers"),
      icon: { uri: customStickers[0].url },
      stickers: customStickers.map((c) => ({ id: c.id, source: { uri: c.url } })),
    };
    return [...STICKER_PACKS, customPack];
  }, [customStickers, t]);

  // GIF sekmesinde SADECE kullanicinin kendi ekledigi GIF'ler listelenir
  // (hazir paket gosterilmez). Eski mesajlardaki hazir GIF'ler yine
  // gorunsun diye ../data/gifPacks.ts duruyor (bkz. GifMessageBubble).
  const allGifItems: GifItem[] = useMemo(
    () => customGifs.map((c) => ({ id: c.id, source: { uri: c.url }, width: 160, height: 120, isCustom: true, url: c.url })),
    [customGifs]
  );

  // Listede su an hangi emoji turu gorunuyor (ikonu parlak gosterilir).
  const [activeCategory, setActiveCategory] = useState(0);
  const jumpingUntilRef = useRef(0);
  function jumpToCategory(categoryIndex: number) {
    setActiveCategory(categoryIndex);
    // Kaydirma animasyonu surerken aradaki turler tek tek yanip sonmesin.
    jumpingUntilRef.current = Date.now() + 600;
    emojiListRef.current?.scrollToIndex({ index: emojiLayout.sectionStartIndex[categoryIndex], animated: true });
  }
  function handleEmojiScroll(y: number) {
    if (Date.now() < jumpingUntilRef.current) return;
    const starts = emojiLayout.sectionStartIndex;
    let current = 0;
    for (let k = 0; k < starts.length; k++) {
      if ((emojiLayout.layouts[starts[k]]?.offset ?? Infinity) <= y + ROW_HEIGHT / 2) current = k;
    }
    setActiveCategory((prev) => (prev === current ? prev : current));
  }

  return (
    <Animated.View style={[styles.panel, { height: fullHeight, transform: [{ translateY: offsetAnim }] }]}>
    {/* Panel hep en buyuk boyda durup asagi kaydirildigi icin ekran disinda
        kalan alt kisim kadar bosluk birakilir - boylece yarim acikken de
        listelerin SONUNA kadar kaydirilabilir. */}
    <View style={[styles.panelContent, { height: fullHeight, paddingBottom: Math.max(0, fullHeight - panelHeight) }]}>
      <View style={styles.dragHandleWrap} hitSlop={{ bottom: scalePx(12) }} {...panResponder.panHandlers}>
        <View style={styles.dragHandle} />
      </View>
      {!emojiOnly && (
      <View style={styles.mainTabsRow}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("emojiTab")}
          style={[styles.mainTabButton, tab === "emoji" && styles.mainTabButtonActive]}
          onPress={() => setTab("emoji")}
        >
          <Smile size={20} color={tab === "emoji" ? "#FFFFFF" : "rgba(255,255,255,0.55)"} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.mainTabButton, tab === "gif" && styles.mainTabButtonActive]}
          onPress={() => setTab("gif")}
        >
          <Text style={[styles.gifTabText, tab === "gif" && styles.gifTabTextActive]}>GIF</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("stickerTab")}
          style={[styles.mainTabButton, tab === "sticker" && styles.mainTabButtonActive]}
          onPress={() => setTab("sticker")}
        >
          <MaterialCommunityIcons name="sticker-emoji" size={20} color={tab === "sticker" ? "#FFFFFF" : "rgba(255,255,255,0.55)"} />
        </TouchableOpacity>
      </View>
      )}

      {tab === "sticker" ? (
        <PackSwitcherAndGrid
          packs={allStickerPacks}
          packIndex={stickerPackIndex}
          onPackIndexChange={setStickerPackIndex}
          customPackId="custom"
          customItems={customStickers}
          onSend={onSendSticker}
          onCreate={onCreateSticker}
          creating={creatingSticker}
          createLabel={t("emoji.createSticker")}
        />
      ) : tab === "gif" ? (
        <GifMasonryGrid items={allGifItems} onSend={onSendSticker} onCreate={onCreateGif} creating={creatingGif} />
      ) : (
        <>
          <View style={styles.searchBar}>
            <Icon name="search" size={16} color="rgba(255,255,255,0.5)" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t("emoji.searchPlaceholder")}
              placeholderTextColor="rgba(186,214,235,0.45)"
              style={styles.searchInput}
            />
            {searching && (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("clearSearch")} onPress={() => setQuery("")} hitSlop={10}>
                <X size={14} color="rgba(255,255,255,0.5)" />
              </TouchableOpacity>
            )}
          </View>

          {!searching && (
            <View style={styles.categoryRow}>
              {emojiCategories.map((cat, i) => {
                const CategoryIcon = CATEGORY_ICONS[i] ?? Smile;
                const active = i === activeCategory;
                return (
                  <TouchableOpacity
                    key={cat.key}
                    accessibilityRole="button"
                    accessibilityLabel={cat.label}
                    style={[styles.categoryButton, active && styles.categoryButtonActive]}
                    onPress={() => jumpToCategory(i)}
                    hitSlop={4}
                  >
                    <CategoryIcon size={21} color={active ? "#FFFFFF" : "rgba(255,255,255,0.45)"} strokeWidth={2} />
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {searching ? (
            searchResults.length === 0 ? (
              <Text style={styles.noResults}>{t("emoji.noResults")}</Text>
            ) : (
              <ScrollView contentContainerStyle={styles.searchGrid}>
                {searchResults.map((emoji) => (
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={String(emoji)} key={emoji} style={styles.emojiCellWrap} onPress={() => onSelect(emoji)}>
                    <AnimatedEmoji emoji={emoji} size={31} />
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )
          ) : (
            <FlatList
              ref={emojiListRef}
              data={emojiLayout.items}
              keyExtractor={(_item, index) => `r-${index}`}
              getItemLayout={(_data, index) => ({ ...emojiLayout.layouts[index], index })}
              renderItem={({ item }) => (
                <View style={styles.emojiRow}>
                  {item.emojis.map((emoji) => (
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={String(emoji)} key={emoji} style={styles.emojiCell} onPress={() => onSelect(emoji)}>
                      <AnimatedEmoji emoji={emoji} size={29} />
                    </TouchableOpacity>
                  ))}
                </View>
              )}
              initialNumToRender={24}
              windowSize={8}
              onScroll={(e) => handleEmojiScroll(e.nativeEvent.contentOffset.y)}
              scrollEventThrottle={64}
              contentContainerStyle={styles.listContent}
            />
          )}
        </>
      )}
    </View>
    </Animated.View>
  );
}

// SADECE Etiket sekmesi icin - bkz. GifMasonryGrid'in GIF icin NEDEN farkli
// (paket seciçisiz, masonry) bir bilesen oldugunun aciklamasi.
function PackSwitcherAndGrid({
  packs,
  packIndex,
  onPackIndexChange,
  customPackId,
  customItems,
  onSend,
  onCreate,
  creating,
  createLabel,
}: {
  packs: StickerPack[];
  packIndex: number;
  onPackIndexChange: (i: number) => void;
  customPackId: string;
  customItems: { id: string; url: string }[];
  onSend: (stickerId: string | null, mediaUrl: string | null) => void;
  onCreate: () => void;
  creating?: boolean;
  createLabel: string;
}) {
  const pack = packs[Math.min(packIndex, packs.length - 1)];
  const isCustomPack = pack.id === customPackId;
  return (
    <View style={styles.stickerWrap}>
      {/* Kullanici: "gif yazısının altında bütün çıkartma paketinin ilk
          çıkartmalarından ... kaydırmalı seçebilmek için" - paket sayisi
          1 bile olsa HER ZAMAN gorunur (ileride yeni paket eklenince
          kaydirmali secici zaten hazir olsun diye). */}
      <View style={styles.packTabsRowWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRowContent}>
          {packs.map((p, i) => (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("stickerPack")}
              key={p.id}
              style={styles.packTabButton}
              onPress={() => onPackIndexChange(i)}
            >
              <Image source={p.icon} style={styles.packTabIcon} resizeMode="contain" />
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
      <ScrollView contentContainerStyle={styles.stickerGrid}>
        <TouchableOpacity style={styles.createStickerCell} onPress={onCreate} disabled={creating}>
          <View style={styles.createStickerInner}>
            {creating ? (
              <Spinner place="cikartmaGif" />
            ) : (
              <>
                <Plus size={22} color="#FFFFFF" />
                <Text style={styles.createStickerText}>{createLabel}</Text>
              </>
            )}
          </View>
        </TouchableOpacity>
        {pack.stickers.map((sticker) => {
          const customUrl = isCustomPack ? customItems.find((c) => c.id === sticker.id)?.url ?? null : null;
          return (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("sendSticker")}
              key={sticker.id}
              style={styles.stickerGridCell}
              onPress={() => onSend(isCustomPack ? null : sticker.id, customUrl)}
            >
              <Image source={sticker.source} style={styles.stickerImage} resizeMode="contain" />
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

// GIF sekmesi - Etiket sekmesinden BILINCLI olarak farkli: paket seçici YOK,
// her hucre kendi GERCEK en-boy oraniyla (video klibi gibi yatay) iki
// sutunlu duzensiz (masonry) bir akista. "Kendi GIF'ini ekle" artik kare
// bir grid hucresi degil, akisin USTUNDE tam genislikte bir dugme.
function GifMasonryGrid({
  items,
  onSend,
  onCreate,
  creating,
}: {
  items: GifItem[];
  onSend: (stickerId: string | null, mediaUrl: string | null) => void;
  onCreate: () => void;
  creating?: boolean;
}) {
  const { t } = useTranslation();
  const columns = useMemo(() => splitMasonryColumns(items, 2), [items]);
  return (
    <ScrollView style={styles.gifWrap} contentContainerStyle={styles.gifScrollContent}>
      <TouchableOpacity style={styles.gifAddButton} onPress={onCreate} disabled={creating}>
        {creating ? (
          <Spinner place="cikartmaGif" />
        ) : (
          <>
            <Plus size={16} color="#FFFFFF" />
            <Text style={styles.gifAddButtonText}>{t("emoji.addGif")}</Text>
          </>
        )}
      </TouchableOpacity>
      {items.length === 0 && <Text style={styles.gifEmptyText}>{t("emoji.gifEmpty")}</Text>}
      <View style={styles.gifColumns}>
        {columns.map((col, ci) => (
          <View key={ci} style={styles.gifColumn}>
            {col.map((item) => (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("sendGif")}
                key={item.id}
                style={[styles.gifTile, { aspectRatio: item.width / item.height }]}
                onPress={() =>
                  // Kullanici: "gif video gibi durmalı" - mesaj balonunun
                  // StickerMessageBubble mi GifMessageBubble mi kullanacagini
                  // (bkz. DMScreen.tsx) secebilmek icin kendi yuklenen
                  // (custom) GIF'ler de "gif-" onekli SABIT bir stickerId
                  // ("gif-custom") ile isaretlenir - gercek gorsel yine
                  // mediaUrl'den gelir, bu sadece bir TUR etiketidir.
                  onSend(item.isCustom ? "gif-custom" : item.id, item.isCustom ? item.url ?? null : null)
                }
              >
                <GifMedia source={item.source} style={styles.gifTileImage} />
              </TouchableOpacity>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function buildLayout(categories: { key: string; label: string; emojis: string[] }[], cols: number, rowHeight: number) {
  const items: ListItem[] = [];
  const sectionStartIndex: number[] = [];
  const layouts: { length: number; offset: number }[] = [];
  let offset = 0;
  categories.forEach((cat) => {
    sectionStartIndex.push(items.length);
    chunk(cat.emojis, cols).forEach((row) => {
      items.push({ type: "row", emojis: row });
      layouts.push({ length: rowHeight, offset });
      offset += rowHeight;
    });
  });
  return { items, sectionStartIndex, layouts };
}

const styles = StyleSheet.create({
  // Kullanici: "Yükselttiğimiz zaman mesaj kutusu ile şey yükselmemeli" -
  // composer'in konumu artik bu panelin GERCEK (surukleyerek buyutulmus)
  // yuksekligine BAGLI DEGIL (DMScreen sadece SABIT rawPx(PANEL_HEIGHT) kadar bir
  // bosluk birakiyor, composer o kadar yukari kayip SABIT kalıyor). Panel
  // kendi basina mutlak konumlu, altta sabitli, buyudukce composer'in
  // UZERINE degil sohbet listesinin UZERINE (yukari dogru) biniyor.
  panel: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "#15202B", zIndex: 10, overflow: "hidden" },
  // Kullanici: "tam acilabilir yari acilabilir" (bkz. panelHeight/level
  // state'i) - panel KUCULUP BUYUDUKCE icindeki FlatList'in (1900+ emoji)
  // "flex:1" ile hesaplanan GERCEK yuksekligi de HER SEFERINDE DEGISIYORDU,
  // bu da getItemLayout/viewability yeniden hesaplamasini tetikleyip
  // suruklemenin SON ANINDA (release) tarayiciyi SANIYELERCE kilitliyordu
  // (Playwright ile DOM-olcum/zamanlama testiyle dogrulandi - bkz. mouse
  // down/move/up sure olcumleri). Cozum: ICERIGI HER ZAMAN SABIT (en buyuk
  // olasi seviye - fullHeight) yukseklikte tutup SADECE DISARIDAKI "panel"
  // kutusunu (yukaridaki overflow:"hidden" ile) kirpiyoruz - FlatList
  // boyutu/layout hesabi ARTIK HIC DEGISMIYOR, sadece gorunen kisim
  // kisaliyor/uzuyor. (Gercek yukseklik - fullHeight - artik dinamik oldugu
  // icin burada SABIT bir deger degil, component icinde inline olarak
  // veriliyor.)
  panelContent: {},
  dragHandleWrap: { height: 18, alignItems: "center", justifyContent: "center" },
  dragHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.3)" },
  mainTabsRow: { flexDirection: "row", paddingHorizontal: 14, paddingTop: 8, gap: 8 },
  mainTabButton: {
    flex: 1,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.05)",
    alignItems: "center",
    justifyContent: "center",
  },
  mainTabButtonActive: { backgroundColor: "rgba(14,165,233,0.16)" },
  gifTabText: { color: "rgba(255,255,255,0.55)", fontSize: 13, fontWeight: "800", letterSpacing: 0.5 },
  gifTabTextActive: { color: "#FFFFFF" },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.08)",
    marginHorizontal: 14,
    marginTop: 10,
    paddingHorizontal: 14,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 14,
    paddingVertical: 0,
    includeFontPadding: false,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  searchGrid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 10, paddingTop: 8, gap: 2 },
  emojiCellWrap: { width: 40, height: 40, borderRadius: 10, justifyContent: "center", alignItems: "center" },
  noResults: { color: "rgba(255,255,255,0.6)", fontSize: 12, fontWeight: "500", textAlign: "center", marginTop: 30 },
  tabsRow: { flexGrow: 0 },
  // Emoji turu ikonlari: 9 ikon satira esit yayilir (kaydirma yok).
  categoryRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", height: 44, paddingHorizontal: 12 },
  categoryButton: { width: 34, height: 34, borderRadius: 10, justifyContent: "center", alignItems: "center" },
  categoryButtonActive: { backgroundColor: "rgba(255,255,255,0.10)" },
  // ScrollView'in KENDI "style" prop'una verilen yukseklik web'de etkisiz
  // kaliyordu (paket ikonlari - 40px - kategori ikonlarindan - 34px - daha
  // uzun oldugu icin ScrollView'in kendiliginden hesapladigi yukseklik
  // YETERSIZ kalip ustten kesiyordu) - bunun yerine ScrollView'i SARAN,
  // acik yukseklikli duz bir View kullaniliyor.
  packTabsRowWrap: { height: 52 },
  tabsRowContent: { paddingHorizontal: 10, paddingVertical: 6, gap: 4 },
  tabButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.06)",
    justifyContent: "center",
    alignItems: "center",
  },
  tabIcon: { fontSize: 17 },
  listContent: { paddingHorizontal: 10, paddingBottom: 20 },
  emojiRow: { flexDirection: "row", height: rawPx(ROW_HEIGHT), alignItems: "center" },
  emojiCell: { flex: 1, height: 36, borderRadius: 10, justifyContent: "center", alignItems: "center", marginRight: 2 },
  stickerWrap: { flex: 1 },
  packTabButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "transparent",
    justifyContent: "center",
    alignItems: "center",
  },
  packTabIcon: { width: "100%", height: "100%", borderRadius: 10 },
  stickerGrid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 6, paddingTop: 4, paddingBottom: 12 },
  stickerGridCell: { width: "20%", aspectRatio: 1, justifyContent: "center", alignItems: "center" },
  stickerImage: { width: "72%", height: "72%" },
  // "Çıkartma oluştur" - PollComposerModal'daki secenek fotografi ekleme
  // dugmesiyle AYNI kesikli-cerceve dili (bkz. optionImageButton).
  createStickerCell: {
    width: "20%",
    aspectRatio: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
    padding: 8,
  },
  createStickerInner: {
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "rgba(255,255,255,0.5)",
    borderRadius: 14,
  },
  createStickerText: { color: "#FFFFFF", fontSize: 10, fontWeight: "700", textAlign: "center" },
  // GIF masonry akisi - Etiket grid'inden (sabit kare hucreler) BILINCLI
  // olarak farkli: her hucre kendi GERCEK en-boy oraniyla (bkz. gifPacks.ts
  // width/height) gosterilir.
  gifWrap: { flex: 1 },
  gifEmptyText: { color: "rgba(255,255,255,0.5)", fontSize: 13, lineHeight: 19, textAlign: "center", paddingHorizontal: 28, paddingTop: 18 },
  gifScrollContent: { paddingHorizontal: 3, paddingTop: 8, paddingBottom: 16, gap: 10 },
  gifAddButton: {
    flexDirection: "row",
    height: 40,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "rgba(255,255,255,0.5)",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  gifAddButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  // Kullanici: "aralarındaki boşlukta 3 px olmalı" + "kenarları daha sivri
  // olmalı" - masonry grid'inin kare Etiket grid'inden (12px/8px) BILINCLI
  // olarak keskin/sik bir "video klibi" hissine cekilmesi.
  gifColumns: { flexDirection: "row", gap: 3 },
  gifColumn: { flex: 1, gap: 3 },
  gifTile: { width: "100%", borderRadius: 3, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.04)" },
  gifTileImage: { width: "100%", height: "100%" },
});

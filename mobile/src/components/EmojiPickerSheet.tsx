import { a11y } from "../utils/a11y";
import BackIcon from "./BackIcon";
import { s as scalePx, raw as rawPx } from "../utils/screenScale";
import { st } from "../utils/safeTop";
import React, { useMemo, useRef, useState } from "react";
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet, FlatList, ScrollView } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import { useQuickReactions, replaceQuickReaction } from "../utils/quickReactions";
import { useFonts, BebasNeue_400Regular } from "@expo-google-fonts/bebas-neue";
import { getEmojiCategories } from "../data/emojiCategories";
import { searchEmojis } from "../data/emojiSearch";
import Icon from "./Icon";
import AppBackground from "./AppBackground";
import { upper } from "../utils/upper";

const COLS = 7;
const HEADER_HEIGHT = scalePx(38);
const ROW_HEIGHT = scalePx(56);

type ListItem = { type: "header"; title: string } | { type: "row"; emojis: string[] };

function chunk<T>(arr: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < arr.length; i += size) rows.push(arr.slice(i, i + size));
  return rows;
}

interface Props {
  visible: boolean;
  selected: string;
  onSelect: (emoji: string) => void;
  onClose: () => void;
  /** Verilirse pencerenin ustunde hizli tepki kutusundaki emojiler bir
   *  cercevede gosterilir ve DEGISTIRILEBILIR: cercevedeki bir emojiye
   *  dokun, sonra asagidan yenisini sec. */
  customizeQuickReactions?: boolean;
}

/** Hizli Tepki icin TAM emoji klavyesi (unicode-emoji-json'daki ~1900 emoji,
 * Unicode'un resmi 9 kategorisine gore gruplanmis) - FlatList + onceden
 * hesaplanmis sabit satir yukseklikleriyle (getItemLayout) virtualize
 * edildigi icin 1900+ emoji olmasina ragmen akici kaydiriliyor, ustteki
 * kategori sekmelerine basinca ilgili bolume aninda ziplanabiliyor. */
export default function EmojiPickerSheet({ visible, selected, onSelect, onClose, customizeQuickReactions }: Props) {
  const { t, i18n } = useTranslation();
  const [fontsLoaded] = useFonts({ BebasNeue_400Regular });
  const listRef = useRef<FlatList<ListItem>>(null);
  const [query, setQuery] = useState("");
  const searching = query.trim().length > 0;
  const searchResults = useMemo(() => searchEmojis(query), [query]);
  const emojiCategories = useMemo(() => getEmojiCategories(), [i18n.language]);

  const quickReactions = useQuickReactions();
  // Cercevede secili yuva (degistirilecek emoji). null = secim yok: asagidan
  // secilen emoji dogrudan tepki olarak verilir.
  const [slot, setSlot] = useState<number | null>(null);

  function handleClose() {
    setQuery("");
    setSlot(null);
    onClose();
  }

  function pick(emoji: string) {
    if (customizeQuickReactions && slot !== null) {
      replaceQuickReaction(slot, emoji);
      setSlot(null);
      return;
    }
    onSelect(emoji);
  }

  const { items, sectionStartIndex, layouts } = useMemo(() => {
    const items: ListItem[] = [];
    const sectionStartIndex: number[] = [];
    const layouts: { length: number; offset: number }[] = [];
    let offset = 0;
    emojiCategories.forEach((cat) => {
      sectionStartIndex.push(items.length);
      items.push({ type: "header", title: cat.label });
      layouts.push({ length: HEADER_HEIGHT, offset });
      offset += HEADER_HEIGHT;
      chunk(cat.emojis, COLS).forEach((row) => {
        items.push({ type: "row", emojis: row });
        layouts.push({ length: ROW_HEIGHT, offset });
        offset += ROW_HEIGHT;
      });
    });
    return { items, sectionStartIndex, layouts };
  }, [emojiCategories]);

  function jumpTo(categoryIndex: number) {
    listRef.current?.scrollToIndex({ index: sectionStartIndex[categoryIndex], animated: true });
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose} statusBarTranslucent>
      <View style={styles.screen}>
        <AppBackground />
        <View style={styles.header}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("back")} onPress={handleClose} hitSlop={10} style={styles.backTouch}>
            <BackIcon color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={[styles.title, fontsLoaded && styles.titleFontLoaded]}>{upper(t("emoji.quickReactionTitle"))}</Text>
          <Text style={styles.currentEmoji}>{selected}</Text>
        </View>

        {customizeQuickReactions && (
          <View style={styles.slotsWrap}>
            <View style={styles.slotsBar}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.slotsContent}>
                {quickReactions.map((emoji, i) => (
                  <TouchableOpacity
                    key={`${i}-${emoji}`}
                    accessibilityRole="button"
                    accessibilityLabel={emoji}
                    activeOpacity={0.7}
                    style={[styles.slotCell, slot === i && styles.slotCellOn]}
                    onPress={() => setSlot((cur) => (cur === i ? null : i))}
                  >
                    <Text style={styles.slotEmoji}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
            <Text style={styles.slotsHint}>{slot === null ? t("emoji.slotsHint") : t("emoji.slotsHintPick")}</Text>
          </View>
        )}

        <LinearGradient colors={["#FFFFFF", "#38BDF8"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.searchBarBorder}>
          <LinearGradient
            colors={["#0c1a28", "#13293f", "#1b3752"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.searchBar}
          >
            <Icon name="search" size={18} color="#FFFFFF" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t("emoji.searchPlaceholder")}
              placeholderTextColor="rgba(186,214,235,0.45)"
              style={styles.searchInput}
            />
            {searching && (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("clearSearch")} onPress={() => setQuery("")} hitSlop={10}>
                <Icon name="close" size={16} color="rgba(255,255,255,0.5)" />
              </TouchableOpacity>
            )}
          </LinearGradient>
        </LinearGradient>

        {!searching && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.tabsRow}
            contentContainerStyle={styles.tabsRowContent}
          >
            {emojiCategories.map((cat, i) => (
              <TouchableOpacity key={cat.key} style={styles.tabButton} onPress={() => jumpTo(i)}>
                <Text style={styles.tabIcon}>{cat.icon}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {searching ? (
          searchResults.length === 0 ? (
            <Text style={styles.noResults}>{t("emoji.noResults")}</Text>
          ) : (
            <ScrollView contentContainerStyle={styles.searchGrid}>
              {searchResults.map((emoji) => (
                <TouchableOpacity
                  key={emoji}
                  style={[styles.emojiCellWrap, emoji === selected && styles.emojiCellSelected]}
                  onPress={() => pick(emoji)}
                >
                  <Text style={styles.emojiText}>{emoji}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )
        ) : (
          <FlatList
            ref={listRef}
            data={items}
            keyExtractor={(item, index) => (item.type === "header" ? `h-${index}` : `r-${index}`)}
            getItemLayout={(_data, index) => ({ ...layouts[index], index })}
            renderItem={({ item }) =>
              item.type === "header" ? (
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionHeaderText}>{upper(item.title)}</Text>
                </View>
              ) : (
                <View style={styles.emojiRow}>
                  {item.emojis.map((emoji) => (
                    <TouchableOpacity
                      key={emoji}
                      style={[styles.emojiCell, emoji === selected && styles.emojiCellSelected]}
                      onPress={() => pick(emoji)}
                    >
                      <Text style={styles.emojiText}>{emoji}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )
            }
            initialNumToRender={24}
            windowSize={8}
            contentContainerStyle={styles.listContent}
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "transparent" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingTop: st(54),
    paddingBottom: 14,
  },
  // Hizli tepki kutusunun AYNISI (bkz. QuickReactionBar.tsx) - buradan duzenlenir.
  slotsWrap: { paddingHorizontal: 16, marginBottom: 12 },
  slotsBar: { borderRadius: 24, backgroundColor: "#122238", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", padding: 4 },
  slotsContent: { gap: 2, alignItems: "center" },
  slotCell: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "transparent" },
  slotCellOn: { backgroundColor: "rgba(255,255,255,0.16)", borderColor: "#FFFFFF" },
  slotEmoji: { fontSize: 22, lineHeight: 28, height: 28, textAlign: "center", textAlignVertical: "center", includeFontPadding: false, transform: [{ translateY: 0.8 }] },
  slotsHint: { color: "#9AA4B2", fontSize: 12, marginTop: 7, marginLeft: 6 },
  backTouch: { outlineWidth: 0, outlineStyle: "none" } as any,
  title: { color: "#FFFFFF", fontSize: 16, fontWeight: "800", letterSpacing: 0.3 },
  titleFontLoaded: { fontFamily: "BebasNeue_400Regular", fontWeight: "400", fontSize: 22, letterSpacing: 1.4 },
  currentEmoji: { fontSize: 24, width: 24, textAlign: "right" },
  searchBarBorder: {
    borderRadius: 27,
    padding: 2,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    height: 48,
    borderRadius: 26,
    paddingHorizontal: 18,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 15,
    paddingVertical: 0,
    includeFontPadding: false,
    outlineWidth: 0,
    outlineStyle: "none",
  } as any,
  searchGrid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 12, paddingTop: 10, gap: 4 },
  emojiCellWrap: { width: 48, height: 48, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  noResults: { color: "rgba(255,255,255,0.6)", fontSize: 12, fontWeight: "500", textAlign: "center", marginTop: 40 },
  tabsRow: { flexGrow: 0 },
  tabsRowContent: { paddingHorizontal: 12, paddingVertical: 8, gap: 6 },
  tabButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.06)",
    justifyContent: "center",
    alignItems: "center",
  },
  tabIcon: { fontSize: 22 },
  listContent: { paddingHorizontal: 12, paddingBottom: 40 },
  sectionHeader: { justifyContent: "center", height: rawPx(HEADER_HEIGHT) },
  sectionHeaderText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
  },
  emojiRow: { flexDirection: "row", height: rawPx(ROW_HEIGHT), alignItems: "center" },
  emojiCell: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 4,
  },
  emojiCellSelected: { backgroundColor: "rgba(14,165,233,0.25)", borderWidth: 1.5, borderColor: "#0EA5E9" },
  emojiText: { fontSize: 30 },
});

import { a11y } from "../utils/a11y";
import { s as scalePx } from "../utils/screenScale";
import React, { useEffect, useRef, useState } from "react";
import { Modal, View, Text, Image, TouchableOpacity, FlatList, ScrollView, StyleSheet } from "react-native";
import Spinner from "./Spinner";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import * as MediaLibrary from "expo-media-library/legacy";
import { CircleArrowDown, ChevronDown, Play } from "../scaled/lucide";
import { formatDuration } from "../utils/format";
import { theme } from "../theme";
import RoomAnchoredSheet, { RoomAnchor } from "./RoomAnchoredSheet";

export interface GalleryPickedAsset {
  uri: string;
  type: "image" | "video";
  mimeType?: string | null;
  // Saniye (sadece videolarda).
  duration?: number;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onConfirm: (assets: GalleryPickedAsset[]) => void;
  maxSelection?: number;
  // Profil gonderisi (UserProfileScreen) icin: sadece fotograflar listelenir
  // (gonderiye video eklenemiyor). Verilmezse foto + video (mesajlar).
  photosOnly?: boolean;
  // Sadece RoomScreen.tsx'ten verilir - bkz. LocationPickerModal'daki AYNI prop.
  roomAnchor?: RoomAnchor;
}

const COLUMNS = 3;

/** Uygulama ici ozel galeri izgara ekrani - paylas menusundeki "Galeriden
 * Sec" ve hizli kamera ekranindaki galeri ikonu AYNI bu ekrani acar
 * (kullanicinin istegi, OS'in kendi galeri uygulamasi yerine).
 *
 * ONEMLI: "expo-media-library"in YENI sinif-tabanli API'si (Query/Asset,
 * v57+) web'de MODUL YUKLENIRKEN requireNativeModule ile COKUYOR (hicbir
 * web karsiligi yok, tum uygulamayi patlatiyor). "expo-media-library/legacy"
 * alt-yolu ise eski ExpoMediaLibrary binding'ini kullaniyor ve bunun GERCEK
 * bir web karsiligi (ExpoMediaLibrary.web.ts) var - sadece izinleri
 * "verilmedi" dondurur, modul yuklemede COKMEZ. Bu yuzden BURADA ozellikle
 * "/legacy" alt-yolu kullanildi. web'de yine de gercek foto listeleme
 * YAPILAMIYOR (tarayicilar JS'in galeriyi keyfi listelemesine izin
 * vermiyor) - bu yuzden cagiran taraf (DMScreen.tsx pickImage) web'de bu
 * ekrani hic acmiyor, eski ImagePicker.launchImageLibraryAsync akisina
 * duser. */
export default function GalleryPickerModal({ visible, onClose, onConfirm, maxSelection = 10, roomAnchor, photosOnly = false }: Props) {
  const mediaTypes: MediaLibrary.MediaTypeValue[] = photosOnly ? ["photo"] : ["photo", "video"];
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [assets, setAssets] = useState<MediaLibrary.Asset[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  // Kullanici: "Secim rozetleri ancak bir tanesini basili tutarak
  // sectigimizde cikmali" - WhatsApp/Fotograflar gibi, rozetler normalde
  // GIZLI, sadece bir fotografa UZUN BASILINCA secim modu acilir ve
  // rozetler gorunur olur; son ogeyi de kaldirinca secim modundan cikilir.
  const [selectionMode, setSelectionMode] = useState(false);
  const [albums, setAlbums] = useState<MediaLibrary.Album[]>([]);
  const [selectedAlbum, setSelectedAlbum] = useState<MediaLibrary.Album | null>(null);
  const [albumMenuOpen, setAlbumMenuOpen] = useState(false);
  const endCursorRef = useRef<string | undefined>(undefined);
  const hasNextPageRef = useRef(true);
  const loadingMoreRef = useRef(false);
  const selectedAlbumRef = useRef<MediaLibrary.Album | null>(null);

  useEffect(() => {
    if (!visible) return;
    setSelectedIds([]);
    setSelectionMode(false);
    setSelectedAlbum(null);
    selectedAlbumRef.current = null;
    setAlbumMenuOpen(false);
    endCursorRef.current = undefined;
    hasNextPageRef.current = true;
    setAssets([]);
    setLoading(true);
    // Galeri okunamazsa (orn. Expo Go'nun kisitli erisimi) "izin yok" ekrani
    // gosterilir; yakalanmamis hata olusmaz.
    loadFirstPage().catch(() => {
      setPermissionDenied(true);
      setLoading(false);
    });
  }, [visible]);

  async function loadFirstPage() {
    // Yalnizca fotograf/video izni istenir: ses dosyasi izni (AUDIO) burada
    // gerekmez ve Expo Go'da tanimli olmadigi icin istek hata verirdi.
    const perm = await MediaLibrary.requestPermissionsAsync(false, ["photo", "video"]).catch(() => null);
    if (!perm || !perm.granted) {
      setPermissionDenied(true);
      setLoading(false);
      return;
    }
    setPermissionDenied(false);
    const [page, albumList] = await Promise.all([
      MediaLibrary.getAssetsAsync({
        first: 60,
        mediaType: mediaTypes,
        sortBy: ["creationTime"],
      }),
      MediaLibrary.getAlbumsAsync({ includeSmartAlbums: true }),
    ]);
    setAssets(page.assets);
    endCursorRef.current = page.endCursor;
    hasNextPageRef.current = page.hasNextPage;
    setAlbums(albumList.filter((a) => a.assetCount > 0).sort((a, b) => b.assetCount - a.assetCount));
    setLoading(false);
  }

  async function loadMore() {
    if (loadingMoreRef.current || !hasNextPageRef.current || permissionDenied) return;
    loadingMoreRef.current = true;
    const page = await MediaLibrary.getAssetsAsync({
      first: 60,
      after: endCursorRef.current,
      album: selectedAlbumRef.current ?? undefined,
      mediaType: mediaTypes,
      sortBy: ["creationTime"],
    });
    setAssets((prev) => [...prev, ...page.assets]);
    endCursorRef.current = page.endCursor;
    hasNextPageRef.current = page.hasNextPage;
    loadingMoreRef.current = false;
  }

  // Kullanici: "...galerinin alt şeylerinin yazdığı bir kutucuk acilsa"
  // - WhatsApp/Telegram'daki gibi baslik ("Galeri") tiklaninca albuem
  // (Kamera/Ekran goruntuleri/vb.) secim menusu acilir, secilen albume
  // gore izgara YENIDEN yuklenir.
  async function selectAlbum(album: MediaLibrary.Album | null) {
    setAlbumMenuOpen(false);
    setSelectedAlbum(album);
    selectedAlbumRef.current = album;
    setSelectedIds([]);
    setSelectionMode(false);
    setLoading(true);
    endCursorRef.current = undefined;
    hasNextPageRef.current = true;
    const page = await MediaLibrary.getAssetsAsync({
      first: 60,
      album: album ?? undefined,
      mediaType: mediaTypes,
      sortBy: ["creationTime"],
    });
    setAssets(page.assets);
    endCursorRef.current = page.endCursor;
    hasNextPageRef.current = page.hasNextPage;
    setLoading(false);
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      let next: string[];
      if (prev.includes(id)) {
        next = prev.filter((x) => x !== id);
      } else {
        if (prev.length >= maxSelection) return prev;
        next = [...prev, id];
      }
      if (next.length === 0) setSelectionMode(false);
      return next;
    });
  }

  function assetToPicked(a: MediaLibrary.Asset): GalleryPickedAsset {
    return {
      uri: a.uri,
      type: a.mediaType === "video" ? "video" : "image",
      mimeType: a.mediaType === "video" ? "video/mp4" : "image/jpeg",
      duration: a.mediaType === "video" ? a.duration : undefined,
    };
  }

  // Kullanici: "Uzun bastakiyle aynı olmalı, secim modu kapaliykende
  // acikken sectigimizde onizleme ekranini acmali" - tek tiklama HER
  // ZAMAN (secim modu acik ya da kapali farketmeksizin) o TEK ogeyi
  // dogrudan duzenleme/gonderme ekranina (SendMediaSheet/SendVideoSheet)
  // gotursun - uzun basip onay oku'na basmaya GEREK KALMADAN kisayol.
  // Coklu secime eklemek icin HER oge UZUN basilarak eklenir.
  function handleCellPress(id: string) {
    const asset = assets.find((a) => a.id === id);
    if (asset) onConfirm([assetToPicked(asset)]);
  }

  function handleCellLongPress(id: string) {
    if (!selectionMode) setSelectionMode(true);
    toggleSelect(id);
  }

  function handleConfirm() {
    const picked = selectedIds
      .map((id) => assets.find((a) => a.id === id))
      .filter((a): a is MediaLibrary.Asset => !!a)
      .map(assetToPicked);
    if (!picked.length) return;
    onConfirm(picked);
  }

  const screenContent = (
      <View style={styles.screen}>
        <View style={[styles.header, { paddingTop: roomAnchor ? 10 : insets.top + 40 }]}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("back")} style={styles.headerBtn} onPress={onClose} hitSlop={10}>
            <View style={{ transform: [{ rotate: "90deg" }] }}>
              <CircleArrowDown size={22} color="#FFFFFF" />
            </View>
          </TouchableOpacity>
          <TouchableOpacity style={styles.titleBtn} onPress={() => setAlbumMenuOpen((v) => !v)} hitSlop={6}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {selectedAlbum?.title ?? t("dm.galleryTitle")}
            </Text>
            <ChevronDown
              size={16}
              color="#FFFFFF"
              style={{ transform: [{ translateY: 1 }, { rotate: albumMenuOpen ? "180deg" : "0deg" }] }}
            />
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("confirm")} style={styles.headerBtn} onPress={handleConfirm} disabled={!selectedIds.length} hitSlop={10}>
            <View style={{ transform: [{ rotate: "180deg" }] }}>
              <CircleArrowDown size={22} color={selectedIds.length ? "#FFFFFF" : theme.textMuted} />
            </View>
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.centerFill}>
            <Spinner place="medyaAcilirken" size="large" />
          </View>
        ) : permissionDenied ? (
          <View style={styles.centerFill}>
            <Text style={styles.permissionText}>{t("dm.galleryPermissionDenied")}</Text>
          </View>
        ) : (
          <FlatList
            data={assets}
            keyExtractor={(item) => item.id}
            numColumns={COLUMNS}
            onEndReached={loadMore}
            onEndReachedThreshold={0.5}
            contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
            renderItem={({ item }) => {
              const selected = selectedIds.includes(item.id);
              const order = selectedIds.indexOf(item.id);
              return (
                <TouchableOpacity
                  style={styles.cell}
                  activeOpacity={0.85}
                  onPress={() => handleCellPress(item.id)}
                  onLongPress={() => handleCellLongPress(item.id)}
                  delayLongPress={350}
                >
                  <Image source={{ uri: item.uri }} style={styles.cellImage} />
                  {item.mediaType === "video" && (
                    <View style={styles.videoBadge}>
                      <Play size={11} color="#FFFFFF" fill="#FFFFFF" />
                      <Text style={styles.videoBadgeText}>{formatDuration(item.duration || 0)}</Text>
                    </View>
                  )}
                  {selectionMode && (
                    <View style={[styles.selectBadge, selected && styles.selectBadgeActive]}>
                      {selected && <Text style={styles.selectBadgeText}>{order + 1}</Text>}
                    </View>
                  )}
                  {selected && <View style={styles.selectedOverlay} />}
                </TouchableOpacity>
              );
            }}
          />
        )}

        <Modal visible={albumMenuOpen} transparent animationType="fade" onRequestClose={() => setAlbumMenuOpen(false)}>
          <TouchableOpacity style={styles.albumMenuOverlay} activeOpacity={1} onPress={() => setAlbumMenuOpen(false)}>
            <View style={[styles.albumMenuCard, { marginTop: (roomAnchor ? 10 : insets.top + 40) + 44 + 10 }]}>
              <ScrollView style={{ maxHeight: scalePx(420) }}>
                <TouchableOpacity style={[styles.albumRow, !selectedAlbum && styles.albumRowSelected]} onPress={() => selectAlbum(null)}>
                  <Text style={styles.albumRowText}>{t("dm.galleryTitle")}</Text>
                </TouchableOpacity>
                {albums.map((album) => (
                  <TouchableOpacity
                    key={album.id}
                    style={[styles.albumRow, selectedAlbum?.id === album.id && styles.albumRowSelected]}
                    onPress={() => selectAlbum(album)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.albumRowText} numberOfLines={1}>
                        {album.title}
                      </Text>
                      <Text style={styles.albumRowCount}>{album.assetCount}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </TouchableOpacity>
        </Modal>
      </View>
  );

  if (roomAnchor) {
    return (
      <RoomAnchoredSheet visible={visible} onClose={onClose} {...roomAnchor}>
        {screenContent}
      </RoomAnchoredSheet>
    );
  }
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {screenContent}
    </Modal>
  );
}

const CELL_SIZE_PCT = 100 / COLUMNS;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#15202B" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  headerBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  headerTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  titleBtn: { flexDirection: "row", alignItems: "center", gap: 4, maxWidth: "60%" },
  albumMenuOverlay: { flex: 1 },
  albumMenuCard: {
    marginHorizontal: 16,
    backgroundColor: "#1E2A36",
    borderRadius: 14,
    paddingVertical: 4,
  },
  albumRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
  },
  albumRowSelected: { backgroundColor: "rgba(14,165,233,0.18)" },
  albumRowText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
  albumRowCount: { color: "rgba(255,255,255,0.5)", fontSize: 12, marginTop: 2 },
  centerFill: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  permissionText: { color: "rgba(255,255,255,0.7)", fontSize: 14, textAlign: "center" },
  cell: { width: `${CELL_SIZE_PCT}%`, aspectRatio: 1, padding: 1 },
  cellImage: { width: "100%", height: "100%", backgroundColor: "#1A1A1A" },
  videoBadge: {
    position: "absolute",
    left: 5,
    bottom: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  videoBadgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "600" },
  selectBadge: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  selectBadgeActive: { backgroundColor: "#FFFFFF", borderColor: "#FFFFFF" },
  selectBadgeText: { color: "#000000", fontSize: 11, fontWeight: "700" },
  selectedOverlay: {
    position: "absolute",
    top: 1,
    left: 1,
    right: 1,
    bottom: 1,
    backgroundColor: "rgba(14,165,233,0.2)",
  },
});

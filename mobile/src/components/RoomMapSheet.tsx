import { a11y } from "../utils/a11y";
import React from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { useTranslation } from "react-i18next";
import { CircleArrowDown } from "lucide-react-native";
import Icon from "./Icon";

export interface MapMarker {
  name: string;
  lat: number;
  lng: number;
  isMe: boolean;
  avatarUrl: string | null;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  markers: MapMarker[];
  hiddenCount: number;
}

// Leaflet (OpenStreetMap) - API key gerektirmeyen, ucretsiz bir harita
// kutuphanesi, WebView icinde CALISTIGI icin react-native-maps'in aksine
// Expo Go'da da native kod derlemeden calisir (bkz. MediaPickerSheet.tsx'teki
// YouTube WebView ile ayni mantik).
function buildMapHtml(markers: MapMarker[]): string {
  const center = markers.length
    ? { lat: markers[0].lat, lng: markers[0].lng }
    : { lat: 20, lng: 0 };
  const zoom = markers.length ? 11 : 2;
  const markersJson = JSON.stringify(markers);
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { height: 100%; margin: 0; padding: 0; background: #15202B; }
    /* Esri'nin koyu karolari her yeri INGILIZCE etiketliyordu (kullanici:
       "uygulama dili Turkce iken harita da Turkce olmayacak mi") - standart
       OpenStreetMap karolari her yeri KENDI YEREL adiyla gosteriyor (Turkiye
       Turkce, Ukrayna Ukraynaca vb., uygulamanin TR/EN ayarini TAKIP ETMEZ
       ama Esri'nin hep Ingilizce gostermesinden daha dogal). Koyu gorunumu
       bu filtre ile taklit ediyoruz (renkleri ters cevirip hue'yu geri
       donduruyor) - gercek bir koyu tema DEGIL, CSS hilesi. */
    .leaflet-tile-pane { filter: invert(1) hue-rotate(180deg) brightness(0.85) contrast(0.9) saturate(0.55); }
    .leaflet-control-attribution { font-size: 9px; background: rgba(21,32,43,0.75); color: rgba(255,255,255,0.6); }
    .leaflet-control-attribution a { color: rgba(255,255,255,0.8); }
    .luna-avatar-wrap { display: flex; flex-direction: column; align-items: center; }
    .luna-avatar, .luna-avatar-fallback {
      width: 36px; height: 36px; border-radius: 18px; border: 2px solid #FFFFFF;
      background-size: cover; background-position: center;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 1px 4px rgba(0,0,0,0.5);
    }
    .luna-avatar-me { border-color: #38BDF8; }
    .luna-avatar-fallback { color: #fff; font-weight: 700; font-size: 14px; }
    .luna-avatar-shadow { width: 14px; height: 5px; border-radius: 7px; background: rgba(0,0,0,0.4); margin-top: 2px; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const markers = ${markersJson};
    // Avatar.tsx'teki colorForName ile BIREBIR AYNI hash fonksiyonu - pp'si
    // olmayan katilimcilarin harf rozeti, uygulamanin her yerindeki (profil,
    // katilimcilar listesi vb.) AYNI sabit rengi alsin diye.
    const AVATAR_COLORS = ['#F97316', '#10B981', '#3B82F6', '#EC4899', '#EAB308', '#8B5CF6', '#14B8A6'];
    function colorForName(name) {
      let hash = 0;
      for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
      return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
    }
    const map = L.map('map', { zoomControl: false }).setView([${center.lat}, ${center.lng}], ${zoom});
    // Leaflet'in kendi "Leaflet" reklam linki (kullanici: "sag alttaki
    // Leaflet yazan kutuyu kaldiralim") zorunlu DEGIL, kaldirilabilir -
    // ama kaynak atfi (asagidaki tileLayer'in attribution'i) OpenStreetMap/
    // Esri kullanim sartlari geregi KALMAK ZORUNDA, sadece daha sonuk/kucuk
    // gosteriliyor (bkz. yukarisindaki .leaflet-control-attribution stili).
    map.attributionControl.setPrefix(false);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);
    const leafletMarkers = markers.map((m) => {
      const meClass = m.isMe ? ' luna-avatar-me' : '';
      const inner = m.avatarUrl
        ? '<div class="luna-avatar' + meClass + '" style="background-image:url(\\'' + m.avatarUrl + '\\')"></div>'
        : '<div class="luna-avatar-fallback' + meClass + '" style="background:' + colorForName(m.name) + '">' + (m.name.trim().charAt(0).toUpperCase() || '?') + '</div>';
      const icon = L.divIcon({
        className: '',
        html: '<div class="luna-avatar-wrap">' + inner + '<div class="luna-avatar-shadow"></div></div>',
        iconSize: [40, 47],
        iconAnchor: [20, 47],
      });
      return L.marker([m.lat, m.lng], { icon }).addTo(map);
    });
    // Katilimcilar birbirinden UZAKSA (orn. farkli sehirlerde) sabit zoom
    // SADECE ilk katilimciyi gosterip digerlerini ekran disinda birakiyordu -
    // 2+ pin varken haritayi HEPSI gorunecek sekilde otomatik kadrajliyoruz.
    if (leafletMarkers.length > 1) {
      map.fitBounds(L.featureGroup(leafletMarkers).getBounds().pad(0.25));
    }
  </script>
</body>
</html>`;
}

/** Oda icindeki "Haritayi Goster" butonuyla acilan gercek harita - Konumu
 * Gizle KAPALI olan katilimcilarin GPS konumunu pin olarak gosterir (bkz.
 * RoomScreen.tsx showMap / src/utils/locationSettings.ts). */
// LocationPickerModal.tsx'teki (DM/kisi mesaji sayfasinda "Konum" ile konum
// paylasirken acilan ekran) AYNI lacivert tema - kullanici: "konumu
// paylasmak icin kisi mesaji sayfasindaki konum onizleme ekranina bu ekran
// hic benzemiyor" - oncesinde theme.bg/theme.text (siyaha yakin genel
// renkler) kullaniliyordu, simdi o ekranla BIREBIR AYNI renk kodu + header
// duzeni (dairesel geri ok dugmesi) kullaniliyor.
const MAP_BG = "#15202B";

export default function RoomMapSheet({ visible, onClose, markers, hiddenCount }: Props) {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {/* LocationPickerModal.tsx'teki konum secim ekraniyla AYNI desen: tum
          icerik TEK bir flex:1 + dolu arka planli "screen" sarmalayicinin
          icinde - boylece WebView (react-native-webview) desteklenmeyen bir
          ortamda kucuk bir yedek kutuya dusse bile, arkada hala acik duran
          baska bir ekran (orn. ParticipantsModal) hicbir zaman gorunmez. */}
      <View style={styles.screen}>
        <View style={[styles.header, { paddingTop: insets.top + 40 }]}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={a11y("back")} style={styles.headerBtn} onPress={onClose} hitSlop={10}>
            <View style={{ transform: [{ rotate: "90deg" }] }}>
              <CircleArrowDown size={22} color="#FFFFFF" />
            </View>
          </TouchableOpacity>
          <Text style={styles.title}>{t("roomMap.title")}</Text>
          <View style={styles.headerBtn} />
        </View>
        <View style={styles.mapWrap}>
          {markers.length === 0 ? (
            <View style={styles.empty}>
              <Icon name="pin" size={32} color="rgba(255,255,255,0.4)" />
              <Text style={styles.emptyText}>{t("roomMap.emptyText")}</Text>
            </View>
          ) : (
            <WebView
              source={{ html: buildMapHtml(markers) }}
              style={styles.webview}
              originWhitelist={["*"]}
            />
          )}
        </View>
        {hiddenCount > 0 && (
          <View style={styles.hiddenBanner}>
            <Icon name="eyeOff" size={14} color="rgba(255,255,255,0.6)" />
            <Text style={styles.hiddenBannerText}>{t("roomMap.hiddenBanner", { count: hiddenCount })}</Text>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: MAP_BG },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  headerBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  title: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  mapWrap: { flex: 1, backgroundColor: MAP_BG, position: "relative" },
  webview: { flex: 1, backgroundColor: MAP_BG },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, paddingHorizontal: 40 },
  emptyText: { color: "rgba(255,255,255,0.6)", fontSize: 13, textAlign: "center", lineHeight: 19 },
  hiddenBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: "#1E2A36",
  },
  hiddenBannerText: { color: "rgba(255,255,255,0.6)", fontSize: 12 },
});

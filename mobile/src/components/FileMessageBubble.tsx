import React, { useRef, useState } from "react";
import i18n from "../i18n";
import UploadIndicator from "./UploadIndicator";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import DownloadIndicator from "./DownloadIndicator";
import { showAlert } from "./CustomAlert";
import { formatFileSize, fileIconFor } from "../utils/format";
import { downloadFile, openDownloadedFile } from "../utils/fileDownload";

interface Props {
  uri: string;
  fileName: string;
  fileSize?: number | null;
  mimeType?: string | null;
  /** Mesaj hala GONDERILIYORSA yerel kimligi: dugme yerine yukleme halkasi cikar. */
  uploadId?: string | null;
}

const FILE_COLOR = "#F28B82";

/** Sohbette gelen/giden genel dosya (pdf/zip/vb.) balonu - dokununca
 * cihaza indirip (native: expo-sharing ile "Paylas/Kaydet" sayfasini acar,
 * web: dogrudan yeni sekmede acar) kullaniciya birakir. Ikon kutusunun
 * kosesindeki rozet dosya uzantisini gosterir (orn. "PDF"). */
export default function FileMessageBubble({ uri, fileName, fileSize, mimeType, uploadId }: Props) {
  const [downloading, setDownloading] = useState(false);
  // 0-1 arasi ilerleme; null = toplam boyut bilinmiyor.
  const [progress, setProgress] = useState<number | null>(null);
  // Indirme bitince ikon "tamam" isaretine doner; dosya cihazda durdugu
  // icin tekrar dokununca YENIDEN indirilmez, dogrudan acilir.
  const [downloaded, setDownloaded] = useState(false);
  const localUriRef = useRef<string | null>(null);
  const Icon = fileIconFor(mimeType, fileName);
  const dotIndex = fileName.lastIndexOf(".");
  const ext = dotIndex > -1 ? fileName.slice(dotIndex + 1, dotIndex + 5).toUpperCase() : "";

  async function handlePress() {
    if (downloading) return;
    try {
      if (!localUriRef.current) {
        setDownloading(true);
        setProgress(null);
        localUriRef.current = await downloadFile(uri, fileName, setProgress);
        setDownloaded(true);
        setDownloading(false);
        // "Tamam" isareti gorunsun, sonra acma sayfasi gelsin.
        await new Promise((resolve) => setTimeout(resolve, 450));
      }
      await openDownloadedFile(localUriRef.current, mimeType);
    } catch (err: any) {
      localUriRef.current = null;
      setDownloaded(false);
      showAlert(i18n.t("viewer.downloadFailedTitle"), err?.message || i18n.t("viewer.fileDownloadFailedBody"));
    } finally {
      setDownloading(false);
    }
  }

  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.8} onPress={handlePress} disabled={downloading}>
      <View style={styles.iconWrap}>
        <Icon size={24} color={FILE_COLOR} />
        {!!ext && (
          <View style={styles.extBadge}>
            <Text style={styles.extBadgeText}>{ext}</Text>
          </View>
        )}
      </View>
      <View style={styles.textCol}>
        <Text style={styles.name} numberOfLines={1}>
          {fileName}
        </Text>
        {!!fileSize && <Text style={styles.size}>{formatFileSize(fileSize)}</Text>}
      </View>
      {uploadId ? (
        <UploadIndicator id={uploadId} size={26} color="rgba(255,255,255,0.9)" />
      ) : (
        <DownloadIndicator state={downloading ? "downloading" : downloaded ? "done" : "idle"} progress={progress} color="rgba(255,255,255,0.8)" />
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minWidth: 225,
    maxWidth: 260,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 8,
    padding: 12,
  },
  iconWrap: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: "rgba(242,139,130,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  extBadge: {
    position: "absolute",
    bottom: -4,
    right: -6,
    backgroundColor: FILE_COLOR,
    borderRadius: 4,
    paddingHorizontal: 3,
    paddingVertical: 1,
  },
  extBadgeText: { color: "#3F1414", fontSize: 7, fontWeight: "800" },
  textCol: { flex: 1, minWidth: 0 },
  name: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  size: { color: "rgba(255,255,255,0.75)", fontSize: 12, marginTop: 2 },
});

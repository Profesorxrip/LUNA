import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import SendVideoSheet from "./SendVideoSheet";
import { showAlert } from "./CustomAlert";
import { videoToGif } from "../utils/videoToGif";
import { GIF_MAX_VIDEO_SECONDS } from "../utils/customGifs";

/** Emoji panelindeki "GIF olustur"da UZUN bir video secilince acilir
 * (kisi, grup ve oda ekranlarinin ortak parcasi). Eskiden uzun video
 * dogrudan reddediliyordu; artik video onizleme ekrani acilir, kullanici
 * uclardan en fazla 15 saniyelik bolumu secer ve o bolum GIF'e cevrilir. */
export default function GifFromVideoSheet({ uri, onClose, onCreated }: { uri: string | null; onClose: () => void; onCreated: (gifUrl: string) => void | Promise<void> }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  return (
    <SendVideoSheet
      visible={!!uri}
      uri={uri}
      uploading={busy}
      uploadProgress={progress}
      gifMaxSeconds={GIF_MAX_VIDEO_SECONDS}
      onCancel={() => {
        if (!busy) onClose();
      }}
      onSend={async (_caption, meta) => {
        if (!uri || busy) return;
        setBusy(true);
        setProgress(0);
        try {
          const gifUrl = await videoToGif(uri, { ...meta, wholeSelection: true }, setProgress);
          await onCreated(gifUrl);
          onClose();
        } catch (err: any) {
          showAlert(t("dm.sendFailedTitle"), err?.message || t("dm.genericSendErrorBody"));
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}

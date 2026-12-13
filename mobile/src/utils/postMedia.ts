/** Gonderilerde fotograf ve video AYNI "image_urls" listesinde tutuluyor
 * (veritabaninda yeni alan gerekmesin diye). Video, yuklenen dosyanin
 * uzantisindan taninir - uygulama videolari .mp4/.mov/.webm olarak yukler. */
const VIDEO_EXTENSIONS = ["mp4", "mov", "m4v", "webm", "3gp", "m3u8"];

export function isVideoUrl(url: string): boolean {
  const clean = url.split("?")[0].split("#")[0].toLowerCase();
  const ext = clean.split(".").pop() || "";
  return VIDEO_EXTENSIONS.includes(ext);
}

/** Yukleme icin uzanti ve icerik tipi - once secicinin verdigi mimeType,
 * yoksa yerel dosya adinin uzantisi. */
export function postMediaFileInfo(uri: string, type: "image" | "video", mimeType?: string | null): { ext: string; contentType: string } {
  const mime = (mimeType || "").toLowerCase();
  if (type === "video") {
    if (mime.includes("quicktime")) return { ext: "mov", contentType: "video/quicktime" };
    if (mime.includes("webm")) return { ext: "webm", contentType: "video/webm" };
    const uriExt = uri.split("?")[0].split(".").pop()?.toLowerCase() || "";
    if (uriExt === "mov") return { ext: "mov", contentType: "video/quicktime" };
    if (uriExt === "webm") return { ext: "webm", contentType: "video/webm" };
    return { ext: "mp4", contentType: "video/mp4" };
  }
  if (mime.includes("png")) return { ext: "png", contentType: "image/png" };
  const uriExt = uri.split("?")[0].split(".").pop()?.toLowerCase() || "";
  if (uriExt === "png") return { ext: "png", contentType: "image/png" };
  return { ext: "jpg", contentType: "image/jpeg" };
}

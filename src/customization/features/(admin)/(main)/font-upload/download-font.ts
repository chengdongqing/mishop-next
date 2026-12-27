import { downloadBlobFile } from "@pod/utils/file";

const fontSuffixes = /\.(woff2?|ttf|otf)$/i;
const localMedia = /^\/api\/customization\/media\/[a-zA-Z0-9_-]{1,128}$/;

function fontExtension(bytes: Uint8Array): string | undefined {
  if (bytes.length !== 4) return;
  const signature = String.fromCharCode(...bytes);
  if (signature === "wOF2") return "woff2";
  if (signature === "wOFF") return "woff";
  if (signature === "OTTO") return "otf";
  if (bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0) return "ttf";
}

export async function fontDownloadFilename(name: string, blob: Blob): Promise<string> {
  const extension = fontExtension(new Uint8Array(await blob.slice(0, 4).arrayBuffer()));
  if (!extension) throw new Error("Unsupported font format");
  const mime = blob.type.split(";")[0].trim().toLowerCase();
  if (mime && mime !== "application/octet-stream" && mime !== "font/" + extension) {
    throw new Error("Font media format mismatch");
  }
  const safeName = name
    .replace(/[\p{Cc}<>:"/\\|?*]/gu, "_")
    .trim()
    .replace(/^[. ]+|[. ]+$/g, "");
  const existing = safeName.match(fontSuffixes);
  if (existing?.[1].toLowerCase() === extension) return safeName;
  const base = safeName.replace(fontSuffixes, "").replace(/[. ]+$/g, "") || "font";
  return base + "." + extension;
}

export async function downloadFontFile(name: string, source: string) {
  if (!localMedia.test(source)) throw new Error("Unsupported font source");
  const response = await fetch(source, { redirect: "error" });
  if (!response.ok) throw new Error("Font download failed");
  const blob = await response.blob();
  downloadBlobFile(await fontDownloadFilename(name, blob), blob);
}

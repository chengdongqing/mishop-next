const formats = {
  "image/jpeg": {
    ext: "jpg",
    kind: "image",
    signature: (b: Uint8Array) => b[0] === 255 && b[1] === 216 && b[2] === 255,
  },
  "image/png": {
    ext: "png",
    kind: "image",
    signature: (b: Uint8Array) => [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => b[i] === v),
  },
  "image/gif": {
    ext: "gif",
    kind: "image",
    signature: (b: Uint8Array) => ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a",
  },
  "image/webp": {
    ext: "webp",
    kind: "image",
    signature: (b: Uint8Array) => ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP",
  },
  "video/mp4": {
    ext: "mp4",
    kind: "video",
    signature: (b: Uint8Array) => ascii(b, 4, 8) === "ftyp",
  },
  "video/webm": {
    ext: "webm",
    kind: "video",
    signature: (b: Uint8Array) => [26, 69, 223, 163].every((v, i) => b[i] === v),
  },
} as const;
function ascii(bytes: Uint8Array, start: number, end: number) {
  return String.fromCharCode(...Array.from(bytes.slice(start, end)));
}
export type MediaKind = "image" | "video";
export const mediaLimit = (kind: MediaKind) =>
  kind === "image" ? 8 * 1024 * 1024 : 150 * 1024 * 1024;
export function mediaType(mime: string, kind: MediaKind) {
  const format = formats[mime as keyof typeof formats];
  return format?.kind === kind ? format : undefined;
}
export function mediaMime(filename: string) {
  const ext = filename.split(".").at(-1)?.toLowerCase();
  if (ext === "jpeg") return "image/jpeg";
  return Object.entries(formats).find(([, v]) => v.ext === ext)?.[0];
}
/** Parse a single byte range without trusting client-supplied lengths. */
export function byteRange(raw: string, size: number): { start: number; end: number } | null {
  if (!Number.isSafeInteger(size) || size <= 0) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(raw);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  let end = match[1] ? (match[2] ? Number(match[2]) : size - 1) : size - 1;
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    start >= size ||
    end < start
  )
    return null;
  end = Math.min(end, size - 1);
  return { start, end };
}

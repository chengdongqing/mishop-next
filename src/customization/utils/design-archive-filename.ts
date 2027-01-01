/** Preserve the authored display name in local ZIP downloads, while removing
 * control characters/path separators and platform-reserved filename syntax. */
export function designArchiveFilename(name: unknown, artworkId: number): string {
  const fallback = `artwork-${artworkId}`;
  if (typeof name !== "string") return fallback + ".zip";
  let base = name
    .replace(/[\p{Cc}\p{Cs}<>:"/\\|?*]/gu, "_")
    .trim()
    .replace(/(?:\.zip)+$/i, "")
    .replace(/^[. ]+|[. ]+$/g, "");
  if (!base) return fallback + ".zip";
  // Windows forbids these device basenames even when they have an extension.
  if (/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(base)) base = "_" + base;
  const encoder = new TextEncoder();
  let safe = "",
    bytes = 0;
  for (const part of base) {
    const size = encoder.encode(part).length;
    if (bytes + size > 240) break;
    safe += part;
    bytes += size;
  }
  return (safe.replace(/[. ]+$/g, "") || fallback) + ".zip";
}

/** RFC 6266/5987 ASCII fallback plus a Unicode filename. Never place raw
 * Unicode or untrusted header text in the HTTP header. */
export function designArchiveDisposition(name: unknown, artworkId: number): string {
  const encoded = encodeURIComponent(designArchiveFilename(name, artworkId)).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="artwork-${artworkId}.zip"; filename*=UTF-8''${encoded}`;
}

/** The visible editor/card name takes priority over a saved server name, but
 * this affects only the download name, never the archived design contents. */
export function designArchiveResponseFilename(
  artworkId: number,
  currentName?: string,
  disposition?: string | null,
): string {
  if (currentName?.trim()) return designArchiveFilename(currentName, artworkId);
  const encoded = disposition?.match(/filename\*\s*=\s*UTF-8''([^;]+)/i)?.[1];
  if (encoded) {
    try {
      return designArchiveFilename(decodeURIComponent(encoded.trim()), artworkId);
    } catch {
      /* Retain the fixed safe fallback for a malformed header. */
    }
  }
  return designArchiveFilename(undefined, artworkId);
}

/** Imported Xiaomi 13 Ultra source uses exactly this remote product-image directory.
 * It is a media-only exception: the document still has no remote script/connect/frame capability. */
export const XIAOMI_MEDIA_ORIGIN = "https://cdn.cnbj1.fds.api.mi-img.com";
export const XIAOMI_MEDIA_PATH = "/product-images/xiaomi-13-Ulimited-edition1byfh9/";
export const XIAOMI_MEDIA_PREFIX = XIAOMI_MEDIA_ORIGIN + XIAOMI_MEDIA_PATH;
export const XIAOMI_SPECS_MEDIA_PATH = "/product-images/xiaomi-13-ultraeyyn4y/specs/";
export const XIAOMI_SPECS_MEDIA_PREFIX = XIAOMI_MEDIA_ORIGIN + XIAOMI_SPECS_MEDIA_PATH;
export const DYNAMIC_MEDIA_CSP = `img-src data: ${XIAOMI_MEDIA_PREFIX} ${XIAOMI_SPECS_MEDIA_PREFIX}; media-src ${XIAOMI_MEDIA_PREFIX};`;
type MediaKind = "image" | "video" | "either";
export function allowedDynamicMedia(raw: string, kind: MediaKind): boolean {
  const value = raw.trim();
  if (
    kind !== "video" &&
    /^data:image\/(?:png|jpeg|jpg|gif|webp|avif|svg\+xml)(?:;[^,]*)?,/i.test(value)
  )
    return true;
  try {
    const url = new URL(value);
    if (
      url.origin !== XIAOMI_MEDIA_ORIGIN ||
      url.username ||
      url.password ||
      (!url.pathname.startsWith(XIAOMI_MEDIA_PATH) &&
        !url.pathname.startsWith(XIAOMI_SPECS_MEDIA_PATH))
    )
      return false;
    const image = /\.(?:jpe?g|png|webp|gif|avif|svg)$/i.test(url.pathname);
    const video =
      url.pathname.startsWith(XIAOMI_MEDIA_PATH) && /\.(?:mp4|webm)$/i.test(url.pathname);
    return kind === "image" ? image : kind === "video" ? video : image || video;
  } catch {
    return false;
  }
}
/** CSS may load images only through the image allowlist. CSP is the ultimate
 * enforcement boundary; this validation also catches accidental invalid URLs. */
export function allowedDynamicCss(css: string): boolean {
  const pattern = /\burl\s*\(/gi;
  for (const match of css.matchAll(pattern)) {
    let at = match.index + match[0].length;
    while (/\s/.test(css[at] ?? "")) at++;
    const quote = css[at] === "'" || css[at] === '"' ? css[at++] : "";
    const start = at;
    for (; at < css.length; at++) {
      if (css[at] === "\\") {
        at++;
        continue;
      }
      if (quote ? css[at] === quote : css[at] === ")") break;
    }
    if (at === css.length) return false;
    const raw = css.slice(start, at).trim();
    // Media URLs supplied by these templates are literal HTTPS or image data
    // strings. Reject CSS escapes rather than ambiguously resolving them.
    if (raw.includes("\\") || !allowedDynamicMedia(raw, "image")) return false;
  }
  return true;
}
export function allowedDynamicMediaAttribute(tag: string, name: string, value: string): boolean {
  if (name === "srcset") return false;
  if (name === "style") return allowedDynamicCss(value);
  if (name === "poster") return tag === "video" && allowedDynamicMedia(value, "image");
  if (name === "src") {
    if (tag === "img") return allowedDynamicMedia(value, "image");
    if (tag === "video") return allowedDynamicMedia(value, "video");
    if (tag === "source") return allowedDynamicMedia(value, "either");
    return false;
  }
  if (name === "href" || name === "xlink:href") return value.trim().startsWith("#");
  return true;
}
function decodeAttribute(value: string) {
  return value.replace(/&(?:amp|quot|apos|lt|gt|#(?:x[0-9a-f]+|\d+));/gi, (entity) => {
    const names: Record<string, string> = {
      "&amp;": "&",
      "&quot;": '"',
      "&apos;": "'",
      "&lt;": "<",
      "&gt;": ">",
    };
    if (entity[1] !== "#") return names[entity.toLowerCase()] ?? entity;
    const code =
      entity[2].toLowerCase() === "x"
        ? parseInt(entity.slice(3, -1), 16)
        : parseInt(entity.slice(2, -1), 10);
    return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
}
/** Inert server-side verification of serialized markup; no DOM execution or
 * resource loading. Runtime sanitizer plus fixed CSP remain defense-in-depth. */
export function allowedDynamicSnapshotMedia(html: string): boolean {
  const tags = /<([a-z][\w:-]*)(\s+(?:[^"'<>]|"[^"]*"|'[^']*')*)?\/?>/gi;
  for (const match of html.matchAll(tags)) {
    const tag = match[1].toLowerCase();
    if (tag === "audio") return false;
    const attrs = match[2] ?? "";
    const attrPattern = /([^\s=/<>`]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    for (const attr of attrs.matchAll(attrPattern)) {
      const name = attr[1].toLowerCase();
      const value = decodeAttribute(attr[2] ?? attr[3] ?? attr[4] ?? "");
      if (!allowedDynamicMediaAttribute(tag, name, value)) return false;
    }
  }
  return true;
}

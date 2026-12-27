import { brotliDecompressSync, inflateSync } from "node:zlib";

/** Bounded Unicode cmap validation for an approved OpenType/WOFF font.
 * References: W3C WOFF2 4.1/5; OpenType cmap formats 4 and 12.
 * No font download, glyph reconstruction, fallback or platform font probing.
 */
const MAX_FONT_BYTES = 32 * 1024 * 1024;
const MAX_CMAP_BYTES = 4 * 1024 * 1024;
const MAX_TABLES = 256;
const knownTags = [
  "cmap",
  "head",
  "hhea",
  "hmtx",
  "maxp",
  "name",
  "OS/2",
  "post",
  "cvt ",
  "fpgm",
  "glyf",
  "loca",
  "prep",
  "CFF ",
  "VORG",
  "EBDT",
  "EBLC",
  "gasp",
  "hdmx",
  "kern",
  "LTSH",
  "PCLT",
  "VDMX",
  "vhea",
  "vmtx",
  "BASE",
  "GDEF",
  "GPOS",
  "GSUB",
  "EBSC",
  "JSTF",
  "MATH",
  "CBDT",
  "CBLC",
  "COLR",
  "CPAL",
  "SVG ",
  "sbix",
  "acnt",
  "avar",
  "bdat",
  "bloc",
  "bsln",
  "cvar",
  "fdsc",
  "feat",
  "fmtx",
  "fvar",
  "gvar",
  "hsty",
  "just",
  "lcar",
  "mort",
  "morx",
  "opbd",
  "prop",
  "trak",
  "Zapf",
  "Silf",
  "Glat",
  "Gloc",
  "Feat",
  "Sill",
];
function requireFont(test: unknown): asserts test {
  if (!test) throw Error("Invalid or unsupported approved font cmap");
}
function slice(buffer: Buffer, offset: number, length: number) {
  requireFont(
    Number.isSafeInteger(offset) &&
      Number.isSafeInteger(length) &&
      offset >= 0 &&
      length >= 0 &&
      offset + length <= buffer.length,
  );
  return buffer.subarray(offset, offset + length);
}
function sfnt(buffer: Buffer): Buffer {
  requireFont(buffer.length >= 12);
  const n = buffer.readUInt16BE(4);
  requireFont(n > 0 && n <= MAX_TABLES && 12 + n * 16 <= buffer.length);
  for (let i = 0; i < n; i++) {
    const p = 12 + i * 16;
    if (buffer.toString("ascii", p, p + 4) === "cmap") {
      const length = buffer.readUInt32BE(p + 12);
      requireFont(length <= MAX_CMAP_BYTES);
      return slice(buffer, buffer.readUInt32BE(p + 8), length);
    }
  }
  throw Error("Approved font has no cmap");
}
function woff(buffer: Buffer): Buffer {
  requireFont(buffer.length >= 44 && buffer.readUInt32BE(8) === buffer.length);
  const n = buffer.readUInt16BE(12);
  requireFont(n > 0 && n <= MAX_TABLES && 44 + n * 20 <= buffer.length);
  for (let i = 0; i < n; i++) {
    const p = 44 + i * 20;
    if (buffer.toString("ascii", p, p + 4) !== "cmap") continue;
    const offset = buffer.readUInt32BE(p + 4),
      compressed = buffer.readUInt32BE(p + 8),
      original = buffer.readUInt32BE(p + 12);
    requireFont(
      original > 0 && original <= MAX_CMAP_BYTES && compressed > 0 && compressed <= original,
    );
    const data = slice(buffer, offset, compressed);
    if (compressed === original) return data;
    const decoded = inflateSync(data, { maxOutputLength: original });
    requireFont(decoded.length === original);
    return decoded;
  }
  throw Error("Approved font has no cmap");
}
function woff2(buffer: Buffer): Buffer {
  requireFont(buffer.length >= 48 && buffer.readUInt32BE(8) === buffer.length);
  // Font collections and unknown transforms need a different verified parser.
  requireFont(buffer.toString("ascii", 4, 8) !== "ttcf");
  const n = buffer.readUInt16BE(12),
    compressedSize = buffer.readUInt32BE(20);
  requireFont(n > 0 && n <= MAX_TABLES && compressedSize > 0);
  let cursor = 48,
    total = 0,
    cmap: { offset: number; length: number } | undefined;
  const base128 = () => {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      requireFont(cursor < buffer.length);
      const b = buffer[cursor++];
      requireFont(i !== 0 || b !== 0x80);
      value = value * 128 + (b & 0x7f);
      requireFont(value <= 0xffffffff);
      if (!(b & 0x80)) return value;
    }
    throw Error("Invalid UIntBase128");
  };
  const seen = new Set<string>();
  for (let i = 0; i < n; i++) {
    requireFont(cursor < buffer.length);
    const flags = buffer[cursor++],
      index = flags & 63,
      version = flags >>> 6;
    const tag = index === 63 ? slice(buffer, cursor, 4).toString("ascii") : knownTags[index];
    if (index === 63) cursor += 4;
    requireFont(tag && !seen.has(tag));
    seen.add(tag);
    const original = base128();
    const glyphTable = tag === "glyf" || tag === "loca";
    const transformed = glyphTable ? version !== 3 : version !== 0;
    requireFont(!transformed || (glyphTable && version === 0) || (tag === "hmtx" && version === 1));
    const length = transformed ? base128() : original;
    requireFont(length <= MAX_FONT_BYTES && total + length <= MAX_FONT_BYTES);
    if (tag === "cmap") {
      requireFont(!transformed && length > 0 && length <= MAX_CMAP_BYTES);
      cmap = { offset: total, length };
    }
    total += length;
  }
  requireFont(cmap && total > 0);
  const raw = brotliDecompressSync(slice(buffer, cursor, compressedSize), {
    maxOutputLength: total,
  });
  requireFont(raw.length === total);
  // Copy only cmap; retaining a subarray would hold the whole Brotli output.
  return Buffer.from(slice(raw, cmap.offset, cmap.length));
}
function cmap(buffer: Buffer): Buffer {
  requireFont(buffer.length > 0 && buffer.length <= MAX_FONT_BYTES);
  const signature = buffer.toString("ascii", 0, 4);
  if (signature === "wOFF") return woff(buffer);
  if (signature === "wOF2") return woff2(buffer);
  requireFont(
    signature === "OTTO" || signature === "true" || buffer.readUInt32BE(0) === 0x00010000,
  );
  return sfnt(buffer);
}

function format4(data: Buffer, cp: number): boolean {
  if (cp > 0xffff) return false;
  requireFont(data.length >= 16);
  const length = data.readUInt16BE(2),
    segCount = data.readUInt16BE(6) / 2;
  requireFont(
    length <= data.length &&
      length >= 16 &&
      Number.isInteger(segCount) &&
      segCount > 0 &&
      16 + segCount * 8 <= length,
  );
  data = slice(data, 0, length);
  const endBase = 14,
    startBase = 16 + segCount * 2,
    deltaBase = startBase + segCount * 2,
    rangeBase = deltaBase + segCount * 2;
  let lo = 0,
    hi = segCount - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const end = data.readUInt16BE(endBase + mid * 2),
      start = data.readUInt16BE(startBase + mid * 2);
    if (cp > end) lo = mid + 1;
    else if (cp < start) hi = mid - 1;
    else {
      const delta = data.readInt16BE(deltaBase + mid * 2),
        range = data.readUInt16BE(rangeBase + mid * 2);
      if (range === 0) return ((cp + delta) & 0xffff) !== 0;
      const offset = rangeBase + mid * 2 + range + 2 * (cp - start);
      requireFont(offset + 2 <= length);
      const glyph = data.readUInt16BE(offset);
      return glyph !== 0 && ((glyph + delta) & 0xffff) !== 0;
    }
  }
  return false;
}
function format12(data: Buffer, cp: number): boolean {
  requireFont(data.length >= 16);
  const length = data.readUInt32BE(4),
    count = data.readUInt32BE(12);
  requireFont(length <= data.length && length >= 16 && count <= (length - 16) / 12);
  let lo = 0,
    hi = count - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1,
      p = 16 + mid * 12;
    const start = data.readUInt32BE(p),
      end = data.readUInt32BE(p + 4);
    if (cp < start) hi = mid - 1;
    else if (cp > end) lo = mid + 1;
    else return data.readUInt32BE(p + 8) + (cp - start) > 0;
  }
  return false;
}
export function createFontCoverage(buffer: Buffer): (text: string) => boolean {
  const table = cmap(buffer);
  requireFont(table.length >= 4 && table.readUInt16BE(0) === 0);
  const n = table.readUInt16BE(2);
  requireFont(n > 0 && n <= MAX_TABLES && 4 + n * 8 <= table.length);
  const candidates: Array<{ format: number; data: Buffer }> = [];
  for (let i = 0; i < n; i++) {
    const p = 4 + i * 8,
      platform = table.readUInt16BE(p),
      encoding = table.readUInt16BE(p + 2);
    if (platform !== 0 && !(platform === 3 && (encoding === 1 || encoding === 10))) continue;
    const offset = table.readUInt32BE(p + 4);
    requireFont(offset + 2 <= table.length);
    const data = table.subarray(offset),
      format = data.readUInt16BE(0);
    if (format === 4 || format === 12) candidates.push({ format, data });
  }
  // Prefer the font's full Unicode cmap when present; no union with fallback maps.
  candidates.sort((a, b) => b.format - a.format);
  const best = candidates[0];
  requireFont(best);
  return (text: string) => {
    try {
      if (
        text.length > 2000 ||
        /[\p{Cc}\p{Cf}\p{Cs}\uFFFD\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/u.test(
          text.replace(/\r?\n/g, ""),
        )
      )
        return false;
      const points = [...new Set(Array.from(text.replace(/\r?\n/g, ""), (s) => s.codePointAt(0)!))];
      return points.every((cp) =>
        best.format === 12 ? format12(best.data, cp) : format4(best.data, cp),
      );
    } catch {
      return false;
    }
  };
}
export function fontCoversText(buffer: Buffer, text: string): boolean {
  try {
    return createFontCoverage(buffer)(text);
  } catch {
    return false;
  }
}

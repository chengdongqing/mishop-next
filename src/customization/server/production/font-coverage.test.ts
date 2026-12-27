import { readFileSync } from "node:fs";
import { inflateSync, deflateSync, brotliCompressSync } from "node:zlib";
import { expect, it } from "vite-plus/test";
import { fontCoversText } from "./font-coverage";
function syntheticCmap() {
  const out = Buffer.alloc(12 + 16 + 3 * 12);
  out.writeUInt16BE(1, 2);
  out.writeUInt16BE(3, 4);
  out.writeUInt16BE(10, 6);
  out.writeUInt32BE(12, 8);
  out.writeUInt16BE(12, 12);
  out.writeUInt32BE(16 + 3 * 12, 16);
  out.writeUInt32BE(3, 24);
  const points = [
    [32, 32, 1],
    [65, 90, 10],
    [0x4e2d, 0x4e2d, 90],
  ];
  points.forEach((r, i) => r.forEach((v, j) => out.writeUInt32BE(v, 28 + i * 12 + j * 4)));
  return out;
}
function rawFont(cmap: Buffer) {
  const b = Buffer.alloc(28 + cmap.length);
  b.writeUInt32BE(0x00010000, 0);
  b.writeUInt16BE(1, 4);
  b.write("cmap", 12);
  b.writeUInt32BE(28, 20);
  b.writeUInt32BE(cmap.length, 24);
  cmap.copy(b, 28);
  return b;
}
function woff(cmap: Buffer) {
  const compressed = deflateSync(cmap);
  expect(inflateSync(compressed)).toEqual(cmap);
  const b = Buffer.alloc(64 + compressed.length);
  b.write("wOFF");
  b.writeUInt32BE(b.length, 8);
  b.writeUInt16BE(1, 12);
  b.write("cmap", 44);
  b.writeUInt32BE(64, 48);
  b.writeUInt32BE(compressed.length, 52);
  b.writeUInt32BE(cmap.length, 56);
  compressed.copy(b, 64);
  return b;
}
function woff2(cmap: Buffer) {
  const compressed = brotliCompressSync(cmap);
  const b = Buffer.alloc(50 + compressed.length);
  b.write("wOF2");
  b.writeUInt32BE(0x00010000, 4);
  b.writeUInt32BE(b.length, 8);
  b.writeUInt16BE(1, 12);
  b.writeUInt32BE(compressed.length, 20);
  b[48] = 0;
  b[49] = cmap.length;
  compressed.copy(b, 50);
  return b;
}
it("uses actual Unicode mapping, rejects missing glyph/control/variation", () => {
  for (const b of [rawFont(syntheticCmap()), woff(syntheticCmap()), woff2(syntheticCmap())]) {
    expect(fontCoversText(b, "ABC 中\nZ")).toBe(true);
    expect(fontCoversText(b, "ABC 猫")).toBe(false);
    expect(fontCoversText(b, "ABC\u202e")).toBe(false);
    expect(fontCoversText(b, "ABC\ufe0f")).toBe(false);
    expect(fontCoversText(b.subarray(0, 20), "A")).toBe(false);
  }
});
it("accepts actual bundled Geist WOFF2 Latin glyphs, refuses an unavailable CJK glyph", () => {
  for (const path of [
    "node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf",
    "node_modules/next/dist/next-devtools/server/font/geist-latin.woff2",
  ]) {
    const font = readFileSync(path);
    expect(fontCoversText(font, "Café ABC")).toBe(true);
    expect(fontCoversText(font, "猫")).toBe(false);
  }
});

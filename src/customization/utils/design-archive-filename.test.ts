import { expect, it } from "vite-plus/test";
import {
  designArchiveDisposition,
  designArchiveFilename,
  designArchiveResponseFilename,
} from "./design-archive-filename";

it("preserves Unicode names and normalizes only unsafe filename syntax and ZIP suffixes", () => {
  expect(designArchiveFilename("  新年 贺卡 🎉.ZIP.zip  ", 42)).toBe("新年 贺卡 🎉.zip");
  expect(designArchiveFilename('设计:/\\?*"< >|\u0000', 42)).toBe("设计_______ ___.zip");
  expect(designArchiveFilename("../../图案", 42)).toBe("_.._图案.zip");
  expect(designArchiveFilename("CON.txt", 42)).toBe("_CON.txt.zip");
  expect(designArchiveFilename(" .zip ", 42)).toBe("artwork-42.zip");
  expect(designArchiveFilename(undefined, 42)).toBe("artwork-42.zip");
  const long = designArchiveFilename("中🎉".repeat(100), 42);
  expect(new TextEncoder().encode(long).length).toBeLessThanOrEqual(244);
  expect(long).toMatch(/\.zip$/);
  expect(long).not.toContain("�");
});

it("encodes the saved name into headers and prefers the current local name only for the filename", () => {
  const disposition = designArchiveDisposition("保存的设计 '夏天' 🎉", 42);
  expect(disposition).toContain('filename="artwork-42.zip"');
  expect(disposition).toContain("filename*=UTF-8''");
  expect(disposition).not.toContain("保存");
  expect(designArchiveResponseFilename(42, undefined, disposition)).toBe(
    "保存的设计 '夏天' 🎉.zip",
  );
  expect(designArchiveResponseFilename(42, "临时未保存名称", disposition)).toBe(
    "临时未保存名称.zip",
  );
  expect(designArchiveResponseFilename(42, undefined, "attachment; filename*=UTF-8''%XX")).toBe(
    "artwork-42.zip",
  );
});

// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vite-plus/test";
import { compressImage, fetchFileAsBase64, file2Png, replaceFileExtension } from "./file";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function mockImage(fails = false) {
  class FixtureImage {
    width = 8;
    height = 4;
    onload?: () => void;
    onerror?: () => void;
    set src(_: string) {
      queueMicrotask(() => (fails ? this.onerror?.() : this.onload?.()));
    }
  }
  vi.stubGlobal("Image", FixtureImage);
  vi.stubGlobal("OffscreenCanvas", undefined);
}

const file = () => new File(["fixture"], "image.webp", { type: "image/webp" });

function mockCanvas(fails = false) {
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage,
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (callback, type) {
    callback(fails ? null : new Blob(["encoded"], { type }));
  });
  return drawImage;
}

it("shares the image conversion pipeline while keeping formats and dimensions", async () => {
  mockImage();
  const draw = mockCanvas();
  expect((await file2Png(file())).type).toBe("image/png");
  const compressed = await compressImage(file(), 4, 2);
  expect(compressed.name).toBe("image.jpeg");
  expect(compressed.type).toBe("image/jpeg");
  expect(draw.mock.calls.map((args) => args.slice(1))).toEqual([
    [0, 0, 8, 4],
    [0, 0, 4, 2],
  ]);
});

it("rejects instead of hanging when decode or canvas encoding fails", async () => {
  mockImage(true);
  await expect(file2Png(file())).rejects.toThrow("无法加载图片");
  await expect(compressImage(file(), 4, 2)).rejects.toThrow("无法加载图片");
  mockImage();
  mockCanvas(true);
  await expect(file2Png(file())).rejects.toThrow("无法导出图片");
  await expect(compressImage(file(), 4, 2)).rejects.toThrow("无法导出图片");
});

it("normalizes a file extension without doubling dots or losing a hidden filename", () => {
  expect(replaceFileExtension("picture.heic", ".png")).toBe("picture.png");
  expect(replaceFileExtension("picture", "png")).toBe("picture.png");
  expect(replaceFileExtension(".picture", "png")).toBe(".picture.png");
  expect(replaceFileExtension("picture.heic", "png")).toBe("picture.png");
  for (const invalid of ["", ".", "../png", "a/b", "a\\b", " png "]) {
    expect(() => replaceFileExtension("picture.heic", invalid)).toThrow("Invalid new extension");
  }
});

it("never encodes an HTTP error page as an artwork asset", async () => {
  const blob = vi.fn();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, blob }));
  await expect(fetchFileAsBase64("/fixture-image")).rejects.toThrow("Artwork resource unavailable");
  expect(blob).not.toHaveBeenCalled();
});

import { expect, it, vi } from "vite-plus/test";
import { mockupReadiness, positiveMockupScale, verifyMockupImage } from "./native-mockup-readiness";
const base = {
  artworkReady: true,
  baseStatus: "ready",
  overlayStatus: "ready",
  perspective: true,
  perspectiveSupported: true,
  scale: 0.5,
} as const;
it("reports exact gate and never marks zero/invalid perspective scale ready", () => {
  expect(mockupReadiness(base)).toBe("ready");
  expect(mockupReadiness({ ...base, artworkReady: false })).toBe("artwork-loading");
  expect(mockupReadiness({ ...base, baseStatus: "loading" })).toBe("base-loading");
  expect(mockupReadiness({ ...base, overlayStatus: "loading" })).toBe("overlay-loading");
  expect(mockupReadiness({ ...base, overlayStatus: "invalid" })).toBe("asset-invalid");
  expect(mockupReadiness({ ...base, perspectiveSupported: false })).toBe("perspective-unsupported");
  expect(mockupReadiness({ ...base, scale: 0 })).toBe("layout-loading");
  expect(mockupReadiness({ ...base, scale: NaN })).toBe("layout-loading");
  expect(mockupReadiness({ ...base, perspective: false, scale: 0 })).toBe("ready");
  expect(positiveMockupScale(300, 600)).toBe(0.5);
  expect(positiveMockupScale(0, 600)).toBe(0);
  expect(positiveMockupScale(300, 0)).toBe(0);
});
it("handles cached completion without an onload event, and rejects wrong dimensions", async () => {
  const image = {
    complete: true,
    naturalWidth: 120,
    naturalHeight: 100,
    decode: vi.fn(async () => {}),
    onload: null,
    onerror: null,
    src: "",
  } as unknown as HTMLImageElement;
  await verifyMockupImage({ url: "/local", width: 120, height: 100 }, () => image);
  expect(image.decode).toHaveBeenCalledOnce();
  await expect(
    verifyMockupImage({ url: "/local", width: 121, height: 100 }, () => image),
  ).rejects.toThrow("dimensions");
});
it("attaches handlers before src synchronously resolves, rejects decode failures", async () => {
  const obj = {
    complete: false,
    naturalWidth: 120,
    naturalHeight: 100,
    decode: vi.fn(async () => {
      throw Error("bad decode");
    }),
    onload: null as null | (() => void),
    onerror: null,
    set src(_url: string) {
      this.onload?.();
    },
  };
  await expect(
    verifyMockupImage(
      { url: "/local", width: 120, height: 100 },
      () => obj as unknown as HTMLImageElement,
    ),
  ).rejects.toThrow("bad decode");
  expect(obj.onload).toBeNull();
});

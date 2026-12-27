import { afterEach, expect, it, vi } from "vite-plus/test";
import { uploadMockupAsset } from "./mockup-upload";
const upload = vi.hoisted(() => vi.fn());
vi.mock("@pod/services/common", () => ({ uploadFile: upload }));
afterEach(() => {
  vi.unstubAllGlobals();
  upload.mockReset();
});
const file = { type: "image/png", size: 100 } as File;
it("validates dimensions and closes the bitmap before handing off actual asset", async () => {
  const close = vi.fn();
  vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 600, height: 400, close }));
  upload.mockResolvedValue({ data: { url: "/uploads/product.png" } });
  await expect(uploadMockupAsset(file)).resolves.toEqual({
    imageUrl: "/uploads/product.png",
    width: 600,
    height: 400,
  });
  expect(close).toHaveBeenCalledOnce();
  expect(upload).toHaveBeenCalledWith(file);
});
it("rejects unsupported files and oversized rasters without network upload", async () => {
  const close = vi.fn();
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn().mockResolvedValue({ width: 10000, height: 10000, close }),
  );
  await expect(uploadMockupAsset({ ...file, type: "image/svg+xml" } as File)).rejects.toThrow();
  await expect(uploadMockupAsset(file)).rejects.toThrow();
  expect(close).toHaveBeenCalledOnce();
  expect(upload).not.toHaveBeenCalled();
});

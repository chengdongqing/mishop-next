import { expect, it } from "vite-plus/test";
import sharp from "sharp";
import {
  normalizeBuyerUpload,
  hashBuyerImage,
  buyerUploadDescriptorSchema,
} from "./buyer-upload-image";
it("keeps exact JPEG original and derives independent cropped PNG bytes", async () => {
  const original = await sharp({
    create: { width: 300, height: 200, channels: 3, background: "#e85d04" },
  })
    .jpeg()
    .toBuffer();
  const result = await normalizeBuyerUpload(original, {
    left: 20,
    top: 10,
    width: 100,
    height: 100,
  });
  expect(result).toMatchObject({
    originalMime: "image/jpeg",
    originalSha256: hashBuyerImage(original),
    originalWidth: 300,
    originalHeight: 200,
    width: 100,
    height: 100,
  });
  expect(result.printSha256).not.toBe(result.originalSha256);
  expect((await sharp(result.printBytes).metadata()).format).toBe("png");
});
it("rejects arbitrary bytes, vector payloads, out-of-bounds crop and excessive input", async () => {
  const image = await sharp({ create: { width: 20, height: 20, channels: 3, background: "red" } })
    .png()
    .toBuffer();
  await expect(normalizeBuyerUpload(Buffer.from("not image"))).rejects.toThrow();
  await expect(
    normalizeBuyerUpload(
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>'),
    ),
  ).rejects.toThrow();
  await expect(
    normalizeBuyerUpload(image, { left: 10, top: 10, width: 15, height: 15 }),
  ).rejects.toThrow();
  await expect(normalizeBuyerUpload(Buffer.alloc(8 * 1024 * 1024 + 1))).rejects.toThrow();
  expect(
    buyerUploadDescriptorSchema.safeParse({ uploadId: "https://malicious.invalid/x" }).success,
  ).toBe(false);
});

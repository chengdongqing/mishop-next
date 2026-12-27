import { expect, it } from "vite-plus/test";
import sharp from "sharp";
import { nativeCropPixels } from "@pod/contracts/api/native-buyer-upload";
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

it("accepts a real WebP photo and maps rounded display crop to exact source proportions", async () => {
  const original = await sharp({
    create: { width: 1601, height: 901, channels: 4, background: "#e85d0480" },
  })
    .webp()
    .toBuffer();
  const crop = nativeCropPixels(
    { x: 5, y: 2, width: 197, height: 197 },
    { width: 357, height: 201 },
    { width: 1601, height: 901 },
    1,
  );
  expect(crop.width).toBe(crop.height);
  expect(crop.left + crop.width).toBeLessThanOrEqual(1601);
  expect(crop.top + crop.height).toBeLessThanOrEqual(901);
  const result = await normalizeBuyerUpload(original, crop);
  expect(result.originalMime).toBe("image/webp");
  expect(result.originalSha256).toBe(hashBuyerImage(original));
  expect(result.width).toBe(result.height);
  expect((await sharp(result.printBytes).metadata()).hasAlpha).toBe(true);
});

it("keeps the animated WebP original and prints only the first composited frame", async () => {
  const width = 40,
    height = 30;
  const red = Buffer.alloc(width * height * 3),
    blue = Buffer.alloc(width * height * 3);
  for (let offset = 0; offset < red.length; offset += 3) {
    red[offset] = 255;
    blue[offset + 2] = 255;
  }
  const original = await sharp(Buffer.concat([red, blue]), {
    raw: { width, height: height * 2, channels: 3, pageHeight: height },
  })
    .webp({ lossless: true, delay: [100, 100], loop: 0 })
    .toBuffer();
  expect((await sharp(original).metadata()).pages).toBe(2);
  const result = await normalizeBuyerUpload(original, { left: 5, top: 5, width: 20, height: 20 });
  expect(result.originalMime).toBe("image/webp");
  expect(result.originalSha256).toBe(hashBuyerImage(original));
  expect(result).toMatchObject({ originalWidth: 40, originalHeight: 30, width: 20, height: 20 });
  const frame = await sharp(result.printBytes).raw().toBuffer({ resolveWithObject: true });
  expect(frame.info.channels).toBe(3);
  expect([...frame.data.subarray(0, 3)]).toEqual([255, 0, 0]);
  expect([...frame.data.subarray(-3)]).toEqual([255, 0, 0]);
});

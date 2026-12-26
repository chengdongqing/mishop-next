import { expect, it } from "vite-plus/test";
import sharp from "sharp";
import {
  normalizeEffectPreview,
  readEffectPreviewForm,
  MAX_EFFECT_PREVIEW_BYTES,
  hashEffectPreview,
} from "./effect-preview-image";
it("decodes real color pixels, limits bytes and freezes canonical WebP hash", async () => {
  const data = await sharp({
    create: { width: 64, height: 32, channels: 3, background: "#ff6600" },
  })
    .png()
    .toBuffer();
  const result = await normalizeEffectPreview(data);
  expect(result.width).toBe(64);
  expect(result.height).toBe(32);
  expect(result.bytes.length).toBeLessThan(MAX_EFFECT_PREVIEW_BYTES);
  expect(result.sha256).toBe(hashEffectPreview(result.bytes));
  const meta = await sharp(result.bytes).metadata();
  expect(meta.format).toBe("webp");
  const form = new FormData();
  form.set("effect", new File([new Uint8Array(data)], "preview.png"));
  expect(await readEffectPreviewForm(form)).toEqual(result);
  form.append("effect", new File([new Uint8Array(data)], "extra.png"));
  await expect(readEffectPreviewForm(form)).rejects.toThrow();
});
it("rejects URL/text/SVG, dimension and size abuse", async () => {
  for (const data of [
    Buffer.from("https://example.org/photo"),
    Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'/>"),
    Buffer.alloc(2 * 1024 * 1024 + 1),
    await sharp({ create: { width: 1025, height: 1, channels: 3, background: "#fff" } })
      .png()
      .toBuffer(),
  ])
    await expect(normalizeEffectPreview(data)).rejects.toThrow();
  const form = new FormData();
  form.set("effect", "https://example.org/photo");
  await expect(readEffectPreviewForm(form)).rejects.toThrow();
  await expect(readEffectPreviewForm(undefined)).rejects.toThrow();
});

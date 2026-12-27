import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, expect } from "vite-plus/test";
import { applyPodAssetImport, inspectPodRaster, planPodAssetImport } from "./asset-bridge";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
  "base64",
);

async function fixture() {
  const work = await mkdtemp(join(tmpdir(), "mishop-pod-assets-"));
  const root = join(work, "authorized"),
    publicRoot = join(work, "public");
  await mkdir(root);
  await mkdir(publicRoot);
  await writeFile(join(root, "photo.png"), png);
  return { work, root, publicRoot, dispose: () => rm(work, { recursive: true, force: true }) };
}
describe("POD local asset bridge", () => {
  it("validates static raster bounds and rejects SVG, fake/truncated formats, oversized pixels", () => {
    expect(inspectPodRaster(png)).toEqual({ format: "png", width: 1, height: 1 });
    expect(() => inspectPodRaster(Buffer.from("<svg/>"))).toThrow();
    expect(() => inspectPodRaster(png.subarray(0, 30))).toThrow();
    const bomb = Buffer.from(png);
    bomb.writeUInt32BE(50000, 16);
    bomb.writeUInt32BE(50000, 20);
    expect(() => inspectPodRaster(bomb)).toThrow();
  });
  it("dry-runs without writes, deduplicates by content, and never overwrites altered content", async () => {
    const f = await fixture();
    try {
      const hash = createHash("sha256").update(png).digest("hex");
      const manifest = { "/api/media/a": "photo.png", "/api/media/b": "photo.png" };
      const plan = await planPodAssetImport(manifest, f.root);
      expect(plan.files).toHaveLength(1);
      expect(plan.assets).toEqual({
        "/api/media/a": "/pod-plugin-assets/" + hash + ".png",
        "/api/media/b": "/pod-plugin-assets/" + hash + ".png",
      });
      expect(await readdir(f.publicRoot)).toEqual([]);
      expect(await applyPodAssetImport(plan, f.publicRoot)).toEqual({ created: 1, reused: 0 });
      expect(await applyPodAssetImport(plan, f.publicRoot)).toEqual({ created: 0, reused: 1 });
      const file = join(f.publicRoot, "pod-plugin-assets", hash + ".png");
      expect(await readFile(file)).toEqual(png);
      await writeFile(file, Buffer.from("altered"));
      await expect(applyPodAssetImport(plan, f.publicRoot)).rejects.toThrow("拒绝覆盖");
      expect((await readFile(file)).toString()).toBe("altered");
    } finally {
      await f.dispose();
    }
  });
  it("rejects path traversal and source/destination symlink escapes", async () => {
    const f = await fixture();
    try {
      const outside = join(f.work, "outside.png");
      await writeFile(outside, png);
      await symlink(outside, join(f.root, "escape.png"));
      await expect(
        planPodAssetImport({ "/api/media/x": "../outside.png" }, f.root),
      ).rejects.toThrow();
      await expect(planPodAssetImport({ "/api/media/x": "escape.png" }, f.root)).rejects.toThrow();
      await expect(planPodAssetImport({ "/api/media/x": outside }, f.root)).rejects.toThrow();
      const plan = await planPodAssetImport({ "/api/media/x": "photo.png" }, f.root);
      await symlink(f.root, join(f.publicRoot, "pod-plugin-assets"));
      await expect(applyPodAssetImport(plan, f.publicRoot)).rejects.toThrow();
      expect(await readdir(f.root)).toEqual(expect.arrayContaining(["photo.png", "escape.png"]));
    } finally {
      await f.dispose();
    }
  });
});

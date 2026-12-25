import { expect, it, vi } from "vite-plus/test";
import sharp from "sharp";
import type { PoolConnection } from "mysql2/promise";
import {
  prepareNativeMockupPublication,
  publicNativeMockups,
  serveNativeMockupAsset,
  verifyNativeMockupAssets,
} from "./native-mockup-publication";
import type { NativeMockupComposition } from "./native-mockup";
vi.mock("server-only", () => ({}));
const source = "/api/customization/media/local-admin-mockup";
const c: NativeMockupComposition = {
  id: 5,
  name: "Synthetic",
  width: 40,
  height: 30,
  skuIds: [8],
  imageUrl: source,
  layers: [
    {
      id: 1,
      artworkId: 51,
      left: 0,
      top: 0,
      width: 20,
      height: 20,
      angle: 0,
      originX: "left",
      originY: "top",
      opacity: 1,
    },
  ],
};
async function media() {
  const good = await sharp({
    create: { width: 40, height: 30, channels: 3, background: "#c21f35" },
  })
    .png()
    .toBuffer();
  const different = await sharp({
    create: { width: 40, height: 30, channels: 3, background: "#006000" },
  })
    .png()
    .toBuffer();
  let bytes = good,
    mime = "image/png",
    scope: string | null = "admin";
  const execute = vi.fn(async (sql: string, values: unknown[]) => {
    expect(values).toEqual(["local-admin-mockup"]);
    if (sql.includes("upload_scope")) return [[{ upload_scope: scope }]];
    if (sql.includes("OCTET_LENGTH")) return [[{ mime, size: bytes.length }]];
    if (sql.includes("SELECT mime,bytes")) return [[{ mime, bytes }]];
    throw Error("unknown SQL");
  });
  return {
    db: { execute } as unknown as Pick<PoolConnection, "execute">,
    good,
    change: () => {
      bytes = different;
    },
    scope: (s: string | null) => {
      scope = s;
    },
    mime: (m: string) => {
      mime = m;
    },
  };
}
it("publishes actual verified PNG, deduplicates, scopes URLs and detects tampering on read", async () => {
  const x = await media();
  const compositions = [c, { ...c, id: 6 }];
  const { assets } = await prepareNativeMockupPublication(x.db, compositions);
  expect(assets).toHaveLength(1);
  expect(assets[0]).toMatchObject({
    width: 40,
    height: 30,
    bytes: x.good.length,
    mime: "image/png",
    source,
  });
  const allowed = publicNativeMockups(compositions, assets, 100, 3, 8);
  expect(allowed).toHaveLength(2);
  expect(allowed[0].imageUrl).toBe(
    `/api/customization/public-preview/100/3/mockups/${assets[0].publicKey}`,
  );
  expect(JSON.stringify(allowed)).not.toContain(source);
  expect(publicNativeMockups(compositions, assets, 100, 3, 9)).toEqual([]);
  expect(await serveNativeMockupAsset(assets, assets[0].publicKey, x.db)).toEqual({
    bytes: x.good,
    mime: "image/png",
  });
  await expect(serveNativeMockupAsset(assets, "a".repeat(64), x.db)).rejects.toThrow();
  x.change();
  await expect(serveNativeMockupAsset(assets, assets[0].publicKey, x.db)).rejects.toThrow();
  expect(() => verifyNativeMockupAssets(compositions, [{ ...assets[0], width: 41 }])).toThrow();
  expect(() => verifyNativeMockupAssets(compositions, [])).toThrow();
  expect(() => verifyNativeMockupAssets([], assets)).toThrow();
});
it("rejects remote, missing admin provenance, MIME mismatches, inaccurate dimensions and alias traversal", async () => {
  const x = await media();
  for (const url of [
    "https://other.test/image.png",
    "/api/customization/media/../private",
    "/api/customization/media/local-admin-mockup?x=1",
  ]) {
    await expect(prepareNativeMockupPublication(x.db, [{ ...c, imageUrl: url }])).rejects.toThrow();
  }
  await expect(prepareNativeMockupPublication(x.db, [{ ...c, height: 20 }])).rejects.toThrow();
  x.scope("storefront");
  await expect(prepareNativeMockupPublication(x.db, [c])).rejects.toThrow();
  x.scope(null);
  await expect(prepareNativeMockupPublication(x.db, [c])).rejects.toThrow();
  x.scope("admin");
  x.mime("image/jpeg");
  await expect(prepareNativeMockupPublication(x.db, [c])).rejects.toThrow();
});
it("requires frozen approved overlay reference and remaps every nested image source", async () => {
  const x = await media(),
    overlay = {
      id: 2,
      type: "image" as const,
      imageUrl: source,
      imageWidth: 40,
      imageHeight: 30,
      left: 5,
      top: 6,
      width: 20,
      height: 15,
      angle: 0,
      originX: "left" as const,
      originY: "top" as const,
      opacity: 0.5,
    };
  const composition = { ...c, layers: [...c.layers, overlay] };
  const { assets } = await prepareNativeMockupPublication(x.db, [composition]);
  expect(assets).toHaveLength(1);
  const client = publicNativeMockups([composition], assets, 100, 3, 8)[0];
  expect(client.layers[1].imageUrl).toBe(client.imageUrl);
  expect(JSON.stringify(client)).not.toContain(source);
  const bad = { ...composition, layers: [...c.layers, { ...overlay, imageWidth: 41 }] };
  await expect(prepareNativeMockupPublication(x.db, [bad])).rejects.toThrow();
  expect(() => verifyNativeMockupAssets([bad], assets)).toThrow();
});

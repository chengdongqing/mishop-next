/** Verify the bundled archive against the production importer with entirely
 * isolated in-memory records and media. No live database or API connection. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, it, vi } from "vite-plus/test";
import type { State } from "@pod/server/seed";
import type { StateMedia } from "@pod/server/store";
import { importDesignArchive, exportDesignArchive } from "@pod/server/portable/design-archive";
import { readDesignZip, designDigest } from "@pod/server/portable/design-zip";
import type { IArtworkLayer } from "@pod/types/artwork";
import { ImageLayerOption } from "@pod/enums/layer";

const fixture = vi.hoisted(() => ({
  state: { nextId: 100, records: {} } as State,
  media: new Map<string, { mime: string; bytes: Buffer }>(),
}));
vi.mock("@pod/server/store", () => ({
  async accessState<T>(
    write: boolean,
    action: (state: State, media: StateMedia) => T | Promise<T>,
  ) {
    const state = structuredClone(fixture.state);
    const files = new Map(fixture.media);
    const result = await action(state, {
      get: async (key, max) => {
        const file = files.get(key);
        return file && (max === undefined || file.bytes.length <= max) ? file : undefined;
      },
      put: async (key, mime, bytes) => {
        files.set(key, { mime, bytes });
      },
      match: async (assets) =>
        [...files].flatMap(([media_key, file]) => {
          const sha256 = designDigest(file.bytes);
          return assets.some(
            (asset) =>
              asset.sha256 === sha256 &&
              asset.bytes === file.bytes.length &&
              asset.mime === file.mime,
          )
            ? [{ media_key, sha256 }]
            : [];
        }),
    });
    if (write) {
      fixture.state = state;
      fixture.media = files;
    }
    return result;
  },
}));

it("imports the generated travel photo composition with actual editable upload/reposition/share and all verified media", async () => {
  const zip = await readFile(
    join(process.cwd(), "src/customization/builtin-templates/photo-memory.zip"),
  );
  const thumbnail = await readFile(join(process.cwd(), "public/pod-templates/photo-memory.webp"));
  const archive = readDesignZip(zip);
  expect(archive.assets.size).toBe(4);
  expect(Buffer.from(archive.assets.get("assets/" + designDigest(thumbnail))!)).toEqual(thumbnail);
  const imported = await importDesignArchive(zip);
  expect(imported.status).toBe("imported");
  expect(fixture.media.size).toBe(4);
  const design = fixture.state.records.custom_template[0];
  expect(design).toMatchObject({
    id: imported.id,
    name: "光影旅行·照片纪念",
    width: 1080,
    high: 1350,
    publish: false,
    status: "0",
  });
  expect(design.preview_image).toBe("/api/customization/media/" + designDigest(thumbnail));
  const layers = design.templates[0].layers as IArtworkLayer[];
  expect(layers).toHaveLength(27);
  const photo = layers.find(
    (layer) => layer.property.individuation_image?.option === ImageLayerOption.UPLOAD_PHOTO,
  )!;
  expect(photo.property.imageUpload).toMatchObject({
    type: 3,
    customShape: { enabled: true, type: 2 },
  });
  expect(photo.tools).toMatchObject({ width: 756, height: 756, __width: 808, __height: 808 });
  expect(photo.url).toMatch(/^\/api\/customization\/media\/[a-f0-9]{64}$/);
  expect(photo.property.imageUpload?.customShape?.uploadShapeUrl).toMatch(
    /^\/api\/customization\/media\/[a-f0-9]{64}$/,
  );
  const shared = layers.find(
    (layer) => layer.property.individuation_image?.option === ImageLayerOption.SHARE_LAYER,
  )!;
  expect(shared.property.anotherLayer?.layer).toBe(photo.layer_id);
  expect(shared.url).toBe(photo.url);
  expect(layers.filter((layer) => layer.property.individuation_text?.option === 1)).toHaveLength(4);
  expect(layers.filter((layer) => layer.tools.shadowEnabled)).toHaveLength(2);
  expect(fixture.media.get(designDigest(thumbnail))?.bytes).toEqual(thumbnail);
  const duplicate = await importDesignArchive(zip);
  expect(duplicate.status).toBe("imported");
  expect(duplicate.id).not.toBe(imported.id);
  const exported = readDesignZip(await exportDesignArchive(imported.id));
  expect(exported.assets.size).toBe(4);
});

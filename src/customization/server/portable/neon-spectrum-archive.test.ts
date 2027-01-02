import { expect, it, vi } from "vite-plus/test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NeonLayer } from "@pod/layers/neon/NeonLayer";
import {
  neonMode,
  spectrumFrame,
  spectrumId,
  spectrumName,
  spectrumOptionName,
  spectrumPeriod,
} from "@pod/layers/neon/spectrum";
import type { State } from "@pod/server/seed";
import type { StateMedia } from "@pod/server/store";
import { exportDesignArchive, importDesignArchive } from "./design-archive";
import { designDigest, readDesignZip, writeDesignZip } from "./design-zip";

const fixture = vi.hoisted(() => ({ state: undefined as State | undefined }));
vi.mock("@pod/server/store", () => ({
  async accessState<T>(write: boolean, run: (state: State, media: StateMedia) => T | Promise<T>) {
    if (!fixture.state) throw Error("Missing isolated fixture state");
    const state = structuredClone(fixture.state);
    const result = await run(state, {
      async get() {
        return undefined;
      },
      async match() {
        return [];
      },
      async put() {
        throw Error("Trusted built-in vector swatches should not be duplicated as media");
      },
    });
    if (write) fixture.state = state;
    return result;
  },
}));

it("preserves existing preset IDs and one periodic local-coordinate track", () => {
  expect(neonMode()).toBe("fixed");
  expect(neonMode(1)).toBe("fixed");
  expect(neonMode(18)).toBe("pulse");
  expect(neonMode(19)).toBe("flow");
  expect(neonMode(20)).toBe("spectrum");
  expect(spectrumFrame(360, 1, spectrumPeriod)).toEqual(spectrumFrame(360, 1, 0));
  const frame = spectrumFrame(360, 1, 450);
  expect(spectrumFrame(720, 2, 450)).toEqual({ start: 2 * frame.start, period: 2 * frame.period });
  expect(spectrumOptionName({ id: spectrumId, name: "Neon flow" })).toBe("Neon Flow");
  expect(spectrumOptionName({ id: spectrumId, name: "Merchant custom" })).toBe("Merchant custom");
  expect(NeonLayer.Colors.find((option) => option.id === spectrumId)?.name).toBe(spectrumName);
});

it("imports and re-exports Neon Flow ID 20 with its trusted swatch, without touching a real database", async () => {
  const preset = NeonLayer.Colors.find((option) => option.id === spectrumId)!;
  const ref = preset.thumb_image_url!;
  const bytes = await readFile(join(process.cwd(), "public", ref.slice(1)));
  const hash = designDigest(bytes);
  const neon = {
    text: "NEON FLOW",
    colorCategory: spectrumId,
    colors: [preset],
    inputColorChangeOn: true,
  };
  const design = {
    name: "Neon flow regression",
    width: 440,
    high: 220,
    type: "1",
    style: "PNG-RGB",
    templates: [
      {
        id: 1,
        tid: 1,
        layers: [
          {
            id: 2,
            layer_id: 2,
            type: "neon",
            tools: {
              left: 30,
              top: 45,
              width: 380,
              height: 130,
              angle: 0,
              text: "NEON FLOW",
              fontSize: 48,
              fontFamily: "Arial",
              fill: "#fff",
              strokeEnable: true,
              strokeWidth: 7,
            },
            property: { neon },
          },
        ],
      },
    ],
  };
  const pack = writeDesignZip(
    JSON.stringify({
      version: 1,
      kind: "mishop.design-archive",
      design,
      categories: [],
      options: [],
      fonts: [],
      assets: [{ ref, sha256: hash, mime: "image/svg+xml", bytes: bytes.length }],
    }),
    new Map([[`assets/${hash}`, bytes]]),
  );
  fixture.state = { nextId: 100, records: {} };
  const imported = await importDesignArchive(pack);
  expect(imported.status).toBe("imported");
  const saved = fixture.state.records.custom_template[0];
  expect(saved.templates[0].layers[0].property.neon).toEqual(neon);
  const exported = readDesignZip(await exportDesignArchive(imported.id));
  const manifest = JSON.parse(exported.manifest);
  expect(manifest.design.templates[0].layers[0].property.neon).toEqual(neon);
  expect(manifest.assets).toEqual([
    { ref, sha256: hash, mime: "image/svg+xml", bytes: bytes.length },
  ]);
  expect(designDigest(exported.assets.get(`assets/${hash}`)!)).toBe(hash);
  const duplicate = await importDesignArchive(pack);
  expect(duplicate.status).toBe("imported");
  expect(duplicate.id).not.toBe(imported.id);
});

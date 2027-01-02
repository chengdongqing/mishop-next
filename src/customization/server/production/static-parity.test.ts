import { expect, it } from "vite-plus/test";
import { materializePrintPlan } from "./plan";
import { syntheticStaticParityFixture } from "@/tests/scripts/fixtures/native-static-print";

it("keeps default stable guards; candidate materializes exact Unicode, effects, parent graph, reposition and direct shared image", async () => {
  const f = await syntheticStaticParityFixture();
  Object.assign(f.layers[1].tools, { material: { finish: "gold" } });
  const args = [
    f.event,
    f.artifact,
    f.selection,
    f.validation,
    f.profile,
    f.assets,
    "d".repeat(64),
  ] as const;
  expect(() => materializePrintPlan(...args)).toThrow("nested groups");
  const plan = materializePrintPlan(...args, { experimentalStaticParity: true });
  expect(plan.renderProfile).toBe("native-static-experimental-v1");
  expect(plan.regions[0]).toMatchObject({ widthPx: 400, heightPx: 300, dpi: 300 });
  const layers = plan.regions[0].layers;
  expect(layers[0].tools).toHaveProperty("material.finish", "gold");
  expect(f.layers[1].tools).toHaveProperty("material.finish", "gold");
  expect(layers.map((l) => l.id)).toEqual([11, 12, 13, 21, 22]);
  expect(layers.every((l) => l.pid === 0)).toBe(true);
  expect(layers[0].tools).toMatchObject({
    text: "Café",
    curveEnable: true,
    curveRadius: 40,
    strokeEnable: true,
    strokeWidth: 2,
  });
  expect(layers[0].tools.fontUrl).toMatch(/^data:font\/woff2;base64,/);
  expect(layers[1].tools).toMatchObject({ skewEnable: true, skewX: 10, skewY: -4 });
  expect(layers[2].type).toBe("paragraph");
  expect(layers[2].tools.text).toBe("Crème\nLatin text");
  expect(layers[3].tools).toMatchObject({
    left: 190,
    top: 45,
    width: 100,
    height: 100,
    angle: 4,
    flipX: true,
  });
  expect(layers[4].tools.left).toBeCloseTo(280 + (10 * 80) / 120);
  expect(layers[4].tools.top).toBeCloseTo(110 + (5 * 80) / 120);
  expect(layers[4].tools.width).toBeCloseTo((80 * 100) / 120);
  expect(layers[4].tools.height).toBeCloseTo((80 * 100) / 120);
  expect(layers[4].url).toEqual(layers[3].url);
  expect(layers[4].property.anotherLayer).toBeUndefined();
  expect(f.layers[1].pid).toBe(10); // no mutation to frozen source
});
it("candidate rejects absent glyph, invalid parent, shared chains and undersized source", async () => {
  const f = await syntheticStaticParityFixture();
  const run = () =>
    materializePrintPlan(
      f.event,
      f.artifact,
      f.selection,
      f.validation,
      f.profile,
      f.assets,
      "d".repeat(64),
      { experimentalStaticParity: true },
    );
  f.layers[1].tools.text = "猫";
  expect(run).toThrow("printable glyph");
  f.layers[1].tools.text = "Café";
  f.layers[1].pid = 999;
  expect(run).toThrow("group graph");
  f.layers[1].pid = 10;
  f.layers[5].property = { individuation_image: { option: 4 }, anotherLayer: { layer: 22 } };
  expect(run).toThrow(/shared image (source|chains)/);
  f.layers[5].property = { individuation_image: { option: 4 }, anotherLayer: { layer: 21 } };
  f.layers[4].tools.clipart_reposition = { width: 300, height: 300, left: 0, top: 0, angle: 0 };
  expect(run).toThrow("below print DPI");
});

import { canonicalHandoffSelection } from "../portable/runtime-handoff";
import { validateRuntimeSelection } from "../portable/runtime-artifact";
it("selected approved font ID and valid color materialize byte-identical font in stable print profile", async () => {
  const f = await syntheticStaticParityFixture(),
    art = f.artifact.campaign.products[0].printAreas[0].artwork!,
    template = art.document.templates[0] as unknown as { id: number; layers: typeof f.layers };
  const layer = structuredClone(f.layers[1]);
  layer.pid = 0;
  layer.tools = { ...layer.tools, text: "Dog", curveEnable: false, strokeEnable: false };
  layer.property = {
    base_text: { text: "Dog", option: 1 },
    individuation_text: {
      option: 1,
      inputType: 1,
      inputFontChangeOn: true,
      fontSelectCategory: { value: 76, selectID: null },
      inputColorChangeOn: true,
      colorOption: 2,
    },
  };
  template.layers = [layer];
  art.resources = [
    {
      id: 76,
      category_type: "font_category",
      list: [{ id: 77, type: "font", name: "Authorized Geist", image_url: layer.tools.fontUrl }],
    },
  ] as never;
  const raw = {
    ...f.selection,
    designs: [
      {
        artworkId: art.id,
        templateId: Number(template.id),
        answers: [
          {
            layerId: layer.id,
            layerType: "text",
            value: { text: "Dog", fontId: 77, color: "#AA3300" },
          },
        ],
      },
    ],
  };
  const selection = canonicalHandoffSelection(f.artifact, raw);
  const validation = validateRuntimeSelection(f.artifact, selection);
  const plan = materializePrintPlan(
    f.event,
    f.artifact,
    selection,
    validation,
    f.profile,
    f.assets,
    "d".repeat(64),
  );
  expect(plan.regions[0].layers[0].tools).toMatchObject({ text: "Dog", fill: "#aa3300" });
  expect(plan.regions[0].layers[0].tools.fontFamily).toMatch(/^BuyerFont-/);
  expect(plan.regions[0].layers[0].tools.fontUrl).toBe(
    f.assets.get(String(layer.tools.fontUrl))?.data,
  );
  for (const value of [
    { text: "Dog", fontId: 999 },
    { text: "Dog", fontUrl: "https://evil.invalid/font" },
    { text: "Dog", color: "url(evil)" },
  ])
    expect(() =>
      canonicalHandoffSelection(f.artifact, {
        ...raw,
        designs: [{ ...raw.designs[0], answers: [{ ...raw.designs[0].answers[0], value }] }],
      }),
    ).toThrow();
});

it("allows installed system fonts without embedding a file, while requiring explicit font assets", async () => {
  const f = await syntheticStaticParityFixture();
  const art = f.artifact.campaign.products[0].printAreas[0].artwork!;
  const template = art.document.templates[0] as unknown as { id: number; layers: typeof f.layers };
  const layer = structuredClone(f.layers[1]);
  layer.pid = 0;
  Object.assign(layer.tools, {
    fontType: 1,
    fontFamily: "Courier New",
    text: "旅行 Café",
    curveEnable: false,
    strokeEnable: false,
  });
  delete layer.tools.fontUrl;
  layer.property = {
    base_text: { text: "旅行 Café", option: 1, scaleOn: true, fixedWidth: 80 },
    individuation_text: { option: 1, inputType: 1 },
  };
  layer.tools.text = "旅行 Café";
  Object.assign(layer.tools, {
    shadowEnabled: true,
    shadowColor: "rgba(3,16,22,0.58)",
    shadowBlur: 18,
    shadowFollowLight: true,
    shadowDistance: 22,
    material: { finish: "deboss" },
  });
  art.document.planConfig = { materialLight: { angle: 225, power: 80, elevation: 40 } };
  template.layers = [layer];
  const selection = canonicalHandoffSelection(f.artifact, {
    ...f.selection,
    designs: [
      {
        artworkId: art.id,
        templateId: Number(template.id),
        answers: [{ layerId: layer.id, layerType: "text", value: { text: "" } }],
      },
    ],
  });
  const validation = validateRuntimeSelection(f.artifact, selection);
  const run = () =>
    materializePrintPlan(
      f.event,
      f.artifact,
      selection,
      validation,
      f.profile,
      f.assets,
      "d".repeat(64),
    );
  const rendered = run().regions[0].layers[0];
  expect(rendered.tools).toMatchObject({
    fontType: 1,
    fontFamily: "Courier New",
    text: "旅行 Café",
  });
  expect(rendered.tools).not.toHaveProperty("fontUrl");
  expect(rendered.tools).toMatchObject({
    shadowEnabled: true,
    shadowBlur: 18,
    material: { finish: "deboss" },
  });
  expect(run().regions[0].artwork.plan_config?.materialLight).toEqual({
    angle: 225,
    power: 80,
    elevation: 40,
  });
  expect(rendered.property.base_text).toMatchObject({ scaleOn: true, fixedWidth: 80 });
  layer.tools.text = "Test";
  layer.property.base_text = { text: "Test", option: 1 };
  layer.tools.fontType = 2;
  expect(run).toThrow("approved embedded font file");
});

it("stable optional unselected clipart keeps only its verified authored base image", async () => {
  const f = await syntheticStaticParityFixture(),
    art = f.artifact.campaign.products[0].printAreas[0].artwork!,
    template = art.document.templates[0] as unknown as { id: number; layers: typeof f.layers };
  const layer = structuredClone(f.layers[4]) as (typeof f.layers)[number] & { url: string };
  delete layer.tools.flipX;
  delete layer.tools.clipart_reposition;
  for (const mode of [1, 2]) {
    const category = { valueCategoryId: 31, valueDefault: null as number | null };
    const config = { requiredOn: false, ...(mode === 1 ? { category } : { group: category }) };
    layer.property = {
      individuation_image: { option: mode },
      ...(mode === 1 ? { clipart: config } : { clipartGroup: config }),
    };
    template.layers = [layer];
    const selection = canonicalHandoffSelection(f.artifact, f.selection);
    const validation = validateRuntimeSelection(f.artifact, selection);
    const plan = materializePrintPlan(
      f.event,
      f.artifact,
      selection,
      validation,
      f.profile,
      f.assets,
      "d".repeat(64),
    );
    expect(plan.regions[0].layers[0].url).toBe(f.assets.get(layer.url)?.data);
    config.requiredOn = true;
    expect(() => canonicalHandoffSelection(f.artifact, f.selection)).toThrow(/必填/);
    config.requiredOn = false;
    category.valueDefault = 999;
    expect(() =>
      materializePrintPlan(
        f.event,
        f.artifact,
        selection,
        validation,
        f.profile,
        f.assets,
        "d".repeat(64),
      ),
    ).toThrow(/unresolved clipart/);
  }
});

it("manual review converts only authentic undersized raster into a quality warning; stable auto remains strict", async () => {
  const f = await syntheticStaticParityFixture(),
    art = f.artifact.campaign.products[0].printAreas[0].artwork!,
    template = art.document.templates[0] as unknown as { id: number; layers: typeof f.layers };
  const layer = structuredClone(f.layers[4]) as (typeof f.layers)[number] & { url: string };
  delete layer.tools.flipX;
  delete layer.tools.clipart_reposition;
  layer.tools.width = 300;
  layer.tools.height = 300;
  layer.property = { individuation_image: { option: 0 } };
  template.layers = [layer];
  const selection = canonicalHandoffSelection(f.artifact, f.selection);
  const validation = validateRuntimeSelection(f.artifact, selection);
  const args = [
    f.event,
    f.artifact,
    selection,
    validation,
    f.profile,
    f.assets,
    "d".repeat(64),
  ] as const;
  expect(() => materializePrintPlan(...args)).toThrow("below print DPI");
  const plan = materializePrintPlan(...args, { manualQualityReview: true });
  expect(plan.qualityWarnings).toEqual(["source_resolution"]);
  expect(plan.regions[0]).toMatchObject({ widthPx: 400, heightPx: 300, dpi: 300 });
  expect(plan.regions[0].layers[0].url).toBe(f.assets.get(layer.url)?.data);
  f.assets.delete(layer.url);
  expect(() => materializePrintPlan(...args, { manualQualityReview: true })).toThrow(
    "approved raster asset unavailable",
  );
});

it("operator-only authenticated clipart placement uses the same native transform without enabling arbitrary image modes", async () => {
  const f = await syntheticStaticParityFixture(),
    art = f.artifact.campaign.products[0].printAreas[0].artwork!,
    template = art.document.templates[0] as unknown as { id: number; layers: typeof f.layers };
  const layer = structuredClone(f.layers[4]) as (typeof f.layers)[number] & { url: string };
  delete layer.tools.flipX;
  template.layers = [layer];
  const args = [
    f.event,
    f.artifact,
    f.selection,
    f.validation,
    f.profile,
    f.assets,
    "d".repeat(64),
  ] as const;
  expect(() => materializePrintPlan(...args)).toThrow("unverified image crop");
  let plan = materializePrintPlan(...args, { manualQualityReview: true });
  expect(plan.qualityWarnings).toEqual(["image_transform"]);
  expect(plan.regions[0].layers[0].url).toBe(f.assets.get(layer.url)?.data);
  expect(plan.regions[0].layers[0].tools).toMatchObject({
    left: 190,
    top: 45,
    width: 100,
    height: 100,
    angle: 4,
  });

  // Frozen group relation/geometry follows the same exact positioning routine.
  layer.property = {
    individuation_image: { option: 2 },
    clipartGroup: { group: { valueCategoryId: 30, valueDefault: 32 } },
  };
  art.resources = [{ ...art.resources[0], pid: 30 }] as never;
  layer.tools.grouped_reposition = { "33": { width: 80, height: 80, left: 3, top: 4, angle: 2 } };
  plan = materializePrintPlan(...args, { manualQualityReview: true });
  expect(plan.regions[0].layers[0].tools).toMatchObject({
    left: 183,
    top: 44,
    width: 80,
    height: 80,
    angle: 2,
  });
  expect(plan.qualityWarnings).toEqual(["image_transform"]);
  (layer.tools.grouped_reposition as Record<string, Record<string, number>>)["33"].width = -1;
  expect(() => materializePrintPlan(...args, { manualQualityReview: true })).toThrow(
    "invalid clipart reposition geometry",
  );
  layer.property = { individuation_image: { option: 3 }, imageUpload: { requiredOn: true } };
  expect(() => materializePrintPlan(...args, { manualQualityReview: true })).toThrow(
    "unverified image crop",
  );
});

it("manual export honors authored image stretch and validated absolute nested group geometry", async () => {
  const f = await syntheticStaticParityFixture(),
    art = f.artifact.campaign.products[0].printAreas[0].artwork!,
    template = art.document.templates[0] as unknown as { id: number; layers: typeof f.layers };
  const layer = structuredClone(f.layers[4]) as (typeof f.layers)[number] & { url: string };
  delete layer.tools.flipX;
  delete layer.tools.clipart_reposition;
  layer.tools.width = 100;
  layer.tools.height = 80;
  layer.property = { individuation_image: { option: 0 } };
  template.layers = [layer];
  const args = [
    f.event,
    f.artifact,
    f.selection,
    f.validation,
    f.profile,
    f.assets,
    "d".repeat(64),
  ] as const;
  expect(() => materializePrintPlan(...args)).toThrow("image aspect ratio");
  let plan = materializePrintPlan(...args, { manualQualityReview: true });
  expect(plan.qualityWarnings).toEqual(["image_aspect"]);
  expect(plan.regions[0].layers[0].tools).toMatchObject({
    width: 100,
    height: 80,
    left: 180,
    top: 40,
  });
  layer.pid = 10;
  template.layers = [f.layers[0], layer];
  expect(() => materializePrintPlan(...args)).toThrow("nested groups");
  plan = materializePrintPlan(...args, { manualQualityReview: true });
  expect(plan.qualityWarnings).toEqual(["nested_groups", "image_aspect"]);
  expect(plan.regions[0].layers[0]).toMatchObject({
    pid: 0,
    tools: { width: 100, height: 80, left: 180, top: 40 },
  });
  layer.pid = 999;
  expect(() => materializePrintPlan(...args, { manualQualityReview: true })).toThrow(
    "invalid nested group graph",
  );
});

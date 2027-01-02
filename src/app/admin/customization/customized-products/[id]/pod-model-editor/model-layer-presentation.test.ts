import { expect, it } from "vite-plus/test";
import {
  modelLayerPresentation,
  applyModelSampleRegion,
  useModelMaskAsSample,
  beginModelSampleSelection,
  finishModelSampleSelection,
  cancelModelSampleSelection,
} from "./model-layer-presentation";
import type { ICampaignLayer } from "@pod/types/campaign";

it("uses the actual authored design instead of its saved preview, keeping a controlled fallback", () => {
  const layer = {
    type: "print",
    artwork_id: 12,
    url: "/preview.webp",
    rect: { left: 0, top: 0, width: 120, height: 80, angle: 0 },
  } as ICampaignLayer;
  expect(modelLayerPresentation(layer, {}, true, 0.71).source).toEqual({ kind: "artwork", id: 12 });
  expect(modelLayerPresentation(layer, {}, true, 0.71, [12]).source).toEqual({
    kind: "image",
    url: "/preview.webp",
  });
  expect(modelLayerPresentation(layer, {}, false, 0.71).source).toBeUndefined();
});

it("arbitrary source selection updates actual layer bounds, keeps curve and four-corner proportions", () => {
  const layer: ICampaignLayer = {
    id: 1,
    title: "Print",
    type: "print",
    visible: true,
    artwork_id: 7,
    url: "",
    rect: { left: 10, top: 20, width: 200, height: 100, angle: 0 },
    perspective_enabled: true,
    perspective_transform: {
      tl: { x: 0, y: 0 },
      tr: { x: 200, y: 0 },
      bl: { x: 0, y: 100 },
      br: { x: 200, y: 100 },
      curvature: 75,
      bendTop: 10,
    },
  };
  applyModelSampleRegion(
    layer,
    { width: 2000, height: 1000 },
    { left: 0.2, top: 0.1, width: 0.35, height: 0.6 },
  );
  expect(layer.rect).toMatchObject({ left: 75, top: 40, width: 70, height: 60 });
  expect(layer.sample_region).toEqual({ left: 0.2, top: 0.1, width: 0.35, height: 0.6 });
  expect(layer.perspective_transform).toMatchObject({
    tr: { x: 70, y: 0 },
    br: { x: 70, y: 60 },
    curvature: 75,
    bendTop: 10,
  });
});
it("converts an existing local mask into an exact source sample and reanchors selection bounds", () => {
  const layer: ICampaignLayer = {
    id: 1,
    title: "Print",
    type: "print",
    visible: true,
    artwork_id: 7,
    url: "",
    rect: { left: 10, top: 20, width: 200, height: 100, angle: 0 },
    mask_enabled: true,
    mask_position: { left: 40, top: 10, width: 70, height: 60 },
  };
  expect(useModelMaskAsSample(layer, { width: 2000, height: 1000 })).toBe(true);
  expect(layer.rect).toMatchObject({ left: 50, top: 30, width: 70, height: 60 });
  expect(layer.sample_region).toEqual({ left: 0.2, top: 0.1, width: 0.35, height: 0.6 });
  expect(layer.mask_enabled).toBe(false);
});

it("original mask-style selection temporarily shows full source, commits actual bounds, and can cancel safely", () => {
  const layer: ICampaignLayer = {
    id: 1,
    title: "Print",
    type: "print",
    visible: true,
    artwork_id: 7,
    url: "",
    rect: { left: 50, top: 20, width: 100, height: 100, angle: 0 },
    sample_region: "left",
    perspective_enabled: true,
    perspective_transform: {
      tl: { x: 0, y: 0 },
      tr: { x: 100, y: 0 },
      bl: { x: 0, y: 100 },
      br: { x: 100, y: 100 },
      curvature: 85,
    },
  };
  beginModelSampleSelection(layer, { width: 200, height: 100 });
  expect(layer.rect.width).toBe(100);
  expect(layer.sample_editing?.rect.width).toBe(200);
  expect(modelLayerPresentation(layer, {}, true, 1)).toMatchObject({
    sampleRegion: undefined,
    perspective: undefined,
    rect: { width: 200, height: 100 },
  });
  cancelModelSampleSelection(layer);
  expect(layer.sample_region).toBe("left");
  expect(layer.rect.width).toBe(100);
  beginModelSampleSelection(layer, { width: 200, height: 100 });
  layer.sample_editing!.mask = { left: 105, top: 10, width: 70, height: 80 };
  finishModelSampleSelection(layer);
  expect(layer.sample_region).toEqual({ left: 0.525, top: 0.1, width: 0.35, height: 0.8 });
  expect(layer.rect).toMatchObject({ left: 155, top: 30, width: 70, height: 80 });
  expect(layer.perspective_transform).toMatchObject({
    tr: { x: 70, y: 0 },
    br: { x: 70, y: 80 },
    curvature: 85,
  });
  expect(layer.sample_editing).toBeUndefined();
});

import { expect, it } from "vite-plus/test";
import {
  adjustClipartReposition,
  mapClipartPlacement,
  resolveClipartPlacement,
  saveClipartPlacement,
} from "./clipart-placement";
import { calculateRect } from "./imageLayerUtils";
import type { IArtworkLayer } from "@pod/types/artwork";
import { ImageLayerOption, LayerType } from "@pod/enums/layer";

const frame = { left: 50, top: 100, width: 100, height: 80, angle: 0 };
const saved = { left: 10, top: 0, width: 40, height: 20, angle: 15 };
it("round-trips existing category data without changing the stored format", () => {
  const value = resolveClipartPlacement(frame, saved);
  expect(value).toMatchObject({ left: 60, top: 100, width: 40, height: 20, angle: 15 });
  expect(saveClipartPlacement(frame, value)).toEqual(saved);
});

it("rotates the small clipart around its frame center and preserves the relative angle", () => {
  const rotated = mapClipartPlacement(frame, { ...frame, angle: 90 }, saved);
  expect(rotated.left).toBeCloseTo(60);
  expect(rotated.top).toBeCloseTo(10);
  expect(rotated.angle).toBe(15);
  const returned = mapClipartPlacement({ ...frame, angle: 90 }, frame, rotated);
  for (const key of ["left", "top", "width", "height", "angle"] as const)
    expect(returned[key]).toBeCloseTo(saved[key]);
});

it("maps resize and rotate together, and adjusts every category without affecting the frame", () => {
  const tools = { ...frame, grouped_reposition: { 10: { ...saved }, 20: { ...saved, left: -10 } } };
  const target = { ...frame, width: 200, height: 160, angle: 90, left: 600, top: 500 };
  adjustClipartReposition(tools, target);
  expect(tools.grouped_reposition[10]).toMatchObject({ width: 80, height: 40, angle: 15 });
  expect(tools.grouped_reposition[10].left).toBeCloseTo(120);
  expect(tools.grouped_reposition[10].top).toBeCloseTo(20);
  expect(tools.grouped_reposition[20].top).toBeCloseTo(-20);
  expect(tools.angle).toBe(0);
});

it("uses the same group placement in preview and never inherits another group's stale rectangle", () => {
  const source = {
    id: 1,
    layer_id: 1,
    type: LayerType.IMAGE,
    __image_updated: true,
    tools: { ...frame, __reposition: saved, clipart_reposition: { ...saved, left: 999 } },
    property: { individuation_image: { option: ImageLayerOption.CLIPART_GROUP } },
  } as IArtworkLayer;
  const target = {
    id: 2,
    layer_id: 2,
    type: LayerType.IMAGE,
    __image_updated: true,
    tools: {
      ...frame,
      left: 400,
      top: 500,
      width: 200,
      height: 160,
      angle: 90,
      __reposition: { ...saved, top: 999 },
    },
    property: {
      individuation_image: { option: ImageLayerOption.SHARE_LAYER },
      anotherLayer: { layer: 1 },
    },
  } as IArtworkLayer;
  const resolved = calculateRect(target, [source, target]);
  expect(resolved.left).toBeCloseTo(520);
  expect(resolved.top).toBeCloseTo(520);
  expect(resolved.angle).toBe(105);
  expect(resolved.width).toBe(80);
  expect(calculateRect(source, [source, target])).toMatchObject({
    left: 60,
    top: 100,
    width: 40,
    height: 20,
    angle: 15,
  });
  source.tools.__reposition = undefined;
  expect(calculateRect(target, [source, target])).toMatchObject({
    left: 400,
    top: 500,
    width: 200,
    height: 160,
    angle: 90,
  });
});

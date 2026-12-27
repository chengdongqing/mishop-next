import { expect, it } from "vite-plus/test";
import { toPodModelLayers, fromPodModelLayers } from "./native-model-adapter";
import {
  nativeMockupPlacement,
  validateNativeMockups,
  type NativeMockupComposition,
} from "@/modules/customization/native-mockup";
const print = {
  id: 1,
  type: "print" as const,
  artworkId: 7,
  left: 100,
  top: 140,
  width: 90,
  height: 60,
  angle: 12,
  opacity: 0.7,
  originX: "center" as const,
  originY: "center" as const,
  mask: { left: 7, top: 5, width: 70, height: 40 },
  perspective: {
    tl: { x: 0, y: 5 },
    tr: { x: 85, y: 0 },
    bl: { x: 8, y: 60 },
    br: { x: 90, y: 55 },
  },
  title: "姓名",
  visible: false,
};
const image = {
  id: 2,
  type: "image" as const,
  imageUrl: "/api/customization/media/overlay",
  imageWidth: 140,
  imageHeight: 90,
  left: 12,
  top: 10,
  width: 70,
  height: 45,
  angle: 0,
  opacity: 1,
  originX: "left" as const,
  originY: "top" as const,
  title: "图片",
  visible: true,
};
const native: NativeMockupComposition = {
  id: 1,
  name: "Model",
  imageUrl: "/api/customization/media/model",
  width: 600,
  height: 450,
  skuIds: [1],
  backgroundColor: "#33aa77",
  layers: [print, image],
};
const arts = [{ id: 7, name: "Native art", width: 90, height: 60, templates: [] }];
it("reuses the actual original POD top-first layer order, retains media identity and preserves normalized placement, title, visibility, opacity, mask and perspective", () => {
  const pod = toPodModelLayers(native, arts);
  expect(pod.map((x) => x.id)).toEqual([2, 1]);
  expect(pod[0]).toMatchObject({
    nativeImageWidth: 140,
    nativeImageHeight: 90,
    url: image.imageUrl,
  });
  expect(pod[1]).toMatchObject({
    title: "姓名",
    visible: false,
    opacity: 0.7,
    mask_position: print.mask,
    perspective_transform: print.perspective,
    artwork_id: 7,
  });
  const round = fromPodModelLayers(pod);
  expect(round.map((x) => x.id)).toEqual([1, 2]);
  expect(nativeMockupPlacement(round[0])).toEqual(nativeMockupPlacement(print));
  expect(round[0]).toMatchObject({
    title: "姓名",
    visible: false,
    opacity: 0.7,
    mask: print.mask,
    perspective: print.perspective,
    artworkId: 7,
  });
  expect(round[1]).toMatchObject(image);
  expect(
    validateNativeMockups([{ ...native, layers: round }], {
      artworkIds: new Set([7]),
      skuIds: new Set([1]),
      imageUrls: new Set([native.imageUrl, image.imageUrl]),
    })[0].layers,
  ).toEqual(round);
});
it("new layer image without real intrinsic dimensions cannot be converted", () => {
  const pod = toPodModelLayers(native, arts);
  pod[0].nativeImageWidth = undefined;
  expect(() => fromPodModelLayers(pod)).toThrow("intrinsic");
});
it("old native data without explicit visibility remains visible and old print origin remains equivalent", () => {
  const old = { ...native, layers: [{ ...print, visible: undefined, title: undefined }] };
  const pod = toPodModelLayers(old, arts);
  expect(pod[0].visible).toBe(true);
  expect(pod[0].title).toBe("Native art");
});

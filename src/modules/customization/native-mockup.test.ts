import { expect, it } from "vite-plus/test";
import {
  nativeMockupPlacement,
  nativeMockupsForSku,
  validateNativeMockups,
  isNativeMockupImageUrl,
} from "./native-mockup";
const approval = {
  artworkIds: new Set([51, 52]),
  skuIds: new Set([7, 8]),
  imageUrls: new Set(["/api/customization/public-preview/100/2/assets/approved"]),
};
const base = {
  id: 1,
  name: "Mug front",
  imageUrl: [...approval.imageUrls][0],
  width: 1000,
  height: 600,
  skuIds: [7],
  layers: [
    {
      id: 1,
      artworkId: 51,
      left: 500,
      top: 300,
      width: 400,
      height: 200,
      angle: 30,
      originX: "center",
      originY: "center",
      opacity: 0,
      mask: { left: 20, top: 10, width: 320, height: 180 },
    },
    {
      id: 2,
      artworkId: 52,
      left: 900,
      top: 500,
      width: 100,
      height: 100,
      angle: 0,
      originX: "right",
      originY: "bottom",
    },
  ],
};
it("validates exact server-approved image and SKU/design scope, preserves stack order and opacity zero", () => {
  const [c] = validateNativeMockups([base], approval);
  expect(c.layers.map((l) => l.artworkId)).toEqual([51, 52]);
  expect(c.layers[0].opacity).toBe(0);
  expect(nativeMockupPlacement(c.layers[0])).toMatchObject({
    left: 300,
    top: 200,
    transform: "translate(300 200) rotate(30 200 100)",
  });
  expect(nativeMockupPlacement(c.layers[1])).toMatchObject({ left: 800, top: 400 });
  expect(nativeMockupsForSku([c], 7)).toEqual([c]);
  expect(nativeMockupsForSku([c], 8)).toEqual([]);
});
it.each([
  "https://example.com/a.png",
  "//example.com/a.png",
  "data:image/png;base64,abc",
  "/foo/../asset",
  "/foo/%2e%2e/asset",
  "/foo?token=1",
  "/foo\\bar",
])("rejects unsafe base image %s", (url) => {
  expect(isNativeMockupImageUrl(url)).toBe(false);
  expect(() =>
    validateNativeMockups([{ ...base, imageUrl: url }], { ...approval, imageUrls: new Set([url]) }),
  ).toThrow();
});
it("fails closed on unapproved asset, foreign sku/artwork, non-finite geometry, masks outside local art and unsupported perspective", () => {
  const layer = base.layers[0];
  for (const bad of [
    { ...base, imageUrl: "/other.png" },
    { ...base, skuIds: [9] },
    { ...base, layers: [{ ...layer, artworkId: 99 }] },
    { ...base, layers: [{ ...layer, left: NaN }] },
    { ...base, layers: [{ ...layer, opacity: 1.01 }] },
    { ...base, layers: [{ ...layer, mask: { left: 500, top: 0, width: 1, height: 1 } }] },
    { ...base, layers: [{ ...layer, perspective: { tl: { x: 0, y: 0 } } }] },
    { ...base, layers: [layer, layer] },
  ])
    expect(() => validateNativeMockups([bad], approval)).toThrow();
});
it("preserves approved image overlay and exact perspective while requiring a real print layer", () => {
  const perspective = {
    tl: { x: 0, y: 0 },
    tr: { x: 100, y: 5 },
    bl: { x: -5, y: 100 },
    br: { x: 105, y: 90 },
  };
  const imageUrl = "/api/customization/media/overlay";
  const overlay = {
    type: "image",
    id: 3,
    imageUrl,
    imageWidth: 250,
    imageHeight: 200,
    left: 50,
    top: 40,
    width: 100,
    height: 100,
    angle: 5,
    opacity: 0.7,
    perspective,
  };
  const allowed = { ...approval, imageUrls: new Set([...approval.imageUrls, imageUrl]) };
  const [result] = validateNativeMockups([{ ...base, layers: [base.layers[0], overlay] }], allowed);
  expect(result.layers[1]).toMatchObject(overlay);
  expect(() => validateNativeMockups([{ ...base, layers: [overlay] }], allowed)).toThrow(
    "native print layer",
  );
  expect(() =>
    validateNativeMockups([{ ...base, layers: [base.layers[0], overlay] }], approval),
  ).toThrow();
  expect(() =>
    validateNativeMockups(
      [
        {
          ...base,
          layers: [
            base.layers[0],
            { ...overlay, perspective: { ...perspective, br: perspective.tl } },
          ],
        },
      ],
      allowed,
    ),
  ).toThrow();
});

it("preserves real background hex values, including alpha, and rejects arbitrary CSS", () => {
  expect(
    validateNativeMockups([{ ...base, backgroundColor: "#33AA77" }], approval)[0].backgroundColor,
  ).toBe("#33AA77");
  expect(
    validateNativeMockups([{ ...base, backgroundColor: "#33AA7780" }], approval)[0].backgroundColor,
  ).toBe("#33AA7780");
  for (const backgroundColor of [
    "red",
    "#abc",
    "url(https://example.invalid/a.png)",
    "rgba(0,0,0,1)",
  ])
    expect(() => validateNativeMockups([{ ...base, backgroundColor }], approval)).toThrow(
      "Invalid mockup background color",
    );
});

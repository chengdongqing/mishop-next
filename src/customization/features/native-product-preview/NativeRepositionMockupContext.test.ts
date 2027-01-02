import { expect, it } from "vite-plus/test";
import { selectRepositionMockup } from "./NativeRepositionMockupContext";
import { nativeMockupFrameId } from "@/modules/customization/native-mockup-composite";
import type { NativeMockupComposition } from "@/modules/customization/native-mockup";

const model = (id: number, artworkId: number, skuIds: number[]): NativeMockupComposition => ({
  id,
  name: `Model ${id}`,
  imageUrl: "/base.png",
  width: 100,
  height: 100,
  skuIds,
  layers: [
    {
      id: 1,
      artworkId,
      left: 0,
      top: 0,
      width: 50,
      height: 50,
      angle: 0,
      opacity: 1,
      originX: "left",
      originY: "top",
    },
  ],
});
it("selects the matching artwork and SKU, preferring the active native mockup", () => {
  const models = [model(1, 21, [7]), model(2, 22, [8]), model(3, 22, [7]), model(4, 22, [])];
  expect(selectRepositionMockup(models, 22, 7, 1)?.id).toBe(3);
  expect(selectRepositionMockup(models, 22, 7, 4)?.id).toBe(4);
  expect(selectRepositionMockup(models, 999, 7)).toBeUndefined();
  expect(nativeMockupFrameId(22, 22)).toBe("artwork_22_live");
  expect(nativeMockupFrameId(21, 22)).toBe("artwork_21");
});

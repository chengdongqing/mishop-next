import { expect, it } from "vite-plus/test";
import { modelLayerPresentation } from "./model-layer-presentation";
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

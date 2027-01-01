import { expect, it } from "vite-plus/test";
import { modelBounds } from "./model-smart-guides";
import type { ICampaignLayer } from "@pod/types/campaign";
it("model alignment bounds use real transformed print-area corner geometry", () => {
  const layer: ICampaignLayer = {
    id: 1,
    title: "print",
    visible: true,
    type: "print",
    url: "",
    artwork_id: 7,
    rect: { left: 10, top: 20, width: 100, height: 80, angle: 0 },
    perspective_enabled: true,
    perspective_transform: {
      tl: { x: 5, y: 2 },
      tr: { x: 90, y: -3 },
      bl: { x: 0, y: 75 },
      br: { x: 110, y: 80 },
    },
  };
  const bounds = modelBounds(layer);
  expect(bounds.left).toBeCloseTo(10, 8);
  expect(bounds.right).toBeCloseTo(120, 8);
  expect(bounds.top).toBeCloseTo(17, 8);
  expect(bounds.bottom).toBeCloseTo(100, 8);
});

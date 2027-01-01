import React from "react";
import { createRoot } from "react-dom/client";
import ProductionRenderer from "@pod/features/production-render/ProductionRenderer";
import type { PrintPlan } from "@pod/server/production/plan";
import type { IArtworkLayer } from "@pod/types/artwork";
import { LayerType } from "@pod/enums/layer";
declare global {
  interface Window {
    approvedFontData: string;
  }
}
const image = document.createElement("canvas");
image.width = 20;
image.height = 30;
const c = image.getContext("2d")!;
c.fillStyle = "#00ff00";
c.fillRect(0, 0, 20, 30);
const base = {
  id: 1,
  layer_id: 1,
  title: "Artwork",
  type: LayerType.COLOR,
  index_layer: 1,
  index_preview: 1,
  pid: 0,
  visible: true,
  selectable: true,
  property: {},
  tools: { left: 0, top: 0, width: 240, height: 140, angle: 0, fill: "#ffffff" },
} as IArtworkLayer;
const layers: IArtworkLayer[] = [
  base,
  {
    ...base,
    id: 2,
    layer_id: 2,
    index_layer: 2,
    title: "Image",
    type: LayerType.IMAGE,
    url: image.toDataURL(),
    tools: { left: 20, top: 20, width: 30, height: 40, angle: 0 },
  },
  {
    ...base,
    id: 3,
    layer_id: 3,
    index_layer: 3,
    title: "Text",
    type: LayerType.TEXT,
    tools: {
      left: 75,
      top: 90,
      width: 140,
      height: 35,
      angle: 0,
      text: "Hello",
      textAlign: "left",
      fill: "#000000",
      fontFamily: "ApprovedProof",
      fontUrl: window.approvedFontData,
      fontSize: 24,
    },
  },
];
const plan = {
  v: 1,
  regions: [
    {
      printAreaId: 1,
      widthPx: 480,
      heightPx: 280,
      widthMm: 100,
      heightMm: 60,
      dpi: 120,
      artworkId: 1,
      templateId: 1,
      artwork: { id: 1, width: 240, high: 140, plan_config: {} },
      layers,
    },
  ],
  renderProfile: "native-static-experimental-v1",
} as unknown as PrintPlan;
createRoot(document.getElementById("app")!).render(<ProductionRenderer plan={plan} />);

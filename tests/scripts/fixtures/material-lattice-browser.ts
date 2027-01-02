import { createCanvasRenderer } from "render-lattice/canvas";
import { createSvgRenderer } from "render-lattice/svg";
import { defaultSurface, materialPresets, textureSlots } from "material-lattice";
import type { Layer, Material, SceneDocument } from "render-lattice/core";
async function verify() {
  const source = document.createElement("canvas");
  source.width = source.height = 64;
  const sourceCtx = source.getContext("2d")!;
  sourceCtx.fillStyle = "#ed573c";
  sourceCtx.fillRect(4, 4, 26, 56);
  sourceCtx.fillStyle = "#2299ee";
  sourceCtx.fillRect(30, 4, 30, 56);
  const assets = { resolve: async () => ({ url: source.toDataURL() }) };
  const pbr: Material = {
    type: "custom",
    color: "#cccccc",
    metallic: 50,
    roughness: 34,
    depth: 10,
    texture: 65,
    intensity: 100,
    surface: { ...defaultSurface(), pattern: "stone", opacity: 100, maps: { baseColor: "map" } },
  };
  const glass: Material = {
    type: "custom",
    color: "#abcdef",
    intensity: 100,
    surface: { ...defaultSurface(), opacity: 65, transmission: 70 },
  };
  const layers: Layer[] = [
    {
      id: "text",
      type: "text",
      x: 0,
      y: 0,
      width: 112,
      height: 96,
      text: "ABC",
      fontSize: 35,
      align: "center",
      placement: { x: 56, baseline: 62, anchor: "center" },
      material: pbr,
    },
    {
      id: "paragraph",
      type: "text",
      x: 0,
      y: 0,
      width: 112,
      height: 96,
      text: "ABC\nDEF",
      fontSize: 25,
      wrap: true,
      material: pbr,
    },
    {
      id: "circle",
      type: "shape",
      shape: "circle",
      x: 0,
      y: 0,
      width: 112,
      height: 96,
      material: pbr,
    },
    {
      id: "triangle",
      type: "shape",
      shape: "triangle",
      x: 0,
      y: 0,
      width: 112,
      height: 96,
      material: glass,
    },
    {
      id: "image",
      type: "image",
      x: 0,
      y: 0,
      width: 112,
      height: 96,
      assetId: "source",
      fit: "stretch",
      material: pbr,
    },
    {
      id: "old",
      type: "shape",
      shape: "circle",
      x: 0,
      y: 0,
      width: 112,
      height: 96,
      material: { type: "gold", color: "#dca638", depth: 30, intensity: 100 },
    },
  ];
  const summaries = [];
  for (const force2D of [false, true]) {
    const renderer = createCanvasRenderer({ force2D });
    for (const layer of layers) {
      const scene: SceneDocument = { width: 112, height: 96, layers: [layer] };
      const paint = await renderer.prepareLayer(layer, { scene, assets });
      const canvas = document.createElement("canvas");
      canvas.width = 112;
      canvas.height = 96;
      const ctx = canvas.getContext("2d")!;
      paint.draw(ctx);
      const pixels = ctx.getImageData(0, 0, 112, 96).data;
      let sum = 0,
        coverage = 0,
        alpha = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3]) coverage++;
        alpha = Math.max(alpha, pixels[i + 3]);
        sum += (pixels[i] * 7 + pixels[i + 1] * 3 + pixels[i + 2]) * pixels[i + 3];
      }
      summaries.push({
        backend: [...(paint.effects ?? [])],
        id: layer.id,
        sum,
        coverage,
        corner: pixels[3],
        alpha,
      });
      paint.dispose();
      if (!force2D) document.body.append(canvas);
    }
    renderer.dispose();
  }
  const mapResults: { backend: string; slot: string; signature: number }[] = [];
  for (const force2D of [false, true]) {
    const renderer = createCanvasRenderer({ force2D });
    for (const slot of ["none", ...textureSlots] as const) {
      const surface = {
        ...defaultSurface(),
        emission: 32,
        occlusion: 22,
        opacity: 100,
        pattern: "none" as const,
        maps: slot === "none" ? {} : { [slot]: "map" },
      };
      const layer: Layer = {
        id: "map-test",
        type: "shape",
        shape: "rect",
        x: 0,
        y: 0,
        width: 64,
        height: 64,
        material: {
          type: "custom",
          color: "#abb6c4",
          metallic: 65,
          roughness: 45,
          texture: 30,
          intensity: 100,
          surface,
        },
      };
      const paint = await renderer.prepareLayer(layer, {
        scene: { width: 64, height: 64, layers: [layer] },
        assets,
      });
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const ctx = c.getContext("2d")!;
      paint.draw(ctx);
      const bytes = ctx.getImageData(0, 0, 64, 64).data;
      let signature = 0;
      for (let i = 0; i < bytes.length; i++)
        signature = (signature + bytes[i] * (1 + (i % 7))) >>> 0;
      mapResults.push({ backend: [...(paint.effects ?? [])][0], slot, signature });
      paint.dispose();
    }
    renderer.dispose();
  }
  const svg = createSvgRenderer();
  for (const layer of layers) {
    const scene: SceneDocument = { width: 112, height: 96, layers: [layer] };
    const result = await svg.prepareLayer(layer, { scene, assets });
    if (result.querySelector("foreignObject,canvas")) throw Error("SVG rasterized");
    const svgRoot = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svgRoot.setAttribute("width", "112");
    svgRoot.setAttribute("height", "96");
    svgRoot.append(result);
    document.body.append(svgRoot);
  }
  svg.dispose();
  return { summaries, presets: materialPresets.length, mapResults };
}
Object.assign(window, { verifyMaterialLattice: verify });

import { describeNativeArtworkLayer } from "@pod/components/ArtworkCanvas/native-artwork-layer";
import { createSvgRenderer } from "render-lattice/svg";
import { projectMishopArtwork } from "@pod/rendering/mishop-adapter/scene";
import { backdropRef, neonSignDesign, designWidth, designHeight } from "./neon-sign-design";

/** Procedural matte texture: seeded independent luminance grain on transparent
 * ambient color washes. Text and frame aren't part of this bitmap. */
function backdrop() {
  const canvas = document.createElement("canvas");
  canvas.width = designWidth;
  canvas.height = designHeight;
  const ctx = canvas.getContext("2d")!;
  const wash = (x: number, y: number, radius: number, rgb: string, alpha: number) => {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, `rgba(${rgb},${alpha})`);
    light.addColorStop(0.42, `rgba(${rgb},${alpha * 0.45})`);
    light.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, designWidth, designHeight);
  };
  wash(500, 390, 575, "81,21,90", 0.48);
  wash(540, 555, 515, "12,88,101", 0.4);
  wash(500, 210, 445, "44,49,88", 0.2);
  // Barely-there brushed grain with deterministic PRNG.
  let seed = 34962;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const grain = ctx.createImageData(designWidth, designHeight);
  for (let i = 0; i < grain.data.length; i += 4) {
    const light = random() > 0.5;
    grain.data[i] = grain.data[i + 1] = grain.data[i + 2] = light ? 230 : 0;
    grain.data[i + 3] = Math.round(random() * 12);
  }
  const grainCanvas = document.createElement("canvas");
  grainCanvas.width = designWidth;
  grainCanvas.height = designHeight;
  grainCanvas.getContext("2d")!.putImageData(grain, 0, 0);
  ctx.drawImage(grainCanvas, 0, 0);
  // Faint precision brushed diagonals, not a flattened decoration.
  ctx.strokeStyle = "rgba(172,185,211,0.026)";
  ctx.lineWidth = 1;
  for (let x = -designHeight; x < designWidth; x += 6) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + designHeight, designHeight);
    ctx.stroke();
  }
  return canvas.toDataURL("image/webp", 0.94);
}

async function renderNeonSign() {
  const artwork = neonSignDesign();
  const background = backdrop();
  const canvas = document.createElement("canvas");
  canvas.width = designWidth;
  canvas.height = designHeight;
  const ctx = canvas.getContext("2d")!;
  document.body.append(canvas);
  let svgNodes = 0;
  const create = document.createElementNS.bind(document);
  document.createElementNS = ((
    ns: string | null,
    tag: string,
    options?: ElementCreationOptions,
  ) => {
    if (ns === "http://www.w3.org/2000/svg") svgNodes++;
    return create(ns, tag, options);
  }) as typeof document.createElementNS;
  const loadImage = async (url: string) => {
    if (url !== backdropRef) throw new Error("Unexpected image: " + url);
    const image = new Image();
    image.src = background;
    await image.decode();
    return image;
  };
  const layers = artwork.templates[0].layers;
  const commands = await Promise.all(
    layers.map(async (layer) => {
      const scene = describeNativeArtworkLayer(layer, {
        layers,
        light: artwork.plan_config.materialLight,
        loadImage,
      });
      if (!scene) throw new Error("No painter for " + layer.title);
      return { layer, paint: await scene.prepare(new AbortController().signal) };
    }),
  );
  const render = (time: number) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const { paint } of commands) {
      ctx.save();
      paint.draw(ctx, time);
      ctx.restore();
    }
  };
  render(0);
  const frame0 = canvas.toDataURL("image/webp", 0.94);
  const flow0 = ctx.getImageData(105, 450, 790, 180).data;
  render(600);
  const flow1 = ctx.getImageData(105, 450, 790, 180).data;
  const flowChanged = flow0.some((value, index) => value !== flow1[index]);
  render(1850);
  const preview = canvas.toDataURL("image/webp", 0.94);
  const animated = commands.filter(({ paint }) => paint.animated).map(({ layer }) => layer.title);
  commands.forEach(({ paint }) => paint.dispose?.());
  // Keep the Canvas-native check isolated from the following actual SVG render.
  const canvasSvgNodes = svgNodes;
  document.createElementNS = create;
  const projected = await projectMishopArtwork(
    artwork,
    layers.filter((layer) => layer.tools.text === "HOURS"),
  );
  if (projected.unsupported.length) throw Error("Flow layer could not be projected");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  document.body.append(svg);
  const renderer = createSvgRenderer();
  const drawSvg = async (time: number) => {
    await renderer.render(
      { surface: svg, width: designWidth, height: designHeight },
      { ...projected, time },
    );
    return [...svg.querySelectorAll("linearGradient[spreadMethod=repeat]")].map((gradient) =>
      gradient.getAttribute("x1"),
    );
  };
  const svgFrame0 = await drawSvg(0);
  const svgFrame1 = await drawSvg(600);
  renderer.dispose();
  const svgFlowChanged =
    svgFrame0.length > 0 && JSON.stringify(svgFrame0) !== JSON.stringify(svgFrame1);
  return {
    artwork,
    background,
    preview,
    changed: frame0 !== preview,
    animated,
    svgNodes: canvasSvgNodes,
    flowChanged,
    svgFlowChanged,
  };
}

declare global {
  interface Window {
    renderNeonSign: typeof renderNeonSign;
  }
}
window.renderNeonSign = renderNeonSign;

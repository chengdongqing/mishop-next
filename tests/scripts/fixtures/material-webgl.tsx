import { createMaterialPainter } from "@pod/components/ArtworkCanvas/material-webgl";
import { finishes, newMaterial, type Material } from "@pod/utils/artwork/material";

const original = WebGLRenderingContext.prototype.drawArrays;
let draws = 0;
WebGLRenderingContext.prototype.drawArrays = function (...args) {
  draws++;
  return original.apply(this, args);
};
const originalBlob = URL.createObjectURL;
let svgBlobs = 0;
URL.createObjectURL = function (blob) {
  if (blob instanceof Blob && blob.type.includes("svg")) svgBlobs++;
  return originalBlob.call(this, blob);
};
const canvas = document.createElement("canvas");
canvas.width = 400;
canvas.height = 180;
document.body.append(canvas);
const ctx = canvas.getContext("2d")!;
const images: number[][] = [];

function render(
  finish: (typeof finishes)[number],
  elevation = 45,
  intensity = 75,
  curve = false,
  adjustments: Partial<Material> = {},
) {
  const effect = { ...newMaterial(finish), intensity, depth: 85, texture: 20, ...adjustments };
  ctx.clearRect(0, 0, 400, 180);
  const draw = createMaterialPainter(
    (mask) => {
      mask.font = "74px Arial";
      mask.textAlign = "center";
      mask.textBaseline = "middle";
      mask.fillStyle = "#ffffff";
      mask.strokeStyle = "#000000";
      mask.lineWidth = 2;
      if (!curve) {
        mask.strokeText("Foil", 190, 95);
        mask.fillText("Foil", 190, 95);
        return;
      }
      Array.from("Foil").forEach((glyph, index) => {
        const angle = (index - 1.5) * 0.22;
        mask.save();
        mask.translate(190 + Math.sin(angle) * 170, 95 - Math.cos(angle) * 45);
        mask.rotate(angle);
        mask.strokeText(glyph, 0, 0);
        mask.fillText(glyph, 0, 0);
        mask.restore();
      });
    },
    { effect, size: 74, light: { angle: 225, power: 85, elevation } },
    "#17314a",
    { x: 190, y: 95 },
  );
  draw(ctx);
  images.push(Array.from(ctx.getImageData(0, 0, 400, 180).data));
}
for (const finish of finishes) render(finish);
render("gold", 10);
render("gold", 80);
render("gold", 45, 35);
render("gold", 45, 75, true);
render("gold", 45, 75, false, { roughness: 90 });
render("gold", 45, 75, false, { texture: 90 });
render("gold", 45, 75, false, { color: "#bb2828" });
render("gold", 45, 75, false, { depth: 10 });
render("gold", 10, 75, false, { lighting: { angle: 225, power: 85, elevation: 80 } });
const alpha = (data: number[]) => data.reduce((sum, v, i) => sum + (i % 4 === 3 ? v : 0), 0);
const diff = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0);
Object.assign(window, {
  materialResult: {
    draws,
    svgBlobs,
    alpha: images.map(alpha),
    finishDiff: images.slice(0, 5).flatMap((a, i) => images.slice(i + 1, 5).map((b) => diff(a, b))),
    elevationDiff: diff(images[5], images[6]),
    intensityDiff: diff(images[1], images[7]),
    roughnessDiff: diff(images[1], images[9]),
    textureDiff: diff(images[1], images[10]),
    colorDiff: diff(images[1], images[11]),
    depthDiff: diff(images[1], images[12]),
    localLightDiff: diff(images[6], images[13]),
  },
});

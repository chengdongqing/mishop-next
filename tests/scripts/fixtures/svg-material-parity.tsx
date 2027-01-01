import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { MaterialPaint, paint } from "@pod/components/ArtworkMockup/components/MaterialPaint";
import { createMaterialPainter } from "@pod/components/ArtworkCanvas/material-webgl";
import { finishes, newMaterial, type Material } from "@pod/utils/artwork/material";

const variants = [
  ...finishes.map((finish) => ({ finish })),
  { finish: "gold", elevation: 10 },
  { finish: "gold", elevation: 80 },
  { finish: "gold", adjustments: { roughness: 90 } },
  { finish: "gold", adjustments: { texture: 90 } },
  { finish: "gold", adjustments: { depth: 10 } },
  { finish: "gold", adjustments: { intensity: 35 } },
  { finish: "gold", rotation: 25 },
] as {
  finish: (typeof finishes)[number];
  elevation?: number;
  rotation?: number;
  adjustments?: Partial<Material>;
}[];
const makeEffect = (variant: (typeof variants)[number]) => ({
  ...newMaterial(variant.finish),
  depth: 85,
  texture: 20,
  ...variant.adjustments,
});
const lightFor = (variant: (typeof variants)[number]) => ({
  angle: 225,
  power: 85,
  elevation: variant.elevation ?? 45,
});
const root = createRoot(document.querySelector("#fixture")!);
flushSync(() =>
  root.render(
    <>
      {variants.map((variant, index) => {
        const effect = makeEffect(variant),
          light = lightFor(variant),
          rotation = variant.rotation ?? 0;
        return (
          <div
            key={index}
            style={{ display: "flex", width: 640, height: 140, background: "#b98d61" }}
            data-pair={index}
          >
            <svg width={320} height={140} viewBox="0 0 320 140" data-svg-material={index}>
              <defs>
                <MaterialPaint
                  id={"effect" + index}
                  effect={effect}
                  light={light}
                  size={76}
                  rotation={rotation}
                />
              </defs>
              <g transform={`translate(160 96) rotate(${rotation})`}>
                <text
                  {...paint("effect" + index, effect)}
                  fontFamily="Arial"
                  fontSize={76}
                  textAnchor="middle"
                  dominantBaseline="alphabetic"
                >
                  Foil
                </text>
              </g>
            </svg>
            <canvas width={320} height={140} data-canvas-material={index} />
          </div>
        );
      })}
    </>,
  ),
);
for (const [index, variant] of variants.entries()) {
  const canvas = document.querySelector<HTMLCanvasElement>(`[data-canvas-material="${index}"]`)!;
  const effect = makeEffect(variant),
    light = lightFor(variant),
    rotation = variant.rotation ?? 0;
  const ctx = canvas.getContext("2d")!;
  const painter = createMaterialPainter(
    (mask) => {
      mask.translate(160, 96);
      mask.rotate((rotation * Math.PI) / 180);
      mask.font = "76px Arial";
      mask.textAlign = "center";
      mask.textBaseline = "alphabetic";
      mask.fillStyle = "#ffffff";
      mask.fillText("Foil", 0, 0);
    },
    { effect, light, size: 76 },
    "#000000",
    { x: 160, y: 96 },
  );
  painter(ctx);
}
Object.assign(window, { materialPairsReady: true });

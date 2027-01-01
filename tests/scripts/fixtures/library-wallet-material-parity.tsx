import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { MaterialPaint, paint } from "./legacy-rendering/MaterialPaint";
import { materialPaint } from "render-lattice/svg";
import { useLayoutEffect, useRef } from "react";
import { toMaterial, toSceneLighting } from "@pod/rendering/mishop-adapter/scene";
const useNew = Reflect.get(window, "renderLatticeMaterial") !== false;
function LibraryMaterial({
  id,
  effect,
  light,
  size,
  rotation,
}: Parameters<typeof MaterialPaint>[0]) {
  const host = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    if (!effect || !host.current) return;
    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    const style = materialPaint(
      defs,
      id,
      toMaterial(effect)!,
      toSceneLighting(light),
      size,
      rotation ?? 0,
    );
    host.current.replaceChildren(defs);
    const node = host.current.closest("svg")!.querySelector("text")!;
    node.setAttribute("fill", style.fill);
    node.setAttribute("filter", style.filter);
    node.setAttribute("opacity", String(style.opacity));
  }, [id, effect, light, size, rotation]);
  return <g ref={host} />;
}
const ActualMaterial = useNew ? LibraryMaterial : MaterialPaint;
import { createMaterialPainter } from "./legacy-rendering/material-webgl";
import { finishes, newMaterial, type Material } from "@pod/utils/artwork/material";

type Variant = {
  name: string;
  text: string;
  font?: string;
  size?: number;
  rotation?: number;
  stroke?: string;
  strokeWidth?: number;
  effect: Material;
  elevation?: number;
  power?: number;
  angle?: number;
};
const wallet = (
  finish: Material["finish"],
  text: string,
  color: string,
  texture = 18,
): Variant => ({
  name: "wallet-" + finish,
  text,
  effect: { finish, color, depth: 80, texture, intensity: 98, roughness: 20 },
});
const variants: Variant[] = [
  wallet("deboss", "A. LIN", "#764023"),
  wallet("gold", "LU", "#edb746", 4),
  wallet("silver", "M & J", "#c7d8ec", 4),
  wallet("laser", "NORTH", "#291108"),
  wallet("emboss", "No. 07", "#863a30"),
  ...finishes.map((finish) => ({
    name: "default-" + finish,
    text: "Grace",
    font: "Georgia",
    size: 68,
    rotation: 0,
    effect: newMaterial(finish),
  })),
  { ...wallet("deboss", "A. LIN", "#764023"), name: "deboss-grazing", elevation: 0 },
  { ...wallet("deboss", "A. LIN", "#764023"), name: "deboss-overhead", elevation: 90 },
  { ...wallet("gold", "LU", "#edb746", 4), name: "gold-grazing", elevation: 5 },
  { ...wallet("silver", "M & J", "#c7d8ec", 4), name: "silver-overhead", elevation: 90 },
  {
    ...wallet("emboss", "No. 07", "#863a30"),
    name: "emboss-deep",
    effect: { ...newMaterial("emboss"), depth: 100, intensity: 100, texture: 0, roughness: 0 },
  },
  {
    ...wallet("laser", "刻字", "#291108"),
    name: "engraved-CJK",
    font: "Arial",
    size: 84,
    rotation: 12,
    effect: { ...newMaterial("laser"), roughness: 85, texture: 65 },
  },
  {
    ...wallet("gold", "A. LIN", "#edb746", 4),
    name: "foil-outline",
    stroke: "#334466",
    strokeWidth: 3,
  },
  { ...wallet("deboss", "A. LIN", "#764023"), name: "deboss-small", size: 40, rotation: 0 },
  {
    ...wallet("emboss", "NO. 7", "#863a30"),
    name: "local-light-emboss",
    effect: {
      ...wallet("emboss", "NO. 7", "#863a30").effect,
      lighting: { angle: 105, elevation: 18, power: 62 },
    },
  },
  { ...wallet("silver", "LU", "#c7d8ec", 4), name: "low-power-foil", power: 10 },
];
const origin = { x: 248, y: 160 };
const light = (v: Variant) => ({
  angle: v.angle ?? 225,
  power: v.power ?? 72,
  elevation: v.elevation ?? 45,
});
const root = createRoot(document.querySelector("#fixture")!);
const bg = Reflect.get(window, "walletBackground");
flushSync(() =>
  root.render(
    <>
      {variants.map((v, i) => (
        <div
          data-wallet-pair={v.name}
          key={v.name}
          style={{
            display: "flex",
            width: 1000,
            height: 320,
            backgroundColor: "#956c48",
            backgroundImage: bg ? `url(${bg})` : undefined,
            backgroundRepeat: "repeat-x",
            backgroundSize: "500px 320px",
          }}
        >
          <svg width={500} height={320} viewBox="0 0 500 320" data-svg-material={i}>
            <defs>
              <ActualMaterial
                id={"wallet" + i}
                effect={v.effect}
                light={light(v)}
                size={v.size ?? 104}
                rotation={v.rotation ?? -7}
              />
            </defs>
            <g transform={`translate(${origin.x} ${origin.y}) rotate(${v.rotation ?? -7})`}>
              <text
                {...paint("wallet" + i, v.effect)}
                fontFamily={v.font ?? "Georgia"}
                fontSize={v.size ?? 104}
                textAnchor="middle"
                dominantBaseline="central"
                stroke={v.stroke}
                strokeWidth={v.strokeWidth}
                strokeLinejoin="round"
                strokeLinecap="round"
                paintOrder="stroke"
              >
                {v.text}
              </text>
            </g>
          </svg>
          <canvas width={500} height={320} data-canvas-material={i} />
        </div>
      ))}
    </>,
  ),
);
for (const [i, v] of variants.entries()) {
  const canvas = document.querySelector<HTMLCanvasElement>(`[data-canvas-material="${i}"]`)!;
  const font = `${v.size ?? 104}px '${v.font ?? "Georgia"}'`;
  const painter = createMaterialPainter(
    (mask) => {
      mask.translate(origin.x, origin.y);
      mask.rotate(((v.rotation ?? -7) * Math.PI) / 180);
      mask.font = font;
      mask.textAlign = "center";
      mask.textBaseline = "alphabetic";
      const m = mask.measureText(v.text);
      const baseline = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
      if (v.stroke && v.strokeWidth) {
        mask.strokeStyle = "#000000";
        mask.lineWidth = v.strokeWidth;
        mask.lineJoin = "round";
        mask.lineCap = "round";
        mask.strokeText(v.text, 0, baseline);
      }
      mask.fillStyle = "#ffffff";
      mask.fillText(v.text, 0, baseline);
    },
    { effect: v.effect, light: light(v), size: v.size ?? 104 },
    v.stroke ?? "#000000",
    origin,
  );
  painter(canvas.getContext("2d")!);
}
Object.assign(window, { walletReady: true });

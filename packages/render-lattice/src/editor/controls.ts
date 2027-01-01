import { controlVisual, controlTokens as t } from "./visual.js";
import { rotationIcon } from "./rotation.js";
import type { SceneDocument } from "../core/scene.js";
import { getSelectionControls } from "./geometry.js";
export interface ControlPaintOptions {
  zoom?: number;
  color?: string;
  handleFill?: string;
  showLabels?: boolean;
}
const NS = "http://www.w3.org/2000/svg";
function node<K extends keyof SVGElementTagNameMap>(
  name: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}
/** Native SVG controls; place in an independent overflow-visible overlay SVG
 * to expose handles beyond the clipped artwork. Never exported with content. */
export function drawSvgControls(
  root: SVGSVGElement,
  scene: SceneDocument,
  ids: readonly string[],
  options: ControlPaintOptions = {},
): SVGGElement {
  root.querySelector("[data-renderlattice-controls]")?.remove();
  const zoom = Math.max(0.001, options.zoom ?? 1),
    stroke = options.color ?? "var(--editor-selection,#00c4cc)",
    fill = options.handleFill ?? "var(--editor-handle-surface,white)";
  const group = node("g", { "data-renderlattice-controls": "", "pointer-events": "none" });
  root.append(group);
  const control = getSelectionControls(scene, ids, zoom);
  if (!control) return group;
  const { w, h, labels, knobs, axes, stem } = controlVisual(control, zoom);
  const local = node("g", {
    transform: `translate(${control.center.x} ${control.center.y}) rotate(${control.rotation}) scale(${1 / zoom})`,
  });
  group.append(local);
  local.append(
    node("rect", {
      x: -w + t.border / 2,
      y: -h + t.border / 2,
      width: Math.max(0, w * 2 - t.border),
      height: Math.max(0, h * 2 - t.border),
      stroke,
      "stroke-width": t.border,
      fill: "none",
    }),
    node("path", { d: axes, stroke, "stroke-dasharray": t.dash }),
    node("rect", { ...stem, fill: stroke }),
  );
  for (const { name, x, y, r } of knobs) {
    for (const [i, ink] of [fill, stroke, fill].entries())
      local.append(
        node("circle", {
          cx: x,
          cy: y,
          r: r + (2 - i) * t.ring,
          fill: ink,
          style: i ? "" : `filter:drop-shadow(0 ${t.drop}px ${t.blur / 2}px ${t.shadow})`,
        }),
      );
    if (name === "rotate")
      local.append(
        node("path", {
          d: rotationIcon,
          fill: "black",
          transform: `translate(${x - t.icon / 2} ${y - t.icon / 2}) scale(${t.icon / 24})`,
        }),
      );
  }
  if (options.showLabels !== false)
    for (const l of labels) {
      const label = node("text", {
        x: l.x,
        y: l.y + 4,
        style: "font:" + t.font + ";letter-spacing:0",
        fill: `var(${l.ink},${l.color})`,
        "text-anchor": "middle",
      });
      label.textContent = l.text;
      local.append(
        node("rect", {
          x: l.x - l.width / 2,
          y: l.y - l.height / 2,
          width: l.width,
          height: l.height,
          rx: l.height / 2,
          fill: `var(${l.bg},${l.background})`,
        }),
        label,
      );
    }
  return group;
}

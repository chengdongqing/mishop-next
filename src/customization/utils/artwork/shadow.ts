import type { IArtworkLayerTools } from "@pod/types/artwork";
import { lighting, lightGeometry, type Lighting, type ResolvedLighting } from "./material";

type Shadow = Pick<
  IArtworkLayerTools,
  "shadowFollowLight" | "shadowDistance" | "shadowLighting" | "shadowBlur" | "shadowColor"
>;
const DEFAULT_DISTANCE = 10;
function projectionDistance(value?: number) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(999, Math.max(0, value))
    : DEFAULT_DISTANCE;
}

export function shadowDistance(tools: Shadow) {
  return projectionDistance(tools.shadowDistance);
}

export type LocalShadowLighting = ResolvedLighting & { distance: number };
export function localShadowLighting(tools: Shadow): LocalShadowLighting {
  return {
    ...lighting(tools.shadowLighting),
    distance: projectionDistance(tools.shadowLighting?.distance),
  };
}

/** Detaching from the global light snapshots it once; subsequent switches
 * preserve the previously authored independent light. */
export function setShadowFollowLight(tools: Shadow, follow: boolean, light?: Lighting) {
  if (!!tools.shadowFollowLight === follow) return;
  tools.shadowLighting ??= follow
    ? localShadowLighting(tools)
    : { ...lighting(light), distance: shadowDistance(tools) };
  tools.shadowFollowLight = follow;
}

// Image filters wrap the transformed image in canvas coordinates.
// Text and calendar filters sit inside the rotation. Calendars already scale their parent.
export function shadowPaint(tools: Shadow, light: Lighting | undefined, rotation = 0, scale = 1) {
  const local = tools.shadowFollowLight ? undefined : localShadowLighting(tools);
  const source = local ?? lighting(light);
  const radians = ((source.angle - rotation) * Math.PI) / 180;
  const distance =
    (local?.distance ?? shadowDistance(tools)) * scale * lightGeometry(source).shadow;
  return {
    floodColor: tools.shadowColor,
    stdDeviation: (tools.shadowBlur ?? 0) * scale,
    dx: -Math.cos(radians) * distance,
    dy: -Math.sin(radians) * distance,
    floodOpacity: source.power / 100,
  };
}

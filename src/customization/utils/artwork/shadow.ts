import type { IArtworkLayerTools } from "@pod/types/artwork";
import { lighting, type Lighting } from "./material";

type Shadow = Pick<
  IArtworkLayerTools,
  "shadowFollowLight" | "shadowDistance" | "shadowBlur" | "shadowX" | "shadowY" | "shadowColor"
>;
export function shadowDistance(tools: Shadow) {
  const length = Math.hypot(tools.shadowX ?? 0, tools.shadowY ?? 0);
  const distance = tools.shadowDistance ?? (length || 10);
  return Number.isFinite(distance) ? Math.min(999, Math.max(0, distance)) : 10;
}

// Image filters wrap the transformed image in canvas coordinates.
// Text and calendar filters sit inside the rotation. Calendars already scale their parent.
export function shadowPaint(tools: Shadow, light: Lighting | undefined, rotation = 0, scale = 1) {
  const base = { floodColor: tools.shadowColor, stdDeviation: (tools.shadowBlur ?? 0) * scale };
  if (!tools.shadowFollowLight)
    return { ...base, dx: (tools.shadowX ?? 0) * scale, dy: (tools.shadowY ?? 0) * scale };
  const { angle, power } = lighting(light);
  const radians = ((angle - rotation) * Math.PI) / 180;
  const distance = shadowDistance(tools) * scale;
  return {
    ...base,
    dx: -Math.cos(radians) * distance,
    dy: -Math.sin(radians) * distance,
    floodOpacity: power / 100,
  };
}

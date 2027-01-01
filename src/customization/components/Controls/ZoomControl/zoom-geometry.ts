import type { Size } from "@pod/types/common";

export const MAX_ZOOM = 5;
export const INITIAL_MAX_ZOOM = 1.2;
export const ZOOM_STEPS = [5, 10, 25, 33, 50, 75, 100, 120, 150, 200, 250, 500] as const;

/** Fit both dimensions, including editing gutters, without producing invalid zoom. */
export function fitEditorZoom(
  artwork?: Size | null,
  viewport?: Size | null,
  maxZoom = MAX_ZOOM,
): number | undefined {
  if (
    !artwork ||
    !viewport ||
    ![artwork.width, artwork.height, viewport.width, viewport.height, maxZoom].every(
      (n) => Number.isFinite(n) && n > 0,
    )
  )
    return undefined;
  return Math.min(
    (viewport.width * 0.8) / artwork.width,
    (viewport.height * 0.8) / artwork.height,
    maxZoom,
  );
}

export function stepEditorZoom(zoom: number, direction: 1 | -1): number {
  const percent = zoom * 100;
  const epsilon = 1e-7;
  const step =
    direction > 0
      ? ZOOM_STEPS.find((value) => value > percent + epsilon)
      : [...ZOOM_STEPS].reverse().find((value) => value < percent - epsilon);
  return step === undefined ? zoom : step / 100;
}

/** A constant relative rate feels consistent regardless of artwork size. */
export function continuousEditorZoom(zoom: number, direction: 1 | -1, elapsedMs: number) {
  const min = ZOOM_STEPS[0] / 100;
  // Fit can legitimately go below 5%; don't jump upward on zoom-out.
  if ((direction < 0 && zoom <= min) || (direction > 0 && zoom >= MAX_ZOOM)) return zoom;
  const next = zoom * Math.pow(2, (direction * Math.min(50, Math.max(0, elapsedMs))) / 550);
  return direction > 0 ? Math.min(MAX_ZOOM, next) : Math.max(min, next);
}

/** One physical wheel/pinch distance has the same zoom factor whether
 * delivered as one packet or many fractional trackpad packets. */
export const WHEEL_ZOOM_DOUBLING_PIXELS = 550;
// Chromium reports native trackpad pinch as Ctrl+pixel wheel events, whose
// deltas are typically much smaller than a mechanical wheel notch. This is
// a gesture heuristic, not a hardware identification (Ctrl+pixel wheels
// intentionally get the same sensitivity).
export const PINCH_ZOOM_DOUBLING_PIXELS = 105;
export const MAX_WHEEL_ZOOM_FRAME_PIXELS = 100;
export const MAX_WHEEL_ZOOM_PENDING_PIXELS = 2400;

export function normalizedZoomWheelDelta(
  deltaX: number,
  deltaY: number,
  deltaMode: number,
  viewportHeight?: number,
  ctrlOnly = false,
) {
  if (
    !Number.isFinite(deltaX) ||
    !Number.isFinite(deltaY) ||
    deltaY === 0 ||
    Math.abs(deltaX) > Math.abs(deltaY) * 2
  )
    return 0;
  const pageSize =
    viewportHeight && Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 800;
  const units = deltaMode === 1 ? 16 : deltaMode === 2 ? pageSize : 1;
  const sensitivity =
    ctrlOnly && deltaMode === 0 ? WHEEL_ZOOM_DOUBLING_PIXELS / PINCH_ZOOM_DOUBLING_PIXELS : 1;
  const pixels = deltaY * units * sensitivity;
  return Math.max(-MAX_WHEEL_ZOOM_PENDING_PIXELS, Math.min(MAX_WHEEL_ZOOM_PENDING_PIXELS, pixels));
}

export function wheelEditorZoom(zoom: number, delta: number): number {
  if (!Number.isFinite(zoom) || zoom <= 0 || !Number.isFinite(delta) || delta === 0) return zoom;
  const min = ZOOM_STEPS[0] / 100;
  if ((delta > 0 && zoom <= min) || (delta < 0 && zoom >= MAX_ZOOM)) return zoom;
  const next = zoom * Math.pow(2, -delta / WHEEL_ZOOM_DOUBLING_PIXELS);
  // A legitimate very-large-design fit below 5% must zoom in from its
  // current position, rather than jumping to the first menu preset.
  return delta < 0 ? Math.min(MAX_ZOOM, next) : Math.max(min, next);
}

import type { Size } from "@pod/types/common";

/** New text defaults use logical design pixels, independent of screen zoom. */
export function defaultTextScale(size: Size): number {
  const shortest = Math.min(size.width, size.height);
  return Number.isFinite(shortest) && shortest > 0
    ? Math.max(0.05, Math.min(100, shortest / 1000))
    : 1;
}

/** A box resize scales the font limit proportionally when both dimensions grow;
 * widening alone still lets wrapped lines reflow without changing the limit.
 */
export function resizedTextLimit(fontSize: number, from: Size, to: Size): number {
  const factor = Math.min(to.width / from.width, to.height / from.height);
  return Number.isFinite(factor) && factor > 0
    ? Math.max(1, Math.min(9999, fontSize * factor))
    : fontSize;
}

/** Half-edge safety margin for actual glyphs in a logical-sized box. */
export function textFitInset(length: number): number {
  return Math.max(1, length * 0.002);
}

/** A wrapped line's shared inset for advance, ink overhang and stroke. */
export function wrappedTextInset(width: number, fontSize: number, strokeWidth = 0): number {
  return strokeWidth + Math.max(textFitInset(width), fontSize * 0.12);
}

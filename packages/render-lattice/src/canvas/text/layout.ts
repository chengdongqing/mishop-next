import { applyAffine } from "../../core/affine.js";
import type { TextLayer } from "../../core/scene.js";
import {
  fontString,
  ink,
  measureContext,
  sliceRuns,
  sourceRuns,
  style,
  weightGroups,
  type StyledRun,
} from "./metrics.js";
import { wrapMeasuredText } from "./wrap.js";
export interface TextLine {
  text: string;
  x: number;
  y: number;
  runs: StyledRun[];
}
export interface TextLayout {
  size: number;
  spacing: number;
  lines: TextLine[];
  direction: "ltr" | "rtl";
  align: CanvasTextAlign;
  bounds: { left: number; right: number; top: number; bottom: number };
  fits: boolean;
}

/** Layout is shared by fill, texture, neon and material masks. The actual
 * alphabetic ink union anchors the block, so descenders and unusual fonts
 * cannot introduce extra top padding or escape the paragraph frame. */
export function layoutText(
  layer: TextLayer,
  ctx: CanvasRenderingContext2D = measureContext(),
): TextLayout {
  const original = Math.max(0.5, layer.fontSize ?? Math.min(layer.height, 32));
  const align = layer.placement?.anchor ?? layer.align ?? "center",
    direction = layer.direction ?? "ltr",
    stroke = Math.max(0, layer.strokeWidth ?? 0),
    padding = Math.max(0, layer.paragraphInset ?? Math.max(0.5, stroke / 2 + 0.5)),
    verticalPadding = Math.max(0, layer.paragraphVerticalInset ?? Math.max(0.5, stroke / 2 + 0.5));
  const wraps = layer.wrap ?? layer.text.includes("\n"),
    sources = sourceRuns(layer);
  const x =
    align === "center" ? layer.width / 2 : align === "right" ? layer.width - padding : padding;
  if (layer.placement) {
    const { x, baseline } = layer.placement,
      spacing = layer.letterSpacing ?? 0;
    const groups = weightGroups(sources);
    const metrics = groups.map((group) => {
      style(ctx, fontString(layer, original, group.weight), "left", direction, spacing);
      return ink(ctx, group.text, original);
    });
    const total = metrics.reduce((n, m) => n + m.advance, 0),
      origin = x - (align === "center" ? total / 2 : align === "right" ? total : 0);
    const y =
      baseline === "font-center"
        ? (Math.max(0, ...metrics.map((m) => m.ascent)) -
            Math.max(0, ...metrics.map((m) => m.descent))) /
          2
        : baseline;
    let offset = origin,
      left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    for (const m of direction === "rtl" ? [...metrics].reverse() : metrics) {
      left = Math.min(left, offset + m.left);
      right = Math.max(right, offset + m.right);
      top = Math.min(top, y + m.top);
      bottom = Math.max(bottom, y + m.bottom);
      offset += m.advance;
    }
    const bounds = {
      left: Number.isFinite(left) ? left : origin,
      right: Number.isFinite(right) ? right : origin,
      top: Number.isFinite(top) ? top : y,
      bottom: Number.isFinite(bottom) ? bottom : y,
    };
    return {
      size: original,
      spacing,
      lines: [{ text: layer.text, x, y, runs: sources }],
      direction,
      align,
      bounds,
      fits: true,
    };
  }
  function at(size: number): TextLayout {
    const spacing = ((layer.letterSpacing ?? 0) * size) / original;
    const policy = layer.paragraphInsetPolicy;
    const inset = policy
      ? Math.min(padding, Math.max(policy.minimum, size * policy.fontRatio) + (policy.extra ?? 0))
      : padding;
    const lineAnchor =
      align === "center" ? layer.width / 2 : align === "right" ? layer.width - inset : inset;
    const font = fontString(layer, size);
    style(ctx, font, align, direction, spacing);
    const measure = (text: string) => {
      const m = ink(ctx, text, size);
      return Math.max(m.advance, m.right - m.left);
    };
    const strings =
      wraps && !layer.manualWrap
        ? wrapMeasuredText(layer.text, Math.max(1, layer.width - 2 * inset), measure)
        : layer.text.split("\n");
    const lineHeight = size * Math.max(0.1, layer.lineHeight ?? 1.2);
    let cursor = 0;
    const lines = strings.map((text, i) => {
      const start = layer.text.indexOf(text, cursor);
      const index = start >= 0 ? start : cursor;
      cursor = index + text.length;
      return { text, x, y: i * lineHeight, runs: sliceRuns(sources, index, cursor) };
    });
    let left = Infinity,
      right = -Infinity,
      top = 0,
      bottom = 0;
    const boxes: { left: number; top: number; right: number; bottom: number }[] = [];
    for (const line of lines) {
      const groups = weightGroups(
        line.runs.length
          ? line.runs
          : [{ text: line.text, fill: layer.fill ?? "#000", weight: layer.fontWeight ?? "normal" }],
      );
      const groupMetrics = groups.map((group) => {
        style(ctx, fontString(layer, size, group.weight), "left", direction, spacing);
        return ink(ctx, group.text, size);
      });
      const total = groupMetrics.reduce((n, m) => n + m.advance, 0);
      const order = direction === "rtl" ? [...groupMetrics].reverse() : groupMetrics;
      let runOffset = 0,
        minX = Infinity,
        maxX = -Infinity;
      for (const m of order) {
        minX = Math.min(minX, runOffset + m.left);
        maxX = Math.max(maxX, runOffset + m.right);
        runOffset += m.advance;
      }
      if (!Number.isFinite(minX)) {
        minX = 0;
        maxX = total;
      }
      const origin =
        layer.paragraphAnchor === "advance"
          ? lineAnchor - (align === "center" ? total / 2 : align === "right" ? total : 0)
          : align === "left"
            ? inset - minX
            : align === "right"
              ? layer.width - inset - maxX
              : (layer.width - (minX + maxX)) / 2;
      line.x = origin + (align === "center" ? total / 2 : align === "right" ? total : 0);
      let offset = origin,
        l = Infinity,
        r = -Infinity,
        t = 0,
        b = 0;
      for (const m of order) {
        left = Math.min(left, offset + m.left);
        right = Math.max(right, offset + m.right);
        top = Math.min(top, line.y + m.top);
        bottom = Math.max(bottom, line.y + m.bottom);
        l = Math.min(l, offset + m.left);
        r = Math.max(r, offset + m.right);
        t = Math.min(t, m.top);
        b = Math.max(b, m.bottom);
        offset += m.advance;
      }
      if (Number.isFinite(l))
        boxes.push({ left: l, right: r, top: line.y + t, bottom: line.y + b });
      if (!line.text) bottom = Math.max(bottom, line.y);
    }
    if (!Number.isFinite(left)) {
      left = x;
      right = x;
    }
    const block = bottom - top;
    const offset =
      layer.verticalAlign === "top"
        ? verticalPadding - top
        : layer.verticalAlign === "bottom"
          ? layer.height - verticalPadding - bottom
          : (layer.height - block) / 2 - top;
    const bounds = { left, right, top: top + offset, bottom: bottom + offset };
    let fits =
      bounds.left >= inset - 0.02 &&
      bounds.right <= layer.width - inset + 0.02 &&
      bounds.top >= verticalPadding - 0.02 &&
      bounds.bottom <= layer.height - verticalPadding + 0.02;
    if (layer.paragraphFitTransform || layer.paragraphFitInset !== undefined) {
      const pad = layer.paragraphFitInset ?? verticalPadding;
      fits = boxes.every((box) =>
        [box.left, box.right].every((x) =>
          [box.top + offset, box.bottom + offset].every((y) => {
            const p = layer.paragraphFitTransform
              ? applyAffine(layer.paragraphFitTransform, { x, y })
              : { x, y };
            return (
              p.x >= pad - 0.02 &&
              p.x <= layer.width - pad + 0.02 &&
              p.y >= pad - 0.02 &&
              p.y <= layer.height - pad + 0.02
            );
          }),
        ),
      );
    }
    return {
      size,
      spacing,
      lines: lines.map((line) => ({ ...line, y: line.y + offset })),
      direction,
      align,
      bounds,
      fits,
    };
  }
  let result = at(original);
  if (layer.autoFit !== false && !result.fits && original > 0.5) {
    let low = 0.5,
      high = original;
    result = at(low);
    for (let i = 0; i < 13; i++) {
      const mid = (low + high) / 2,
        candidate = at(mid);
      if (candidate.fits) {
        low = mid;
        result = candidate;
      } else high = mid;
    }
  }
  return result;
}

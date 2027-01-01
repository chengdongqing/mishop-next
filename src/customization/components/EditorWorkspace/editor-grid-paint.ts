/** Same screen-space paths, color and alpha for both independent renderers.
 * The SVG pattern clips the stroke at the tile edge, so Canvas must also
 * paint a tile, not a full-width stroke centered on every grid boundary. */
export const editorGrid = {
  color: "var(--editor-grid-color, #aaa)",
  fallback: "#aaa",
  lineWidth: 1,
  patterns: [
    { key: "minor", spacing: 25, opacity: 0.4, dash: [1, 2] },
    { key: "major", spacing: 100, opacity: 0.7, dash: [] },
  ],
} as const;

type CachedGrid = { key: string; patterns: CanvasPattern[] };
const cache = new WeakMap<CanvasRenderingContext2D, CachedGrid>();

/** Native Canvas patterns stay in display coordinates regardless of artwork
 * zoom. Offscreen tiles are cached per drawing context, theme and pixel ratio;
 * neither hidden SVG nor additional displayed canvases are needed. */
export function paintEditorGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  zoom = 1,
) {
  if (!(width > 0 && height > 0 && Number.isFinite(zoom) && zoom > 0)) return;
  ctx.save();
  try {
    ctx.scale(1 / zoom, 1 / zoom);
    const transform = ctx.getTransform();
    const ratioX = Math.hypot(transform.a, transform.b);
    const ratioY = Math.hypot(transform.c, transform.d);
    if (!(ratioX > 0 && ratioY > 0)) return;
    const color =
      getComputedStyle(ctx.canvas).getPropertyValue("--editor-grid-color").trim() ||
      editorGrid.fallback;
    // At high zoom the single main canvas intentionally caps its backing
    // pixels. A half-pixel tile edge would otherwise become a very faint
    // subpixel after the browser scales it back up to screen size. Preserve
    // the normal SVG appearance at full resolution; compensate gradually
    // only when the actual backing resolution is lower than screen density.
    const screenRatio = window.devicePixelRatio || 1;
    const shortfall = Math.max(1, screenRatio / Math.min(ratioX, ratioY));
    const capped = shortfall > 1.01;
    const lineBoost = capped ? Math.min(2.8, Math.sqrt(shortfall) * 1.22) : 1;
    const opacityBoost = capped ? Math.min(1.3, Math.max(1.12, shortfall ** 0.22)) : 1;
    const dimensions = editorGrid.patterns.map(({ spacing }) => ({
      w: Math.max(1, Math.round(spacing * ratioX)),
      h: Math.max(1, Math.round(spacing * ratioY)),
    }));
    const key = JSON.stringify([color, dimensions, lineBoost, opacityBoost]);
    let cached = cache.get(ctx);
    if (cached?.key !== key) {
      const patterns: CanvasPattern[] = [];
      for (const [index, spec] of editorGrid.patterns.entries()) {
        const { w, h } = dimensions[index];
        const tile = document.createElement("canvas");
        tile.width = w;
        tile.height = h;
        const t = tile.getContext("2d");
        if (!t) return;
        t.scale(w / spec.spacing, h / spec.spacing);
        t.strokeStyle = color;
        t.globalAlpha = Math.min(1, spec.opacity * opacityBoost);
        t.lineWidth = editorGrid.lineWidth * lineBoost;
        t.setLineDash([...spec.dash]);
        t.beginPath();
        t.moveTo(spec.spacing, 0);
        t.lineTo(0, 0);
        t.lineTo(0, spec.spacing);
        t.stroke();
        const pattern = ctx.createPattern(tile, "repeat");
        if (!pattern) return;
        pattern.setTransform(new DOMMatrix().scale(spec.spacing / w, spec.spacing / h));
        patterns.push(pattern);
      }
      cached = { key, patterns };
      cache.set(ctx, cached);
    }
    ctx.globalAlpha = 1;
    for (const pattern of cached.patterns) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, width * zoom, height * zoom);
    }
  } finally {
    ctx.restore();
  }
}

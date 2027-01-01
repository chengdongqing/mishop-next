/** Persistent IDs are part of saved artwork and buyer selections. Keep the
 * historical static, RGB breathing (18) and fill-flow (19) modes unchanged. */
export const spectrumId = 20;
export const spectrumName = "Neon Flow";
export const spectrumPeriod = 1800;
export const spectrumColors = ["#ff3177", "#9b43ff", "#2bbeff", "#37ff97", "#ffdf52", "#ff3177"];
export const spectrumGlows = [
  { radius: 8, opacity: 0.76 },
  { radius: 5.2, opacity: 0.59 },
  { radius: 2.56, opacity: 0.42 },
];

export function neonMode(id?: number) {
  return id === spectrumId ? "spectrum" : id === 19 ? "flow" : id === 18 ? "pulse" : "fixed";
}

/** Both renderers share the same local-space gradient track, direction and
 * cycle (milliseconds), including the deterministic zero-phase export. */
export function spectrumFrame(width: number, zoom: number, time: number) {
  const pad = 28 * zoom;
  const period = width + 2 * pad;
  const phase = (((time % spectrumPeriod) + spectrumPeriod) % spectrumPeriod) / spectrumPeriod;
  return { start: -pad - phase * period, period };
}

/** Effect names are stable English names, just like the existing swatches.
 * Normalize the spelling from the interrupted development build without
 * overwriting a merchant's custom display name. */
export function spectrumOptionName(item: { id: number; name?: string }) {
  return item.id === spectrumId && item.name === "Neon flow" ? spectrumName : (item.name ?? "");
}

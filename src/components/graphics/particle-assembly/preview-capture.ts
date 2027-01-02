/** Optional raster sampling of the currently selected vector artwork. The
 * visible model stays native SVG; only the one-shot particle effect samples it. */
type Capture = (mockupId: number) => Promise<Blob>;
let capture: Capture | undefined;
export function registerParticlePreviewCapture(next: Capture) {
  capture = next;
  return () => {
    if (capture === next) capture = undefined;
  };
}
export function captureParticlePreview(mockupId: number) {
  return capture?.(mockupId);
}

import createArtworkCanvas from "@pod/utils/artwork/createArtworkCanvas";
import type { IArtwork } from "@pod/types/artwork";
export async function renderPhotoMemory(artwork: IArtwork) {
  const canvas = await createArtworkCanvas({
    artwork,
    layers: artwork.templates[0].layers,
    formGroups: [],
    engine: "canvas",
    strictAssets: true,
  });
  if (!(canvas instanceof HTMLCanvasElement)) throw Error("Expected native capture surface");
  return canvas.toDataURL("image/png");
}
declare global {
  interface Window {
    renderPhotoMemory: typeof renderPhotoMemory;
  }
}
window.renderPhotoMemory = renderPhotoMemory;

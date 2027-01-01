import { typeCalendarLayers, width, height } from "./type-calendar-design";
import { describeNativeArtworkLayer } from "@pod/components/ArtworkCanvas/native-artwork-layer";

declare global {
  interface Window {
    renderTypeCalendar: () => Promise<string>;
  }
}
window.renderTypeCalendar = async () => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  document.body.append(canvas);
  const ctx = canvas.getContext("2d")!;
  for (const layer of typeCalendarLayers) {
    const scene = describeNativeArtworkLayer(layer, { layers: typeCalendarLayers });
    if (!scene) throw Error(`Missing native scene ${layer.title}`);
    const paint = await scene.prepare(new AbortController().signal);
    ctx.save();
    paint.draw(ctx, 0);
    ctx.restore();
    paint.dispose?.();
  }
  return canvas.toDataURL("image/png");
};

import { createCanvasRenderer } from "render-lattice/canvas";
import { MishopAssetProvider, projectCalendarCommands } from "@pod/rendering/mishop-adapter/scene";
import type { CalendarScene } from "./calendar-scene";
import type { LayerPaint } from "./paint";
export {
  describeCalendarScene,
  type CalendarScene,
  type CalendarSceneOptions,
} from "./calendar-scene";

/** Compatibility API maps business calendar commands to generic layers. */
export async function prepareCalendarPaint(
  scene: CalendarScene,
  loadImage?: (url: string) => Promise<HTMLImageElement>,
): Promise<LayerPaint> {
  const assets = new MishopAssetProvider(loadImage);
  const layer = await projectCalendarCommands(scene, assets);
  const renderer = createCanvasRenderer();
  try {
    const prepared = await renderer.prepareLayer(layer, {
      scene: {
        width: Math.max(1, layer.width),
        height: Math.max(1, layer.height),
        layers: [layer],
      },
      assets,
    });
    return {
      animated: prepared.animated,
      draw: prepared.draw,
      dispose() {
        prepared.dispose();
        renderer.dispose();
      },
    };
  } catch (e) {
    renderer.dispose();
    throw e;
  }
}

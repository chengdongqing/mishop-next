import type { IArtworkLayer } from "@pod/types/artwork";
import type { Size } from "@pod/types/common";
import { getUploadReposition, uploadRepositionToWorld } from "@pod/utils/artwork/imageLayerUtils";

/** Keep legacy draft fields synchronized; renderers resolve the crop directly
 * from the source so a stale copy cannot change the shared image appearance. */
export function handleSharedUploadReposition(
  layer: IArtworkLayer,
  sharedLayer: IArtworkLayer | undefined,
  _imageSize?: Size | null,
) {
  const local = sharedLayer && getUploadReposition(layer, sharedLayer);
  const rect = local && uploadRepositionToWorld(layer.tools, local);
  Object.assign(layer.tools, {
    __width: rect?.width,
    __height: rect?.height,
    __left: rect?.left,
    __top: rect?.top,
    __angle: rect?.angle,
  });
}

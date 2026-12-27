import { LayerType } from "@pod/enums/layer";
import { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { OriginX, OriginY, Size } from "@pod/types/common";
import { findMaxValue, generateId } from "@pod/utils/common";

export default abstract class AbstractLayer {
  protected readonly size: Size;

  constructor(
    artwork: IArtwork,
    private layers: IArtworkLayer[],
  ) {
    this.size = {
      width: artwork.width,
      height: artwork.high,
    };
  }

  protected createBasicLayer(
    title: string,
    type: LayerType,
    width: number,
    height: number,
    originX: OriginX = "left",
    originY: OriginY = "top",
  ): IArtworkLayer {
    const id = generateId();

    // 宽高超出画布时进行缩放
    if (type === LayerType.IMAGE) {
      if (width > this.size.width * 0.6) {
        const scale = (this.size.width / width) * 0.6;
        width *= scale;
        height *= scale;
      }
      if (height > this.size.height * 0.6) {
        const scale = (this.size.height / height) * 0.6;
        width *= scale;
        height *= scale;
      }
    }

    let top: number = 0,
      left: number = 0;
    if (originX === "left") {
      top = this.size.height / 2 - height / 2;
      left = this.size.width / 2 - width / 2;
    } else if (originX === "center") {
      top = this.size.height / 2;
      left = this.size.width / 2;
    }

    // 查询当前最大的z-index
    const maxLayerIndex = findMaxValue(this.layers, "index_layer") + 1;
    const maxPreviewIndex = findMaxValue(this.layers, "index_preview") + 1;

    return {
      id,
      layer_id: id,
      index_layer: maxLayerIndex,
      index_preview: maxPreviewIndex,
      pid: 0,
      type,
      title,
      selectable: true,
      visible: true,
      property: {},
      tools: {
        width,
        height,
        top,
        left,
        angle: 0,
        originX,
        originY,
      },
    };
  }
}

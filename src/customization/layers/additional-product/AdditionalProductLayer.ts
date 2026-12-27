import { LayerType } from "@pod/enums/layer";
import AbstractLayer from "../base/AbstractLayer";

export class AdditionalProductLayer extends AbstractLayer {
  create() {
    const layer = super.createBasicLayer("Additional Product", LayerType.PRODUCT, 0, 0);

    layer.property.base_product = {
      category: {},
    };

    return layer;
  }
}

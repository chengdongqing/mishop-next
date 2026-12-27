import { LayerType } from "@pod/enums/layer";
import AbstractLayer from "../base/AbstractLayer";

export class ColorLayer extends AbstractLayer {
  create() {
    const layer = super.createBasicLayer("Color Layer", LayerType.COLOR, 300, 300);

    Object.assign(layer.tools, {
      fill: "#ff0000",
    });
    Object.assign(layer.property, {
      base_color: {
        layerToggle: false,
        layerDefaultEnable: true,
        option: 0,
        colorOption: 2,
      },
    });

    return layer;
  }
}

import { LayerType } from "@pod/enums/layer";
import { measureText } from "@pod/utils/text";
import { defaultTextScale } from "@pod/utils/artwork/text-sizing";
import AbstractLayer from "../base/AbstractLayer";

export class TextLayer extends AbstractLayer {
  static DefaultText = "Default text";

  static getDefaultIndividuationText = () => ({
    layerToggleOn: false,
    layerDefaultEnable: true,
    option: 0,
    inputType: 1,
    inputParse: 1,
    textDataFormat: "MM/DD/YYYY",
    colorOption: 2,
  });

  create() {
    const fontSize = Math.max(1, Math.round(80 * defaultTextScale(this.size))),
      fontFamily = "Arial";
    const size = measureText(TextLayer.DefaultText, fontSize, fontFamily);

    const layer = super.createBasicLayer(
      "Text Layer",
      LayerType.TEXT,
      size.width,
      size.height,
      "center",
      "center",
    );

    Object.assign(layer.tools, {
      fontSize,
      fontFamily,
      fontType: 1,
      fontUrl: "",
      fill: "#000000",
      originX: "center",
      originY: "center",
      textAlign: "center",
      text: TextLayer.DefaultText,
    });

    Object.assign(layer.property, {
      base_text: {
        text: TextLayer.DefaultText,
        option: 1,
      },
      individuation_text: TextLayer.getDefaultIndividuationText(),
    });

    return layer;
  }
}

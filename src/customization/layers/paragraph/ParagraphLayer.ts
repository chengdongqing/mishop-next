import { LayerType } from "@pod/enums/layer";
import { measureText } from "@pod/utils/text";
import { defaultTextScale } from "@pod/utils/artwork/text-sizing";
import AbstractLayer from "../base/AbstractLayer";

export class ParagraphLayer extends AbstractLayer {
  static DefaultParagraph =
    "Lorem Ipsum is simply dummy text of the printing and typesetting industry.";

  static getDefaultIndividuationParagraph = () => ({
    layerToggleOn: false,
    layerDefaultEnable: true,
    option: 0,
    inputParse: 1,
    colorOption: 2,
  });

  create() {
    const scale = defaultTextScale(this.size);
    const fontSize = Math.max(1, Math.round(50 * scale)),
      fontFamily = "Arial",
      lineHeight = 1.5;
    const size = measureText(ParagraphLayer.DefaultParagraph, fontSize, fontFamily, {
      lineHeight,
      maxWidth: 700 * scale,
      whiteSpace: "pre-wrap",
    });
    const layer = super.createBasicLayer(
      "Paragraph Layer",
      LayerType.PARAGRAPH,
      size.width * 1.1,
      size.height,
    );

    Object.assign(layer.tools, {
      fontSize,
      fontSizeMode: "auto",
      fontFamily,
      fontType: 1,
      fontUrl: "",
      fill: "#000000",
      text: ParagraphLayer.DefaultParagraph,
      textAlign: "center",
      lineHeight,
    });

    Object.assign(layer.property, {
      base_paragraph: {
        text: ParagraphLayer.DefaultParagraph,
      },
      individuation_paragraph: ParagraphLayer.getDefaultIndividuationParagraph(),
    });

    return layer;
  }
}

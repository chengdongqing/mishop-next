import { spectrumId, spectrumName } from "./spectrum";
const RGB_Png = "/pod-assets/neon/rgb_color_changing.png";
import { LayerType } from "@pod/enums/layer";
import { BaseImageProps } from "@pod/features/(admin)/artwork-editor/layers/image-group";
import { autoFitFontSize, measureText } from "@pod/utils/text";
import { defaultTextScale } from "@pod/utils/artwork/text-sizing";
import AbstractLayer from "../base/AbstractLayer";

export class NeonLayer extends AbstractLayer {
  static DefaultConfig = {
    text: "Type Here",
    fontType: 1,
    fontSize: 80,
    fontFamily: "Arial",
    fontUrl: "",
    fill: "#ffffff",
    textAlign: "center",
    lineHeight: 1.5,
    strokeEnable: true,
    stroke: "#ffffff",
    strokeWidth: 10,
  };

  create() {
    const scale = defaultTextScale(this.size);
    const defaults = {
      ...NeonLayer.DefaultConfig,
      fontSizeMode: "auto" as const,
      fontSize: Math.max(1, Math.round(NeonLayer.DefaultConfig.fontSize * scale)),
      strokeWidth: NeonLayer.DefaultConfig.strokeWidth * scale,
    };

    // 测量大小
    const size = measureText(defaults.text, defaults.fontSize, defaults.fontFamily, {
      lineHeight: defaults.lineHeight,
      maxWidth: 700 * scale,
    });

    // 创建基础实例
    const layer = super.createBasicLayer(
      "Neon Layer",
      LayerType.NEON,
      size.width * 1.1,
      size.height,
    );

    // 保存特有属性
    Object.assign(layer.tools, defaults);

    Object.assign(layer.property, {
      neon: {
        text: NeonLayer.DefaultConfig.text,
        colors: Array.from(NeonLayer.Colors),
        colorCategory: 1,
      },
    });

    // 计算字体大小
    const { tools } = layer;
    tools.__fontSize = autoFitFontSize(defaults.text, {
      currentFontSize: tools.__fontSize,
      maxFontSize: tools.fontSize!,
      fontFamily: tools.fontFamily,
      lineHeight: tools.lineHeight,
      containerWidth: tools.width,
      containerHeight: tools.height,
      strokeWidth: tools.strokeEnable ? tools.strokeWidth : undefined,
    });

    return layer;
  }

  static Colors: BaseImageProps<number>[] = [
    { id: 1, color: "#ffffff", name: "Pure White" },
    { id: 2, color: "#d852f2", name: "Violet" },
    { id: 3, color: "#94fb23", name: "Lime Green" },
    { id: 4, color: "#6bbb14", name: "Lawn Green" },
    { id: 5, color: "#eb2d2d", name: "Blood Red" },
    { id: 6, color: "#79f7d9", name: "Aqua" },
    { id: 7, color: "#ff7e00", name: "Bright Orange" },
    { id: 8, color: "#f6be20", name: "Warm Honey" },
    { id: 9, color: "#076be2", name: "Ocean Blue" },
    { id: 10, color: "#ed25f8", name: "Fluro Pink" },
    { id: 11, color: "#efdf2a", name: "Fluro Yellow" },
    { id: 12, color: "#9013fe", name: "Deep Purple" },
    { id: 13, color: "#de2525", name: "Subtle Red" },
    { id: 14, color: "#f48f44", name: "Off Orange" },
    { id: 15, color: "#fbca04", name: "Light Orange" },
    { id: 16, color: "#fd0bac", name: "Flamingo Pink" },
    { id: 17, color: "#f6f29d", name: "Beach Sands" },
    {
      id: 18,
      thumb_image_url: RGB_Png,
      name: "RGB (Color Changing)",
    },
    { id: spectrumId, name: spectrumName, thumb_image_url: "/pod-assets/neon/spectrum.svg" },
  ];

  static AnimatedColors = "#ff6347;#1e90ff;#32cd32;#ffa500;#da70d6;#ff6347";
}

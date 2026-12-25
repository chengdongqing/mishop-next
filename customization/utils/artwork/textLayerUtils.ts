import { TextInputType } from "@pod/enums/layer";
import { isStrictIsoDate } from "@pod/contracts/text-date-formats";
import { IArtworkLayer, IArtworkLayerTools } from "@pod/types/artwork";
import { capitalizeWords } from "@pod/utils/text";
import dayjs from "dayjs";

/**
 * 判断文本内容是否符合日期格式
 */

/**
 * 获取文字大小写类型
 */
export function getTextTransform(type?: number) {
  switch (type) {
    case 2:
      return "lowercase";
    case 3:
      return "uppercase";
    case 4:
      return "capitalize";
    default:
      return undefined;
  }
}

/**
 * 文本转大小写
 *
 * @param text 文本内容
 * @param type 转换类型
 */
export function transformText(text: string, type?: number) {
  switch (type) {
    case 2:
      text = text.toString().toLowerCase();
      break;
    case 3:
      text = text.toString().toUpperCase();
      break;
    case 4:
      text = capitalizeWords(text);
  }

  return text;
}

/**
 * 处理图层文本内容
 */
export function getText(layer: IArtworkLayer) {
  const { tools, property } = layer;
  let text = (tools.text || "").toString().replace(" ", " ");

  // 判断是否开启了个性化
  if (
    (layer.type === "text" && property.individuation_text?.option !== 1) ||
    (layer.type === "paragraph" && property.individuation_paragraph?.option !== 1)
  ) {
    return text;
  }
  // 判断是否共享另一个图层
  if (!property.anotherLayer?.layer && property.base_text?.option === 2) {
    return text;
  }

  if (text && layer.type === "text") {
    const it = property.individuation_text;

    // 格式化日期
    if (it?.inputType === TextInputType.DATE && it.textDataFormat && isStrictIsoDate(text)) {
      const date = dayjs(text);

      if (date.isValid()) {
        text = date.format(it.textDataFormat);
      }
    }
  }

  const it = layer.type === "text" ? property.individuation_text : property.individuation_paragraph;

  // 处理大小写
  if (layer.type !== "text" || property.individuation_text?.inputType === 1) {
    // 是默认值不处理
    const defaultText =
      layer.type === "text" ? property.base_text?.text : property.base_paragraph?.text;

    if (text !== defaultText) {
      text = transformText(text, it?.inputParse);
    }
  }

  // 是否包含前后缀
  if (it?.presuffixAuto) {
    text = (it.frontText || "") + text + (it.suffixText || "");
  }

  return text;
}

/**
 * 获取文本横向对齐方式
 */
export function getTextAnchor(layer: IArtworkLayer) {
  const { textAlign } = layer.tools;

  if (
    layer.type === "text" ||
    // 段落从右到左显示时取反
    !layer.property.individuation_paragraph?.rightToLeft
  ) {
    switch (textAlign) {
      case "left":
        return "start";
      case "right":
        return "end";
    }
  } else {
    switch (textAlign) {
      case "left":
        return "end";
      case "right":
        return "start";
    }
  }

  return "middle";
}

/**
 * 获取文字间距
 */
export function getLetterSpacing(tools: IArtworkLayerTools, zoom: number = 1) {
  const fontSize = tools.fontSize;

  return tools.letterSpacing && fontSize
    ? ((tools.letterSpacing * fontSize) / 1000) * zoom
    : undefined;
}

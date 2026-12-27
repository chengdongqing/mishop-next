import { selectCurrentLayer, useEditorApi } from "@pod/contexts/artwork/ArtworkEditorContext";
import type { IArtworkLayer } from "@pod/types/artwork";
import { useCallback } from "react";
import { getLetterSpacing } from "@pod/utils/artwork/textLayerUtils";
import { fitWrappedTextInBox } from "@pod/utils/artwork/text-resize-layout";
import { measureText } from "@pod/utils/text";

/** Recalculate derived text geometry in the same document edit. */
export function recomputeTextLayout(currentLayer: IArtworkLayer) {
  const property = currentLayer.property;
  const tools = currentLayer.tools;

  // 获取最终的文本，可能会有前后缀
  let value = tools.text || " ";
  const it =
    currentLayer.type === "text" ? property.individuation_text : property.individuation_paragraph;
  if (it?.option === 1 && it?.presuffixAuto) {
    if (currentLayer.type !== "text" || property.base_text?.option === 1) {
      value = (it.frontText || "") + value + (it.suffixText || "");
    }
  }

  // 开启文本缩放后处理字体大小
  if (currentLayer.type === "text") {
    tools.textInkOffsetX = undefined;
    // 更新编辑框宽高
    const { width, height } = measureText(value, tools.fontSize!, tools.fontFamily!, {
      letterSpacing: getLetterSpacing(tools),
    });

    tools.width = width;
    tools.height = height;

    if (property.base_text?.scaleOn && property.base_text.fixedWidth) {
      if (property.base_text.fixedWidth < width) {
        tools.__fontSize = tools.fontSize! * (property.base_text.fixedWidth / width);
      } else {
        tools.__fontSize = tools.fontSize;
      }
    }
  } else if (currentLayer.type === "paragraph" || currentLayer.type === "neon") {
    tools.__fontSize = fitWrappedTextInBox(currentLayer);
  }
}

export function useTextChange() {
  const api = useEditorApi();
  return useCallback(() => {
    const state = api.getState();
    const layer = selectCurrentLayer(state);
    if (layer) state.actions.editLayer(layer.id, recomputeTextLayout, state.currentTemplateId);
  }, [api]);
}

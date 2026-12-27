import {
  useEditor,
  useEditorApi,
  useEditorActions,
  selectCurrentLayer,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { IEditorClipartReposition, IArtworkLayerTools } from "@pod/types/artwork";
import { BoundingRect } from "@pod/types/common";
import { IResourceCategory } from "@pod/types/resource";
import { loadImage } from "@pod/utils/file";
import { calculateCosSinValues } from "@pod/utils/geometry";
import { App } from "antd";

export type UseRepositionObject = {
  startReposition: (category: IResourceCategory, isGroup: boolean) => Promise<void>;
  finishReposition: () => void;
  saveReposition: (rect1?: BoundingRect | null) => void;
  handleOriginImageTransform: (angleDiff?: number | null) => void;
  reposition: IEditorClipartReposition | null;
};

/**
 * 重新定位相关逻辑
 */
export function useReposition(): UseRepositionObject {
  const api = useEditorApi();
  const reposition = useEditor((state) => state.reposition);
  const currentLayer = useEditor(selectCurrentLayer);
  const { setRect, setReposition, editLayer } = useEditorActions();
  const { notification } = App.useApp();
  const layer = currentLayer!;
  const tools = layer?.tools;

  /**
   * 开始定位
   */
  async function startReposition(category: IResourceCategory, isGroup: boolean) {
    if (!category.list.length) {
      notification.warning({
        message: "当前分组下没有剪贴画可定位",
      });
      return;
    }

    // 判断是否已有剪贴画正在重新定位
    if (reposition) {
      // 直接退出定位
      finishReposition();
    }

    const key = layer.id + "-" + category.id;
    const templateId = api.getState().currentTemplateId;
    const nextReposition = {
      key,
      layerId: layer.id,
      categoryId: category.id,
      isGroup,
      clipartUrl: category.list[0].image_url,
      zIndex: layer.index_layer,
    };
    setReposition(nextReposition);

    const rp = {
      ...(isGroup ? tools.grouped_reposition?.[category.id] : tools.clipart_reposition),
    } as Partial<BoundingRect>;
    // 没有定位过时，要获取剪贴画的原始宽高
    if (!rp.width) {
      try {
        const image = await loadImage(nextReposition.clipartUrl);
        const aspectRatio = image.height / image.width;
        rp.height = tools?.width * aspectRatio;
      } catch (e) {
        console.error("图片加载失败", e);
      }
    }

    if (
      api.getState().currentTemplateId !== templateId ||
      api.getState().reposition !== nextReposition
    )
      return;
    const rect1 = {
      angle: tools.angle + (rp.angle || 0),
      left: tools.left + (rp.left || 0),
      top: tools.top + (rp.top || 0),
      width: rp.width ?? tools.width,
      height: rp.height ?? tools.height,
      originX: layer.tools.originX,
      originY: layer.tools.originY,
    };
    setRect(rect1);

    // 按原始图片的宽高保存重新定位信息
    if (!rp.width) {
      saveReposition(rect1);
    }
  }

  /**
   * 结束定位
   */
  function finishReposition() {
    setReposition(null);
    setRect(null);
  }

  /**
   * 保存定位信息
   */
  function saveReposition(rect1: BoundingRect | null = null) {
    const state = api.getState();
    const reposition = state.reposition;
    const rect = rect1 || state.rect;
    const layer = selectCurrentLayer(state);
    if (!reposition || !rect || !layer || layer.id !== reposition.layerId) {
      return;
    }

    const { tools } = layer;
    const rp = {
      angle: rect.angle - tools.angle,
      top: rect.top - tools.top,
      left: rect.left - tools.left,
      width: rect.width,
      height: rect.height,
    };

    editLayer(
      layer.id,
      (draft) => {
        if (reposition.isGroup) {
          draft.tools.grouped_reposition ??= {};
          draft.tools.grouped_reposition[reposition.categoryId] = rp;
        } else {
          draft.tools.clipart_reposition = rp;
        }
      },
      state.currentTemplateId,
    );
  }

  /**
   * 在原图缩放、旋转后，重新计算下属剪贴画的位置
   * 要同时兼容鼠标调整和直接输入
   */
  function handleOriginImageTransform(angleDiff: number | null = null) {
    const state = api.getState();
    const rect = state.rect;
    const layer = selectCurrentLayer(state);
    if (!layer || (!rect && !angleDiff)) {
      return;
    }

    editLayer(
      layer.id,
      (draft) => adjustClipartReposition(draft.tools, rect, angleDiff),
      state.currentTemplateId,
    );
  }

  return {
    startReposition,
    finishReposition,
    saveReposition,
    handleOriginImageTransform,
    reposition,
  };
}

/** Apply existing clipart transform mathematics to an isolated draft. */
export function adjustClipartReposition(
  tools: IArtworkLayerTools,
  rect: BoundingRect | null,
  angleDiff: number | null = null,
) {
  // 剪贴画组的情况
  const gr = tools.grouped_reposition;
  if (gr) {
    for (const key in gr) {
      adjust(gr[key]);
    }
  }
  // 剪贴画的情况
  const r = tools.clipart_reposition;
  if (r) {
    adjust(r);
  }

  function adjust(r: BoundingRect) {
    if (rect) {
      const scale = rect.width / tools.width;
      // 处理缩放
      r.width *= scale;
      r.height *= scale;

      // 处理位置
      // 1.角度一致的情况
      if (rect.angle === tools.angle) {
        r.left *= scale;
        r.top *= scale;
      }
    }
    // 2.角度变化的情况
    const angle = rect ? rect.angle - tools.angle : angleDiff!;
    if (angle) {
      const { cosTheta, sinTheta } = calculateCosSinValues(angle);
      const left = r.left;
      const top = r.top;
      r.left = left * cosTheta - top * sinTheta;
      r.top = left * sinTheta + top * cosTheta;
    }
  }
}

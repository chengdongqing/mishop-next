import {
  selectCurrentLayer,
  selectLayers,
  useEditorActions,
  useEditorApi,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import {
  useKeyboardDelete,
  useKeyboardEscape,
  useKeyboardSelectAll,
} from "@pod/hooks/useKeyboardShortcuts";
import { IArtworkImage, IArtworkLayer } from "@pod/types/artwork";
import { findMaxValue, generateId } from "@pod/utils/common";
import { cloneDeep } from "lodash";
import { useMemo } from "react";
import { NavigateFunction, useLocation, useNavigate, useParams } from "@pod/routing/navigation";

type LayerRef = Pick<IArtworkLayer, "id">;
type EditorApi = ReturnType<typeof useEditorApi>;
type EditorActions = ReturnType<typeof useEditorActions>;

interface LayerManager {
  select(layer: LayerRef, isMultipleMode?: boolean): void;
  remove(layer: LayerRef): void;
  removeMany(layers: LayerRef[]): void;
  clone(layer: LayerRef): void;
  toggleVisible(layer: LayerRef): void;
  toggleLocked(layer: LayerRef): void;
  toDetailPage(layer: LayerRef): void;
  replaceImage(
    layer: LayerRef,
    image: IArtworkImage,
    onSuccess: () => void,
    onFailure: (error: string) => void,
    templateId?: number | null,
  ): void;
}

// This hook provides event handlers, not document subscriptions. Every
// handler resolves the layer from the latest store state, not a render-time
// object that may have been replaced by undo/redo or an async operation.
export default function useLayerManager(): LayerManager {
  const navigate = useNavigate();
  const api = useEditorApi();
  const actions = useEditorActions();
  return useMemo(() => new LayerManagerImpl(navigate, api, actions), [navigate, api, actions]);
}

/** Shared selection dismissal, including the URL-owned layer detail panel. */
function useLeaveLayerDetail() {
  const { layerId } = useParams();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  return () => {
    if (layerId)
      navigate(pathname.slice(0, pathname.lastIndexOf("/")) + search, {
        replace: true,
      });
  };
}

export function useClearLayerSelection() {
  const { setSelection } = useEditorActions();
  const leaveDetail = useLeaveLayerDetail();
  return () => {
    setSelection({ currentLayerId: null, temporaryLayerGroup: [] });
    leaveDetail();
  };
}

/** Install the editor's keyboard commands once, not once per canvas layer. */
export function useLayerKeyboardShortcuts() {
  const manager = useLayerManager();
  const api = useEditorApi();
  const { setSelection } = useEditorActions();
  const { layerId } = useParams();
  const leaveDetail = useLeaveLayerDetail();
  const clearSelection = useClearLayerSelection();

  useKeyboardDelete(() => {
    const state = api.getState();
    const current = selectCurrentLayer(state);
    if (current) {
      manager.remove(current);
      if (current.id === Number(layerId)) leaveDetail();
    } else if (state.temporaryLayerGroup.length) {
      manager.removeMany(state.temporaryLayerGroup.map((id) => ({ id })));
      setSelection({ temporaryLayerGroup: [] });
    }
  });
  useKeyboardSelectAll(() => {
    if (!layerId) {
      setSelection({
        currentLayerId: null,
        temporaryLayerGroup: selectLayers(api.getState())
          .filter((layer) => layer.selectable && layer.visible)
          .map((layer) => layer.id),
      });
    }
  });
  // Leaving a layer-specific route also leaves its detail panel.
  useKeyboardEscape(clearSelection);
}

class LayerManagerImpl implements LayerManager {
  constructor(
    private navigate: NavigateFunction,
    private api: EditorApi,
    private actions: EditorActions,
  ) {}

  select(ref: LayerRef, isMultipleMode?: boolean) {
    const state = this.api.getState();
    const layer = selectLayers(state).find((item) => item.id === ref.id);
    if (!layer) return;
    if (layer.id === state.currentLayerId) {
      this.actions.setSelection({ currentLayerId: null });
      return;
    }
    if (!layer.selectable || !layer.visible) return;

    if (!isMultipleMode) {
      this.actions.setSelection({
        currentLayerId: layer.id,
        temporaryLayerGroup: [],
      });
      return;
    }

    const ids = [...state.temporaryLayerGroup];
    if (!ids.length && state.currentLayerId) ids.push(state.currentLayerId);
    const wasSelected = ids.includes(layer.id);
    if (layer.type === "group") {
      selectLayers(state)
        .filter((item) => item.pid === layer.layer_id && item.visible && item.selectable)
        .forEach((item) => {
          const index = ids.indexOf(item.id);
          if (wasSelected && index !== -1) ids.splice(index, 1);
          else if (!wasSelected && index === -1) ids.push(item.id);
        });
    }
    const index = ids.indexOf(layer.id);
    if (index !== -1) ids.splice(index, 1);
    else ids.push(layer.id);
    this.actions.setSelection({
      currentLayerId: null,
      temporaryLayerGroup: ids,
    });
  }

  remove(layer: LayerRef) {
    this.removeMany([layer]);
  }

  removeMany(refs: LayerRef[]) {
    const ids = new Set(refs.map((item) => item.id));
    this.actions.editLayers((layers) => {
      const groups = new Set(
        layers
          .filter((item) => ids.has(item.id) && item.type === "group")
          .map((item) => item.layer_id),
      );
      for (let i = layers.length - 1; i >= 0; i--) {
        if (ids.has(layers[i].id) || groups.has(layers[i].pid)) layers.splice(i, 1);
      }
    });
  }

  clone(ref: LayerRef) {
    this.actions.editLayers((layers) => {
      const source = layers.find((item) => item.id === ref.id);
      if (!source) return;
      const executeClone = (layer: IArtworkLayer, pid = 0, parent?: IArtworkLayer) => {
        const cloned = cloneDeep(layer);
        let id = generateId();
        while (layers.some((item) => item.id === id || item.layer_id === id)) id = generateId();
        cloned.id = cloned.layer_id = id;
        cloned.pid = pid;
        cloned.title += " copy";
        if (pid !== 0) {
          cloned.index_preview = (parent?.index_preview ?? 0) + layer.index_preview;
          cloned.index_layer = (parent?.index_layer ?? 0) + layer.index_layer;
          layers.push(cloned);
        } else {
          cloned.index_preview = findMaxValue(layers, "index_preview") + 1;
          cloned.index_layer = findMaxValue(layers, "index_layer") + 1;
          layers.unshift(cloned);
        }
        if (layer.type === "group") {
          layers
            .filter((item) => item.pid === layer.layer_id)
            .forEach((child) => executeClone(child, cloned.layer_id, cloned));
        }
      };
      executeClone(source);
    });
  }

  toggleVisible(ref: LayerRef) {
    this.actions.editLayers((layers) => {
      const layer = layers.find((item) => item.id === ref.id);
      if (!layer) return;
      const visible = !layer.visible;
      layer.visible = visible;
      if (layer.type === "group") {
        layers
          .filter((item) => item.pid === layer.layer_id)
          .forEach((item) => {
            item.visible = visible;
          });
      }
    });
  }

  toggleLocked(ref: LayerRef) {
    const selected = this.api.getState().currentLayerId;
    let clearSelection = false;
    this.actions.editLayers((layers) => {
      const layer = layers.find((item) => item.id === ref.id);
      if (!layer) return;
      const selectable = !layer.selectable;
      const update = (item: IArtworkLayer) => {
        item.selectable = selectable;
        if (item.id === selected) clearSelection = true;
      };
      update(layer);
      if (layer.type === "group")
        layers.filter((item) => item.pid === layer.layer_id).forEach(update);
    });
    if (clearSelection) this.actions.setSelection({ currentLayerId: null });
  }

  toDetailPage(ref: LayerRef) {
    const state = this.api.getState();
    if (!selectLayers(state).some((item) => item.id === ref.id)) return;
    this.actions.setSelection({
      currentLayerId: ref.id,
      temporaryLayerGroup: [],
    });
    this.navigate(ref.id.toString());
  }

  replaceImage(
    ref: LayerRef,
    image: IArtworkImage,
    onSuccess: () => void,
    onFailure: (error: string) => void,
    templateId = this.api.getState().currentTemplateId,
  ) {
    const layer = this.api
      .getState()
      .artwork?.templates.find((template) => template.id === templateId)
      ?.layers.find((item) => item.id === ref.id);
    if (!layer) {
      onFailure("图层已不存在，请重新选择");
      return;
    }
    if (
      Math.abs(
        Number(image.height) / Number(image.width) - layer.tools.height / layer.tools.width,
      ) > 0.01
    ) {
      onFailure("选择的图片比例不一致，请重新选择");
    } else {
      this.actions.editLayer(
        layer.id,
        (draft) => {
          draft.url = image.image_url;
        },
        templateId,
      );
      onSuccess();
    }
  }
}

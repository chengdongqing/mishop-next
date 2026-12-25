import { ImagePicker, LazyContainer } from "@pod/components";
import {
  useEditor,
  useEditorActions,
  useEditorApi,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import useLayerManager from "@pod/hooks/artwork/useLayerManager";
import { reorderLayers } from "@pod/utils/artwork/normalizeArtwork";
import {
  closestCenter,
  defaultDropAnimation,
  DndContext,
  DragEndEvent,
  DragMoveEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  DropAnimation,
  MeasuringStrategy,
  Modifier,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMemoizedFn } from "ahooks";
import { App } from "antd";
import { cloneDeep } from "lodash";
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { LayerDragPreview, SortableLayer, type LayerRowActions } from "./layer-tree-node";
import type { TreeLayer } from "./types";
import useLayerTree from "./useLayerTree";
import { createTreeMetadataSelector } from "./layer-tree-selectors";
import { flattenTree, getChildCount, getProjection, removeChildrenOf } from "./utils";

const indentationWidth = 30;

export default function LayerTree() {
  const api = useEditorApi();
  const { editLayers, editLayer } = useEditorActions();
  const selectTreeMetadata = useMemo(createTreeMetadataSelector, []);
  const layers = useEditor(selectTreeMetadata);

  const [activeId, setActiveId] = useState<number | null>(null);
  const [overId, setOverId] = useState<number | null>(null);
  const [offsetLeft, setOffsetLeft] = useState(0);

  // Keep DnD's sortable IDs aligned with the same render of the immutable
  // document. A separate effect-populated tree stays stale for one commit
  // after undo/redo and can produce stale droppable measurements.
  const items = useLayerTree(layers);

  /**
   * 数据扁平化
   */
  const flattenedItems = useMemo(() => {
    const flattenedTree = flattenTree(items);
    const collapsedItems = flattenedTree.reduce<number[]>((acc, { id, layer, children }) => {
      return layer.collapsed && children.length ? [...acc, id] : acc;
    }, []);

    return removeChildrenOf(
      flattenedTree,
      activeId ? [activeId, ...collapsedItems] : collapsedItems,
    );
  }, [activeId, items]);

  /**
   * 当前拖拽的层级数据
   */
  const projected =
    activeId &&
    overId &&
    flattenedItems.some((item) => item.id === activeId) &&
    flattenedItems.some((item) => item.id === overId)
      ? getProjection(flattenedItems, activeId, overId, offsetLeft, indentationWidth)
      : null;

  /**
   * 参与排序的数据的id集合
   */
  const sortedIds = useMemo(() => flattenedItems.map(({ id }) => id), [flattenedItems]);
  /**
   * 当前排序的元素
   */
  const activeItem = useMemo(() => {
    return activeId ? flattenedItems.find(({ id }) => id === activeId) : null;
  }, [activeId, flattenedItems]);

  // 当前选中的图片图层
  const [activeImageLayer, setActiveImageLayer] = useState<{
    id: number;
    templateId: number | null;
  } | null>(null);
  // 图层管理器
  const layerManager = useLayerManager();
  const { notification } = App.useApp();

  // A single stable action bundle. Memoized rows receive only their own
  // immutable metadata, primitive tree metrics and this unchanged reference.
  // useMemoizedFn keeps handlers reading the latest manager/route/store.
  const rowSelect = useMemoizedFn((layer: TreeLayer, multiple: boolean) =>
    layerManager.select(layer, multiple),
  );
  const rowEdit = useMemoizedFn((layer: TreeLayer) => layerManager.toDetailPage(layer));
  const rowReplace = useMemoizedFn((layer: TreeLayer) =>
    setActiveImageLayer({ id: layer.id, templateId: api.getState().currentTemplateId }),
  );
  const rowMove = useMemoizedFn(moveWithinSiblings);
  const rowClone = useMemoizedFn((layer: TreeLayer) => layerManager.clone(layer));
  const rowRemove = useMemoizedFn((layer: TreeLayer) => layerManager.remove(layer));
  const rowLock = useMemoizedFn((layer: TreeLayer) => layerManager.toggleLocked(layer));
  const rowVisible = useMemoizedFn((layer: TreeLayer) => layerManager.toggleVisible(layer));
  const rowCollapse = useMemoizedFn(toggleCollapse);
  const rowActions = useMemo<LayerRowActions>(
    () => ({
      select: rowSelect,
      edit: rowEdit,
      replace: rowReplace,
      move: rowMove,
      clone: rowClone,
      remove: rowRemove,
      lock: rowLock,
      visible: rowVisible,
      collapse: rowCollapse,
    }),
    [
      rowSelect,
      rowEdit,
      rowReplace,
      rowMove,
      rowClone,
      rowRemove,
      rowLock,
      rowVisible,
      rowCollapse,
    ],
  );

  return (
    <>
      <DndContext
        measuring={measuring}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragMove={handleDragMove}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <SortableContext items={sortedIds} strategy={verticalListSortingStrategy}>
          {flattenedItems.map(({ id, layer, ...item }) => (
            <SortableLayer
              key={id}
              layer={layer}
              depth={id === activeId && projected ? projected.depth : item.depth}
              indentationWidth={indentationWidth}
              selectable={layer.selectable}
              visible={layer.visible}
              pid={layer.pid}
              childCount={item.isGroup ? getChildCount(items, id) : 0}
              collapsed={layer.collapsed}
              isGroup={!!item.isGroup}
              actions={rowActions}
            />
          ))}
          {createPortal(
            <DragOverlay
              zIndex={950}
              dropAnimation={dropAnimationConfig}
              modifiers={[adjustTranslate]}
            >
              {activeId && activeItem ? (
                <LayerDragPreview
                  layer={activeItem.layer}
                  depth={activeItem.depth}
                  visible={activeItem.layer.visible}
                  selectable={activeItem.layer.selectable}
                  childCount={getChildCount(items, activeId)}
                  indentationWidth={indentationWidth}
                />
              ) : null}
            </DragOverlay>,
            document.body,
          )}
        </SortableContext>
      </DndContext>

      <LazyContainer open={!!activeImageLayer}>
        <ImagePicker
          count={1}
          onCancel={useMemoizedFn(() => {
            setActiveImageLayer(null);
          })}
          onSelect={useMemoizedFn((images) => {
            if (!activeImageLayer || !images[0]) return;
            layerManager.replaceImage(
              activeImageLayer,
              images[0],
              () => {
                setActiveImageLayer(null);
              },
              (error) => {
                notification.warning({ message: error });
              },
              activeImageLayer.templateId,
            );
          })}
        />
      </LazyContainer>
    </>
  );

  function handleDragStart({ active: { id } }: DragStartEvent) {
    const activeId = id as number;
    setActiveId(activeId);
    setOverId(activeId);

    document.body.style.setProperty("cursor", "grabbing");
  }

  function handleDragMove({ delta }: DragMoveEvent) {
    setOffsetLeft(delta.x);
  }

  function handleDragOver({ over }: DragOverEvent) {
    setOverId((over?.id as number) ?? null);
  }

  function handleDragEnd({ active, over, delta }: DragEndEvent) {
    resetState();

    if (over) {
      const clonedItems = cloneDeep(flattenedItems);
      const overIndex = clonedItems.findIndex(({ id }) => id === over.id);
      const activeIndex = clonedItems.findIndex(({ id }) => id === active.id);
      if (activeIndex < 0 || overIndex < 0) return;
      // Use the final event rather than render-time projection state. A fast
      // pointer release can otherwise arrive before React commits onDragOver.
      const { depth, parentId } = getProjection(
        clonedItems,
        active.id,
        over.id,
        delta.x,
        indentationWidth,
      );
      const activeTreeItem = clonedItems[activeIndex];
      if (
        activeIndex === overIndex &&
        depth === activeTreeItem.depth &&
        parentId === activeTreeItem.parentId
      )
        return;

      clonedItems[activeIndex] = { ...activeTreeItem, depth, parentId };

      const sortedItems = arrayMove(clonedItems, activeIndex, overIndex);
      editLayers((draft) => {
        const layersById = new Map(draft.map((layer) => [layer.layer_id, layer]));
        sortedItems.forEach((item, index, arr) => {
          const layer = layersById.get(item.id);
          if (layer) {
            layer.index_layer = arr.length - index;
            if (layer.type !== "group") layer.pid = item.parentId || 0;
          }
        });
        reorderLayers(draft);
      });
    }
  }

  function handleDragCancel() {
    resetState();
  }

  function resetState() {
    setOverId(null);
    setActiveId(null);
    setOffsetLeft(0);

    document.body.style.removeProperty("cursor");
  }

  // Accessible deterministic reorder: move one sibling without changing groups.
  // A boundary key press is a true no-op (no history or preview update).
  function moveWithinSiblings(layer: TreeLayer, direction: -1 | 1) {
    editLayers((draft) => {
      const source = draft.find((item) => item.id === layer.id);
      if (!source) return;
      const siblings = draft
        .filter((item) => item.pid === source.pid)
        .sort((a, b) => b.index_layer - a.index_layer);
      const index = siblings.findIndex((item) => item.id === source.id);
      const target = siblings[index + direction];
      if (index < 0 || !target) return;
      const indexLayer = source.index_layer;
      source.index_layer = target.index_layer;
      target.index_layer = indexLayer;
      reorderLayers(draft);
    });
  }

  function toggleCollapse(layer: TreeLayer) {
    editLayer(layer.id, (draft) => {
      draft.collapsed = !draft.collapsed;
    });
  }
}

const measuring = {
  droppable: {
    strategy: MeasuringStrategy.Always,
  },
};

const dropAnimationConfig: DropAnimation = {
  keyframes({ transform }) {
    return [
      { opacity: 1, transform: CSS.Transform.toString(transform.initial) },
      {
        opacity: 0,
        transform: CSS.Transform.toString({
          ...transform.final,
          x: transform.final.x + 5,
          y: transform.final.y + 5,
        }),
      },
    ];
  },
  easing: "ease-out",
  sideEffects({ active }) {
    active.node.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: defaultDropAnimation.duration,
      easing: defaultDropAnimation.easing,
    });
  },
};

const adjustTranslate: Modifier = ({ transform }) => {
  return {
    ...transform,
    y: transform.y - 25,
  };
};

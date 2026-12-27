import { useEditorT } from "@/i18n/admin/editor-client";
import {
  useEditor,
  useEditorActions,
  useEditorApi,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { useTemplateSummaries } from "../template-bar/use-template-summaries";
import { useMemoizedFn } from "ahooks";
import { ImageLayerOption, LayerType } from "@pod/enums/layer";
import { IArtworkLayer } from "@pod/types/artwork";
import { DragHandleIcon } from "@/components/icons/customization/drag-handle";
import { DndContext, DragEndEvent } from "@dnd-kit/core";
import { restrictToVerticalAxis, restrictToWindowEdges } from "@dnd-kit/modifiers";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Form, Select } from "antd";
import { CSSProperties, useEffect, useState } from "react";
import { editorSideClasses as styles } from "../right-side/editor-side-classes";

export default function ReorderPanel() {
  const editorT = useEditorT();

  const templateId = useEditor((state) => state.currentTemplateId);
  const { setTemplate } = useEditorActions();
  const templates = useTemplateSummaries();

  return (
    <div className={styles.panel}>
      <div className={styles.remark}>{editorT("*排序后将会应用到所有关联的营销活动")}</div>

      {templates.length > 1 && (
        <Form layout="vertical">
          <Form.Item label={editorT("当前排序模板")} required>
            <Select size={"large"} value={templateId} onChange={setTemplate}>
              {templates.map((item) => (
                <Select.Option key={item.id} value={item.id}>
                  {item.name}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
        </Form>
      )}

      <SortableLayerList templateId={templateId} />
    </div>
  );
}

function SortableLayerList({ templateId }: { templateId: number | null }) {
  const editorT = useEditorT();
  const api = useEditorApi();
  const updateEvent$ = useEditor((state) => state.updateEvent$);
  const { editLayers } = useEditorActions();
  const [layers, setLayers] = useState<IArtworkLayer[]>([]);

  const syncLayers = useMemoizedFn(() => {
    const template = api.getState().artwork?.templates.find((item) => item.id === templateId);
    const list =
      template?.layers.filter(filterLayer).sort((a, b) => a.index_preview - b.index_preview) || [];
    setLayers(list);
  });

  useEffect(() => {
    syncLayers();
  }, [templateId, syncLayers]);
  updateEvent$.useSubscription(syncLayers);

  /** Form order is independent from the canvas order. */
  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    editLayers((draft) => {
      const visible = draft.filter(filterLayer).sort((a, b) => a.index_preview - b.index_preview);
      const fromIndex = visible.findIndex((item) => item.id === active.id);
      const toIndex = visible.findIndex((item) => item.id === over.id);
      if (fromIndex < 0 || toIndex < 0) return;
      arrayMove(visible, fromIndex, toIndex).forEach((item, index) => {
        item.index_preview = index + 1;
      });
    }, templateId);
    syncLayers();
  }

  function moveWithinForm(id: number, direction: -1 | 1) {
    let changed = false;
    editLayers((draft) => {
      const visible = draft.filter(filterLayer).sort((a, b) => a.index_preview - b.index_preview);
      const from = visible.findIndex((item) => item.id === id);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= visible.length) return;
      arrayMove(visible, from, to).forEach((item, index) => {
        item.index_preview = index + 1;
      });
      changed = true;
    }, templateId);
    if (changed) syncLayers();
  }

  if (!layers.length) {
    return <p className={styles.remark}>{editorT("暂无可预览的个性化选项。")}</p>;
  }

  return (
    <div className="flex-1 min-h-0 overflow-x-hidden overflow-y-auto p-1 space-y-2 [scrollbar-width:thin]">
      <DndContext
        onDragEnd={handleDragEnd}
        accessibility={{ container: document.body }}
        modifiers={[restrictToVerticalAxis, restrictToWindowEdges]}
      >
        <SortableContext items={layers} strategy={verticalListSortingStrategy}>
          {layers.map((layer, index) => (
            <SortableLayerItem
              key={layer.id}
              layer={layer}
              position={index + 1}
              onMove={(direction) => moveWithinForm(layer.id, direction)}
            />
          ))}
        </SortableContext>
      </DndContext>
    </div>
  );
}

const SortableLayerItem = function ({
  layer,
  position,
  onMove,
}: {
  layer: IArtworkLayer;
  position: number;
  onMove(direction: -1 | 1): void;
}) {
  const editorT = useEditorT();

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: layer.id,
  });
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    zIndex: isDragging ? 1 : 0,
    transition,
  };

  return (
    <div
      data-editor-sort-row
      data-dragging={isDragging || undefined}
      className="relative flex min-w-0 items-center gap-3 rounded-md border border-[var(--editor-border)] bg-[var(--editor-surface)] px-3 py-2 cursor-grab select-none focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      aria-label={editorT("调整表单顺序") + " " + (renderTitle(layer) || layer.title)}
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
      onKeyDown={(e) => {
        if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
          e.preventDefault();
          e.stopPropagation();
          onMove(e.key === "ArrowUp" ? -1 : 1);
        } else listeners?.onKeyDown?.(e);
      }}
    >
      <span
        data-editor-sort-position
        className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--editor-subtle)] text-[11px] tabular-nums text-[var(--editor-muted)]"
        aria-hidden="true"
      >
        {position}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-medium" title={layer.title}>
          {renderTitle(layer) || layer.title}
        </div>
        <div className="truncate text-[11px] text-[var(--editor-muted)]">
          {renderType(layer.type, editorT)} (layer-{layer.layer_id})
        </div>
      </div>
      <DragHandleIcon className="size-4 shrink-0 fill-current text-[var(--editor-muted)]" />
    </div>
  );
};

function renderTitle(layer: IArtworkLayer) {
  const { property } = layer;

  switch (layer.type) {
    case LayerType.IMAGE:
      switch (property.individuation_image?.option) {
        case ImageLayerOption.CLIPART:
          return property.clipart?.title;
        case ImageLayerOption.CLIPART_GROUP:
          return property.clipartGroup?.title;
        case ImageLayerOption.UPLOAD_PHOTO:
          return property.imageUpload?.title;
      }
      break;
    case LayerType.TEXT:
      return property.individuation_text?.title;
    case LayerType.PARAGRAPH:
      return property.individuation_paragraph?.title;
    case LayerType.OPTION:
      return property.base_option?.text;
    case LayerType.COLOR:
      return property.base_color?.title;
    case LayerType.CALENDAR:
      return property.calendar?.title;
  }
}

function renderType(type: LayerType, editorT: ReturnType<typeof useEditorT>): string {
  switch (type) {
    case LayerType.IMAGE:
      return editorT("图片");
    case LayerType.TEXT:
      return editorT("文本");
    case LayerType.PARAGRAPH:
      return editorT("段落");
    case LayerType.GROUP:
      return editorT("组");
    case LayerType.OPTION:
      return editorT("附加选项");
    case LayerType.PRODUCT:
      return editorT("附加商品");
    case LayerType.COLOR:
      return editorT("色板");
    case LayerType.MUSIC:
      return editorT("音乐");
    case LayerType.CALENDAR:
      return editorT("日历");
    case LayerType.NEON:
      return editorT("霓虹灯");
    default:
      return "";
  }
}

function filterLayer(layer: IArtworkLayer): boolean {
  const property = layer.property;

  switch (layer.type) {
    case LayerType.IMAGE:
      return (
        // 有开关
        property.individuation_image?.layerToggle ||
        // 剪贴画
        property.individuation_image?.option === ImageLayerOption.CLIPART ||
        // 剪贴画组
        property.individuation_image?.option === ImageLayerOption.CLIPART_GROUP ||
        // 上传图片
        property.individuation_image?.option === ImageLayerOption.UPLOAD_PHOTO ||
        // 地图
        property.individuation_image?.option === ImageLayerOption.MAP ||
        // 图片文本
        property.individuation_image?.option === ImageLayerOption.IMAGE_TEXT
      );
    case LayerType.TEXT:
      return (
        property.individuation_text?.layerToggleOn || property.individuation_text?.option === 1
      );
    case LayerType.PARAGRAPH:
      return (
        property.individuation_paragraph?.layerToggleOn ||
        property.individuation_paragraph?.option === 1
      );
    case LayerType.COLOR:
      return (
        // 开启开关
        property.base_color?.layerToggleOn ||
        // 开启个性化
        property.base_color?.option === 1
      );
    case LayerType.CALENDAR:
      return (
        // 开启个性化
        property.calendar?.personalization === 1
      );
    case LayerType.OPTION:
    case LayerType.PRODUCT:
    case LayerType.MUSIC:
    case LayerType.NEON:
      return true;
    default:
      return false;
  }
}

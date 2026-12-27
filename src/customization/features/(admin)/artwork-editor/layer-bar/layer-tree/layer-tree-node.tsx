import { useEditorT } from "@/i18n/admin/editor-client";
import { useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
import { LayerType } from "@pod/enums/layer";
import type { TreeLayer } from "./types";
import { isLayerSelected } from "./layer-tree-selectors";
import { BgColorsOutlined } from "@ant-design/icons";
import { AnimateLayoutChanges, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Row } from "antd";
import { editorChromeClasses as chrome } from "@pod/components/EditorWorkspace/editor-chrome-classes";
import { EditorLayerRow } from "@pod/components/EditorWorkspace/EditorLayerRow";
import classNames from "classnames";
import { CSSProperties, HTMLAttributes, memo, useMemo, useState } from "react";
import {
  AdditionalIcon,
  CalendarIcon,
  ImageIcon,
  LightIcon,
  MusicIcon,
  ParagraphIcon,
  TextIcon,
} from "@/components/icons/customization/layers";
import { ActionGroup, Collapse, Handle, LayerTitle, Lock, Visible } from "./components";
import styles from "./styles.module.css";

interface SortableLayerTreeNodeProps {
  layer: TreeLayer;
  depth?: number;
  childCount?: number;
  isActive?: boolean;
  selectable?: boolean;
  visible?: boolean;
  pid?: number;
  indentationWidth: number;
  clone?: boolean;
  collapsed?: boolean;
  onCollapse?: () => void;
  onEdit?: () => void;
  onClone?: () => void;
  onMove?: (direction: -1 | 1) => void;
  onReplace?: () => void;
  onRemove?: () => void;
  onSelect?: (isMultipleMode: boolean) => void;
  onLock?: () => void;
  onVisible?: () => void;
}

export interface LayerRowActions {
  select(layer: TreeLayer, multiple: boolean): void;
  edit(layer: TreeLayer): void;
  replace(layer: TreeLayer): void;
  move(layer: TreeLayer, direction: -1 | 1): void;
  clone(layer: TreeLayer): void;
  remove(layer: TreeLayer): void;
  lock(layer: TreeLayer): void;
  visible(layer: TreeLayer): void;
  collapse(layer: TreeLayer): void;
}
type BoundRowProps = Omit<
  SortableLayerTreeNodeProps,
  | "isActive"
  | "onSelect"
  | "onEdit"
  | "onReplace"
  | "onMove"
  | "onClone"
  | "onRemove"
  | "onLock"
  | "onVisible"
  | "onCollapse"
> & { actions: LayerRowActions; isGroup: boolean };

const animateLayoutChanges: AnimateLayoutChanges = ({ isSorting, wasDragging }) =>
  !(isSorting || wasDragging);

export const SortableLayer = memo(function SortableLayer({
  actions,
  isGroup,
  ...props
}: BoundRowProps) {
  const { layer } = props;
  // Each row subscribes independently to exactly one primitive. A selection
  // of B after A therefore invalidates A and B, not the DndContext or all rows.
  const isActive = useEditor((state) => isLayerSelected(state, layer.id));
  const callbacks = useMemo(
    () => ({
      onSelect: (multiple: boolean) => actions.select(layer, multiple),
      onEdit: () => actions.edit(layer),
      onReplace: () => actions.replace(layer),
      onMove: (direction: -1 | 1) => actions.move(layer, direction),
      onClone: () => actions.clone(layer),
      onRemove: () => actions.remove(layer),
      onLock: () => actions.lock(layer),
      onVisible: () => actions.visible(layer),
      onCollapse: isGroup ? () => actions.collapse(layer) : undefined,
    }),
    [actions, layer, isGroup],
  );
  const {
    attributes,
    isDragging,
    isSorting,
    listeners,
    setDraggableNodeRef,
    setDroppableNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
  } = useSortable({
    id: props.layer.layer_id,
    animateLayoutChanges,
  });
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  return (
    <Layer
      ref={setDraggableNodeRef}
      wrapperRef={setDroppableNodeRef}
      ghost={isDragging}
      disableInteraction={isSorting}
      style={style}
      handleProps={{
        ...attributes,
        ...listeners,
        ref: setActivatorNodeRef,
      }}
      {...props}
      isActive={isActive}
      {...callbacks}
    />
  );
});

// DragOverlay must not call useSortable again for the same layer ID. A second
// draggable/droppable registration would replace the active real row while
// computing collisions and can make a pointer reorder drop back on itself.
export function LayerDragPreview(props: SortableLayerTreeNodeProps) {
  return <Layer {...props} clone handleProps={{}} />;
}

type LayerTreeNodeProps = SortableLayerTreeNodeProps &
  Omit<HTMLAttributes<HTMLDivElement>, "id" | "onSelect"> & {
    ghost?: boolean;
    handleProps: React.ComponentProps<typeof Handle>;
    disableInteraction?: boolean;
    ref?: (node: HTMLDivElement) => void;
    wrapperRef?: (node: HTMLDivElement) => void;
  };

const Layer = (props: LayerTreeNodeProps) => {
  const editorT = useEditorT();

  const { layer, onCollapse } = props;
  const [isEditing, setIsEditing] = useState(false);

  return (
    <div
      ref={props.wrapperRef}
      aria-hidden={props.clone || undefined}
      inert={props.clone || undefined}
      className={classNames(
        styles.LayerTreeNode,
        "border-b border-[var(--editor-border)]",
        props.isActive && styles.active,
        (!props.selectable || isEditing) && styles.disabled,
        props.clone && styles.clone,
        props.ghost && styles.ghost,
        props.disableInteraction && "pointer-events-none",
      )}
      style={{
        paddingLeft: props.depth && !props.clone ? props.indentationWidth * props.depth : undefined,
      }}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget) e.stopPropagation();
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div ref={props.ref} style={props.style}>
        <EditorLayerRow data-selected={props.isActive || undefined} className={styles.layerItem}>
          {/* 展开/收起 */}
          {onCollapse && <Collapse collapsed={!!props.collapsed} onClick={onCollapse} />}
          {/* 拖拽排序 */}
          <Handle {...props.handleProps} />
          {/* 显示/隐藏 */}
          <Visible visible={props.visible} onClick={props.onVisible} />
          {/* 锁定/解锁 */}
          <Lock locked={!props.selectable} onClick={props.onLock} />
          <Row
            align={"middle"}
            className={classNames(
              chrome.layerBody,
              styles.layerBody,
              props.pid !== 0 && !props.isActive && "bg-[var(--editor-subtle)]",
              props.isActive && chrome.layerBodySelected,
            )}
            role={isEditing ? undefined : "button"}
            tabIndex={!isEditing && props.selectable ? 0 : undefined}
            aria-label={isEditing ? undefined : editorT("选择图层") + " " + layer.title}
            aria-pressed={isEditing ? undefined : !!props.isActive}
            aria-keyshortcuts={props.onMove ? "Alt+ArrowUp Alt+ArrowDown" : undefined}
            aria-disabled={!props.selectable || undefined}
            onKeyDown={(e) => {
              if (isEditing || !props.selectable) return;
              if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
                e.preventDefault();
                e.stopPropagation();
                props.onMove?.(e.key === "ArrowUp" ? -1 : 1);
                return;
              }
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                if (e.key === " " || !props.isActive) props.onSelect?.(e.metaKey || e.ctrlKey);
              }
              if (e.key === "F2") {
                e.preventDefault();
                e.stopPropagation();
                setIsEditing(true);
              }
            }}
            onClick={(e) => {
              if (props.selectable) props.onSelect?.(e.metaKey || e.ctrlKey);
            }}
          >
            {/* 类别标识 */}
            {!onCollapse && <span aria-hidden="true">{renderLayerIcon(layer.type)}</span>}
            {/* 图层标题 */}
            <LayerTitle layer={layer} isEditing={isEditing} onIsEditingChange={setIsEditing} />
          </Row>
          {/* 按钮组 */}
          <ActionGroup
            type={layer.type}
            onEdit={props.onEdit}
            onClone={props.onClone}
            onReplace={props.onReplace}
            onRemove={props.onRemove}
          />
          {/* 子级数量，组拖拽时显示 */}
          {props.clone && props.childCount ? (
            <span className="absolute! -top-[10px] -right-[10px] flex items-center justify-center size-[24px] rounded-full bg-[var(--editor-action)] text-[10px] font-semibold text-white">
              {props.childCount}
            </span>
          ) : null}
        </EditorLayerRow>

        {layer.type === "group" && props.childCount === 0 && !props.collapsed && !props.clone && (
          <div className="p-[10px] text-center text-[12px]">Empty group</div>
        )}
      </div>
    </div>
  );
};

function renderLayerIcon(type: LayerType) {
  switch (type) {
    case LayerType.IMAGE:
      return <ImageIcon />;
    case LayerType.TEXT:
      return <TextIcon />;
    case LayerType.PARAGRAPH:
      return <ParagraphIcon />;
    case LayerType.OPTION:
    case LayerType.PRODUCT:
      return <AdditionalIcon />;
    case LayerType.COLOR:
      return <BgColorsOutlined />;
    case LayerType.MUSIC:
      return <MusicIcon />;
    case LayerType.CALENDAR:
      return <CalendarIcon />;
    case LayerType.NEON:
      return <LightIcon />;
    default:
      return null;
  }
}

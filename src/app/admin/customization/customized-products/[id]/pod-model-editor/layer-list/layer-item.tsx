"use no memo";
import { useAdminT } from "@/i18n/admin/client";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { ICampaignLayer } from "@pod/types/campaign";
import { GatewayOutlined, PictureOutlined } from "@ant-design/icons";
import { EyeIcon, EyeSlashIcon, TrashIcon } from "@heroicons/react/24/outline";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { editorChromeClasses as chrome } from "@pod/components/EditorWorkspace/editor-chrome-classes";
import { EditorLayerRow } from "@pod/components/EditorWorkspace/EditorLayerRow";
import { EditorLayerTitle } from "@pod/components/EditorWorkspace/EditorLayerTitle";
import { useEditorT } from "@/i18n/admin/editor-client";
import classNames from "classnames";
import { CSSProperties, useState } from "react";
import styles from "./styles.module.css";

interface SortableLayerItemProps {
  layer: ICampaignLayer;
  isActive: boolean;
  onSelect: () => void;
  onRemove: () => void;
}

export default function SortableLayerItem(props: SortableLayerItemProps) {
  const { layer } = props;

  const [isEditing, setIsEditing] = useState(false);

  const { listeners, setNodeRef, transform, transition, active } = useSortable({
    id: layer.id,
    disabled: isEditing,
  });
  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    zIndex: layer.id === active?.id ? 1 : 0,
  };

  return (
    <LayerItem
      {...props}
      handleProps={{
        listeners,
        setNodeRef,
      }}
      style={style}
      isEditing={isEditing}
      setIsEditing={setIsEditing}
    />
  );
}

type LayerItemProps = SortableLayerItemProps & {
  style: CSSProperties;
  handleProps: Pick<ReturnType<typeof useSortable>, "listeners" | "setNodeRef">;
  isEditing: boolean;
  setIsEditing: (value: boolean) => void;
};

const LayerItem = (props: LayerItemProps) => {
  const t = useAdminT();
  const { layer, handleProps } = props;
  const { history } = useMockupEditorContext();

  return (
    <EditorLayerRow
      data-selected={props.isActive || undefined}
      className={classNames(styles.LayerItem, props.isActive && styles.active)}
      ref={handleProps.setNodeRef}
      style={props.style}
      wrap={false}
    >
      <button
        type="button"
        className={styles.btnIcon}
        title={t(layer.visible ? "binding.hide" : "binding.show")}
        aria-label={t(layer.visible ? "binding.hide" : "binding.show")}
        onClick={() => {
          history.edit(() => {
            layer.visible = !layer.visible;
          });
        }}
      >
        {layer.visible ? (
          <EyeIcon className="size-4 shrink-0" aria-hidden="true" />
        ) : (
          <EyeSlashIcon className="size-4 shrink-0" aria-hidden="true" />
        )}
      </button>
      <div
        className={classNames(
          chrome.layerBody,
          styles.layerBody,
          props.isActive && chrome.layerBodySelected,
        )}
        {...handleProps.listeners}
        onPointerDown={(e) => {
          props.onSelect();
          handleProps.listeners?.onPointerDown(e);
        }}
      >
        {layer.type === "image" ? <PictureOutlined /> : <GatewayOutlined />}
        <LayerTitle layer={layer} isEditing={props.isEditing} setIsEditing={props.setIsEditing} />
      </div>
      <div className={styles.layerAction}>
        <RemoveButton onRemove={props.onRemove} />
      </div>
    </EditorLayerRow>
  );
};

function RemoveButton({ onRemove }: { onRemove(): void }) {
  const t = useAdminT();
  return (
    <button
      type="button"
      className={styles.actionItem}
      title={t("binding.removeLayer")}
      aria-label={t("binding.removeLayer")}
      onClick={onRemove}
    >
      <TrashIcon className="size-4 shrink-0" aria-hidden="true" />
    </button>
  );
}

function LayerTitle({
  layer,
  isEditing,
  setIsEditing,
}: {
  layer: ICampaignLayer;
  isEditing: boolean;
  setIsEditing: (value: boolean) => void;
}) {
  const t = useEditorT();
  const { history } = useMockupEditorContext();
  return (
    <EditorLayerTitle
      title={layer.title}
      isEditing={isEditing}
      onIsEditingChange={setIsEditing}
      placeholder={t("名称")}
      className={classNames(styles.name, "text-ellipsis")}
      onRename={(title) => {
        history.edit(() => {
          layer.title = title.slice(0, 120);
        });
      }}
    />
  );
}

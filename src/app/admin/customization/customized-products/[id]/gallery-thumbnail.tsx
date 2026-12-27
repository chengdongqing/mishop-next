import { HolderOutlined, EditOutlined, CloseOutlined } from "@ant-design/icons";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Popconfirm } from "antd";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import NativeMockup from "@pod/features/native-product-preview/NativeMockup";
import type { NativeMockupComposition } from "@/modules/customization/native-mockup";
import { observeGalleryVisibility } from "./gallery-visibility";
import { useAdminT } from "@/i18n/admin/client";
import styles from "./composition-preview.module.css";
export default function GalleryThumbnail({
  id,
  url,
  composition,
  skuId,
  name,
  isActive,
  disabled,
  onSelect,
  onOpenEditor,
  onRemove,
  catalogCandidate = false,
}: {
  id: string;
  url: string;
  composition?: NativeMockupComposition;
  skuId: number;
  name: string;
  isActive: boolean;
  disabled: boolean;
  onSelect: () => void;
  onOpenEditor: () => void;
  onRemove?: () => void;
  catalogCandidate?: boolean;
}) {
  const t = useAdminT();
  const removeLabel = t(catalogCandidate ? "binding.removeCatalogImage" : "binding.removeMockup");
  const imageRef = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  const configured = Boolean(composition);
  useEffect(() => {
    if (!configured || !imageRef.current) return;
    return observeGalleryVisibility(imageRef.current, setVisible);
  }, [configured]);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, active } =
    useSortable({ id, disabled });
  const style: CSSProperties = {
    transition,
    transform: CSS.Translate.toString(transform),
    zIndex: id === active?.id ? 1 : 0,
  };
  return (
    <div style={style} ref={setNodeRef} className={styles.galleryItem}>
      <button
        ref={imageRef}
        type="button"
        aria-pressed={isActive}
        aria-label={name}
        onClick={onSelect}
      >
        {composition && visible ? (
          <div
            className={styles.galleryComposite}
            style={{ width: `min(100%, ${(100 * composition.width) / composition.height}%)` }}
          >
            <NativeMockup composition={composition} skuId={skuId} showCaption={false} thumbnail />
          </div>
        ) : (
          <img alt="" src={url} loading="lazy" />
        )}
      </button>
      <div className={styles.galleryControls} data-active={isActive}>
        <button
          type="button"
          className={styles.galleryDrag}
          title={t("binding.dragSort")}
          aria-label={t("binding.dragSort") + " " + name}
          disabled={disabled}
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
        >
          <HolderOutlined />
        </button>
        <button
          type="button"
          aria-label={t("binding.editMockup") + " " + name}
          title={t("binding.editMockup")}
          disabled={disabled}
          onClick={onOpenEditor}
        >
          <EditOutlined />
        </button>
        {onRemove && (
          <Popconfirm
            title={removeLabel}
            description={catalogCandidate ? t("binding.removeCatalogImageInfo") : undefined}
            onConfirm={onRemove}
          >
            <button type="button" aria-label={removeLabel + " " + name} disabled={disabled}>
              <CloseOutlined />
            </button>
          </Popconfirm>
        )}
      </div>
    </div>
  );
}

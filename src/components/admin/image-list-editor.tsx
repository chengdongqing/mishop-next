"use client";
import { FormInput } from "@/components/ui/form-fields";
import { useLayoutEffect, useRef, useState } from "react";
import MediaUpload from "./media-upload";
import ProductThumbnail from "@/app/admin/products/thumbnail";
import { Button as AdminButton, Tooltip } from "antd";
import { ArrowUpIcon, ArrowDownIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import AdminAntdProvider from "./antd-provider";
import { AdminSortableList, AdminSortableItem } from "./sortable-list";
import { useAdminT } from "@/i18n/admin/client";
import styles from "./image-list-editor.module.css";
export default function ImageListEditor({
  images,
  onChange,
  max = 30,
  detailActions = false,
  disabled = false,
}: {
  images: string[];
  onChange: (next: string[]) => void;
  max?: number;
  detailActions?: boolean;
  disabled?: boolean;
}) {
  const t = useAdminT();
  const [url, setUrl] = useState("");
  const latest = useRef({ images, onChange, disabled });
  useLayoutEffect(() => {
    latest.current = { images, onChange, disabled };
  });
  function update(next: string[]) {
    if (!disabled) onChange(next);
  }
  function add(src: string) {
    if (src.trim() && images.length < max) update([...images, src.trim()]);
  }
  function move(i: number, delta: number) {
    const next = [...images];
    [next[i], next[i + delta]] = [next[i + delta], next[i]];
    update(next);
  }
  const remove = (i: number) => update(images.filter((_, j) => j !== i));
  function addUrl() {
    add(url);
    setUrl("");
  }
  return (
    <div className={detailActions ? "space-y-3 @container" : "space-y-3"}>
      <AdminSortableList verticalOnly items={images} disabled={disabled} onChange={update}>
        {(ids) =>
          images.map((image, i) => (
            <AdminSortableItem
              translateOnly
              key={ids[i]}
              id={ids[i]}
              disabled={disabled}
              label={t("catalog.dragImage", { n: i + 1 })}
              className={
                detailActions
                  ? "flex flex-wrap items-center gap-3 rounded-md bg-[var(--admin-surface)] px-3 py-2"
                  : "flex items-center gap-3 rounded-md bg-neutral-50 px-3 py-2"
              }
            >
              {(handle) => (
                <>
                  {handle}
                  <ProductThumbnail src={image} />
                  <FormInput
                    data-variant-history-field=""
                    aria-label={
                      detailActions
                        ? t("catalog.detailImageAddress", { n: i + 1 })
                        : `图片 ${i + 1} 地址`
                    }
                    className="min-w-0 flex-1"
                    style={detailActions ? { marginTop: 0 } : undefined}
                    disabled={disabled}
                    value={image}
                    onChange={(event) => update(images.with(i, event.target.value))}
                  />
                  {detailActions ? (
                    <AdminAntdProvider>
                      <div className="flex shrink-0 items-center gap-2">
                        <AdminButton
                          htmlType="button"
                          aria-label={t("catalog.moveUp")}
                          title={t("catalog.moveUp")}
                          disabled={disabled || i === 0}
                          icon={
                            <ArrowUpIcon
                              className="size-4 pointer-events-none"
                              aria-hidden="true"
                            />
                          }
                          className="sr-only focus:not-sr-only cursor-pointer disabled:cursor-not-allowed"
                          onClick={() => move(i, -1)}
                        />
                        <AdminButton
                          htmlType="button"
                          aria-label={t("catalog.moveDown")}
                          title={t("catalog.moveDown")}
                          disabled={disabled || i === images.length - 1}
                          icon={
                            <ArrowDownIcon
                              className="size-4 pointer-events-none"
                              aria-hidden="true"
                            />
                          }
                          className="sr-only focus:not-sr-only cursor-pointer disabled:cursor-not-allowed"
                          onClick={() => move(i, 1)}
                        />
                        <AdminButton
                          htmlType="button"
                          type="text"
                          danger
                          disabled={disabled}
                          icon={
                            <TrashIcon className="size-4 pointer-events-none" aria-hidden="true" />
                          }
                          className="cursor-pointer disabled:cursor-not-allowed"
                          onClick={() => remove(i)}
                        >
                          {t("catalog.detailRemoveImage")}
                        </AdminButton>
                      </div>
                    </AdminAntdProvider>
                  ) : (
                    <>
                      <button
                        type="button"
                        aria-label="上移"
                        className="sr-only focus:not-sr-only"
                        disabled={disabled || i === 0}
                        onClick={() => move(i, -1)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        aria-label="下移"
                        className="sr-only focus:not-sr-only"
                        disabled={disabled || i === images.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        ↓
                      </button>
                      <AdminAntdProvider>
                        <Tooltip title={t("catalog.detailRemoveImage")} mouseEnterDelay={0.1}>
                          <AdminButton
                            htmlType="button"
                            type="text"
                            danger
                            aria-label={t("catalog.detailRemoveImage")}
                            disabled={disabled}
                            icon={
                              <TrashIcon
                                className="size-4 pointer-events-none"
                                aria-hidden="true"
                              />
                            }
                            className="shrink-0 cursor-pointer disabled:cursor-not-allowed"
                            onClick={() => remove(i)}
                          />
                        </Tooltip>
                      </AdminAntdProvider>
                    </>
                  )}
                </>
              )}
            </AdminSortableItem>
          ))
        }
      </AdminSortableList>
      {images.length < max && (
        <div
          className="flex items-center gap-2"
          data-detail-image-actions={detailActions || undefined}
        >
          <FormInput
            aria-label={t("catalog.detailNewImage")}
            value={url}
            disabled={disabled}
            className="min-w-0 flex-1"
            style={{ marginTop: 0, height: "var(--control-height-sm)", paddingBlock: 0 }}
            onChange={(event) => setUrl(event.target.value)}
            placeholder={t("catalog.detailPasteImage")}
          />
          <MediaUpload
            scope="product"
            multiple
            disabled={disabled}
            adminAction={{
              upload: t("catalog.detailUploadImage"),
              uploading: t("catalog.detailUploading"),
              hint: t("catalog.detailImageHint"),
              tooLarge: t("catalog.detailImageTooLarge"),
              failed: t("catalog.detailImageUploadFailed"),
            }}
            onUploadedMany={(urls) => {
              const current = latest.current;
              if (!current.disabled) current.onChange([...current.images, ...urls].slice(0, max));
            }}
          />
          <AdminAntdProvider>
            <Tooltip title={t("catalog.detailAddImage")} mouseEnterDelay={0.1}>
              <AdminButton
                htmlType="button"
                size="small"
                color="primary"
                variant="outlined"
                aria-label={t("catalog.detailAddImage")}
                icon={<PlusIcon className="size-4 pointer-events-none" aria-hidden="true" />}
                disabled={disabled || !url.trim()}
                className={`${styles.addAction} shrink-0 cursor-pointer disabled:cursor-not-allowed`}
                onClick={addUrl}
              />
            </Tooltip>
          </AdminAntdProvider>
        </div>
      )}
    </div>
  );
}

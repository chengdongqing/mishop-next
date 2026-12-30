"use client";

import { Select } from "antd";
import { memo, useCallback, useId, useState } from "react";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { FormInput } from "@/components/ui/form-fields";
import AdminAntdProvider from "@/components/admin/antd-provider";
import MediaUpload from "@/components/admin/media-upload";
import ImageListEditor from "@/components/admin/image-list-editor";
import { useAdminT } from "@/i18n/admin/client";
import { localizedAttributeName, localizedAttributeValue } from "@/modules/products/localization";
import type {
  ProductAttributeTranslations,
  VariantMedia,
  VariantMediaGroup,
} from "@/types/product";
import type { Locale } from "@/types/common";
import ProductThumbnail from "../thumbnail";

export default function VariantMediaEditor({
  axes,
  config,
  locale,
  translations,
  disabled,
  onAxisChange,
  onGroupChange,
}: {
  axes: string[];
  config: VariantMedia | null;
  locale: Locale;
  translations: ProductAttributeTranslations;
  disabled: boolean;
  onAxisChange: (axis: string | null) => void;
  onGroupChange: (
    value: string,
    patch: Partial<Pick<VariantMediaGroup, "pictureUrl" | "gallery">>,
  ) => void;
}) {
  const t = useAdminT();
  const id = useId();
  const [expanded, setExpanded] = useState<string>();
  const [visited, setVisited] = useState<Set<string>>(() => new Set());
  const axis = config?.axis;
  const groupKey = (value: string) => JSON.stringify([axis, value]);
  const toggle = useCallback((key: string) => {
    setExpanded((current) => (current === key ? undefined : key));
    setVisited((current) => (current.has(key) ? current : new Set([...current, key])));
  }, []);
  const options = [...new Set(axes.map((axis) => axis.trim()).filter(Boolean))];
  return (
    <section className="mb-5 min-w-0" aria-label={t("catalog.variantMediaTitle")}>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h3 className="font-semibold">{t("catalog.variantMediaTitle")}</h3>
        <AdminAntdProvider>
          <Select
            aria-label={t("catalog.variantMediaAxis")}
            disabled={disabled}
            className="min-w-[180px]"
            value={config?.axis ?? ""}
            onChange={(axis: string) => onAxisChange(axis || null)}
            options={[
              { value: "", label: t("catalog.variantMediaPerSku") },
              ...options.map((axis) => ({
                value: axis,
                label: t("catalog.variantMediaByAxis", {
                  name: localizedAttributeName(axis, translations, locale),
                }),
              })),
            ]}
          />
        </AdminAntdProvider>
      </div>
      {config && (
        <>
          <div
            className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3"
            data-variant-media-choices=""
          >
            {config.groups.map((group) => {
              const key = groupKey(group.value);
              return (
                <GroupChoice
                  key={key}
                  group={group}
                  label={localizedAttributeValue(config.axis, group.value, translations, locale)}
                  groupKey={key}
                  panelId={`${id}-group-${encodeURIComponent(key)}`}
                  open={expanded === key}
                  onToggle={toggle}
                />
              );
            })}
          </div>
          {config.groups.map((group) => {
            const key = groupKey(group.value);
            return (
              <GroupPanel
                key={key}
                group={group}
                label={localizedAttributeValue(config.axis, group.value, translations, locale)}
                panelId={`${id}-group-${encodeURIComponent(key)}`}
                open={expanded === key}
                visited={visited.has(key)}
                disabled={disabled}
                onGroupChange={onGroupChange}
              />
            );
          })}
        </>
      )}
    </section>
  );
}

const GroupChoice = memo(function GroupChoice({
  group,
  label,
  groupKey,
  panelId,
  open,
  onToggle,
}: {
  group: VariantMediaGroup;
  label: string;
  groupKey: string;
  panelId: string;
  open: boolean;
  onToggle: (key: string) => void;
}) {
  const t = useAdminT();
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={panelId}
      className={clsx(
        "flex min-w-0 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-start transition-colors duration-150",
        open
          ? "border-[var(--admin-border)] bg-[var(--admin-active)]"
          : "border-[var(--admin-border)] hover:bg-[var(--admin-hover)]",
      )}
      onClick={() => onToggle(groupKey)}
      data-variant-media-choice={group.value}
    >
      <ProductThumbnail src={group.pictureUrl} />
      <span className="min-w-0 flex-1">
        <span className="block font-medium wrap-anywhere">{label}</span>
        <span className="mt-0.5 block text-sm text-[var(--admin-muted)]">
          {t("catalog.galleryCount", { n: group.gallery.length })}
        </span>
      </span>
      <ChevronDownIcon
        aria-hidden="true"
        className={clsx("size-4 shrink-0 transition-transform", open && "rotate-180")}
      />
    </button>
  );
});
const GroupPanel = memo(function GroupPanel({
  group,
  label,
  panelId,
  open,
  visited,
  disabled,
  onGroupChange,
}: {
  group: VariantMediaGroup;
  label: string;
  panelId: string;
  open: boolean;
  visited: boolean;
  disabled: boolean;
  onGroupChange: (
    value: string,
    patch: Partial<Pick<VariantMediaGroup, "pictureUrl" | "gallery">>,
  ) => void;
}) {
  const t = useAdminT();
  // Keep previously opened controls alive so pending uploads and local URL
  // input drafts survive closing or opening another image group.
  return (
    <div
      id={panelId}
      hidden={!open}
      className="mt-3 rounded-lg border border-[var(--admin-border)] p-4"
      data-variant-media-group={group.value}
      aria-label={label}
    >
      {visited && (
        <>
          <h4 className="mb-3 font-semibold">{label}</h4>
          <div className="flex flex-wrap items-start gap-4 sm:flex-nowrap">
            <ProductThumbnail src={group.pictureUrl} />
            <div className="min-w-0 flex-1">
              <label>
                {t("catalog.variantImage")}
                <FormInput
                  data-variant-history-field=""
                  value={group.pictureUrl}
                  maxLength={200}
                  disabled={disabled}
                  placeholder={t("catalog.inheritImage")}
                  onChange={(event) =>
                    onGroupChange(group.value, { pictureUrl: event.target.value })
                  }
                />
              </label>
              <div className="mt-2">
                <MediaUpload
                  scope="product"
                  disabled={disabled}
                  onUploaded={(url) => onGroupChange(group.value, { pictureUrl: url })}
                />
              </div>
            </div>
          </div>
          <details className="mt-4">
            <summary className="cursor-pointer font-medium">
              {t("catalog.galleryCount", { n: group.gallery.length })}
            </summary>
            <div className="pt-3">
              <ImageListEditor
                disabled={disabled}
                images={group.gallery}
                onChange={(gallery) => onGroupChange(group.value, { gallery })}
              />
            </div>
          </details>
        </>
      )}
    </div>
  );
});

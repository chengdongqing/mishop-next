import { FormInput } from "@/components/ui/form-fields";
import RequiredMark, { LocalizedRequiredMark } from "@/components/admin/required-mark";
import { memo, useContext, useId } from "react";
import { useAdminT } from "@/i18n/admin/client";
import MediaUpload from "@/components/admin/media-upload";
import ImageListEditor from "@/components/admin/image-list-editor";
import ProductThumbnail from "../thumbnail";
import Checkbox from "@/components/ui/checkbox";
import { Button as AdminButton, Tooltip } from "antd";
import { TrashIcon } from "@heroicons/react/24/outline";
import AdminAntdProvider from "@/components/admin/antd-provider";
import styles from "./editor.module.css";
import LocalizedTextInput, {
  LocalizedEditingLanguageContext,
} from "@/components/admin/localized-text-input";
import {
  getLocalizedFieldTranslations,
  setLocalizedFieldTranslations,
  type LocalizedTextTranslations,
} from "@/i18n/localized-content";
import type { ProductNameTranslations, ProductAttributeTranslations } from "@/types/product";
import {
  attributeFieldTranslations,
  localizedAttributeName,
} from "@/modules/products/localization";
export type Row = {
  key: string;
  pictureUrl: string;
  gallery: string[];
  mediaOverride?: boolean;
  id?: number;
  name: string;
  translations?: ProductNameTranslations;
  values: string[];
  price: string;
  originalPrice: string;
  costPrice: string;
  stocks: string;
  limits: string;
};
function VariantRow({
  r,
  index,
  axes,
  attributeTranslations,
  sharedMediaLabel,
  updateAttribute,
  update,
  remove,
  removeDisabled = false,
  importing = false,
  structureEditable = true,
}: {
  r: Row;
  importing?: boolean;
  structureEditable?: boolean;
  index: number;
  axes: string[];
  attributeTranslations?: ProductAttributeTranslations;
  sharedMediaLabel?: string;
  updateAttribute: (
    key: string,
    axis: number,
    value: string,
    translations: LocalizedTextTranslations,
    next: string,
  ) => void;
  update: (key: string, patch: Partial<Row>) => void;
  remove: (key: string) => void;
  removeDisabled?: boolean;
}) {
  const t = useAdminT();
  const editLanguage = useContext(LocalizedEditingLanguageContext)?.locale ?? "zh-CN";
  const axisLabel = (axis: string, index: number) =>
    axis
      ? localizedAttributeName(axis, attributeTranslations, editLanguage)
      : t("catalog.attributeN", { n: index + 1 });
  return (
    <div
      role="group"
      aria-label={t("catalog.variantNumber", { n: index + 1 })}
      data-variant-card=""
    >
      <div className="mb-4 flex items-center justify-between">
        <strong>
          {index + 1} · {r.id ? "SKU " + r.id : t("catalog.newVariant")}
        </strong>
        {structureEditable && (
          <AdminAntdProvider>
            <Tooltip
              title={t(removeDisabled ? "catalog.errNeedVariants" : "catalog.removeRow")}
              mouseEnterDelay={0.1}
            >
              <AdminButton
                htmlType="button"
                type="text"
                danger
                disabled={removeDisabled}
                aria-label={t("catalog.removeRow")}
                className={"cursor-pointer disabled:cursor-not-allowed " + styles.variantAction}
                icon={<TrashIcon className="size-4 pointer-events-none" aria-hidden="true" />}
                onClick={() => remove(r.key)}
              />
            </Tooltip>
          </AdminAntdProvider>
        )}
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-3 sm:gap-4">
        {axes.map((a, i) => (
          <AttributeValueField
            key={i}
            rowKey={r.key}
            axis={i}
            label={axisLabel(a, i)}
            value={r.values[i] ?? ""}
            structureEditable={structureEditable}
            translations={attributeFieldTranslations(attributeTranslations, a, r.values[i])}
            onChange={updateAttribute}
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr]">
        <VariantNameField
          rowKey={r.key}
          value={r.name}
          translations={r.translations}
          structureEditable={structureEditable}
          update={update}
        />
        <VariantNumberField
          rowKey={r.key}
          field="price"
          value={r.price}
          label={t("catalog.salePrice")}
          required
          update={update}
        />
        <VariantNumberField
          rowKey={r.key}
          field="originalPrice"
          value={r.originalPrice}
          label={t("catalog.originalPrice")}
          update={update}
        />
        <VariantNumberField
          rowKey={r.key}
          field="costPrice"
          value={r.costPrice}
          label={t("catalog.costPrice")}
          readOnly={importing}
          update={update}
        />
        <VariantNumberField
          rowKey={r.key}
          field="stocks"
          value={r.stocks}
          label={t("catalog.availableStock")}
          required
          readOnly={importing}
          update={update}
        />
        <VariantNumberField
          rowKey={r.key}
          field="limits"
          value={r.limits}
          label={t("catalog.limit")}
          update={update}
        />
      </div>
      <VariantMediaFields
        rowKey={r.key}
        mediaOverride={r.mediaOverride}
        pictureUrl={r.pictureUrl}
        gallery={r.gallery}
        sharedMediaLabel={sharedMediaLabel}
        update={update}
      />
    </div>
  );
}

type UpdateRow = (key: string, patch: Partial<Row>) => void;
type AttributeValueProps = {
  rowKey: string;
  axis: number;
  label: string;
  value: string;
  structureEditable: boolean;
  translations: LocalizedTextTranslations;
  onChange: Parameters<typeof VariantRow>[0]["updateAttribute"];
};
const AttributeValueField = memo(
  function AttributeValueField({
    rowKey,
    axis,
    label,
    value,
    structureEditable,
    translations,
    onChange,
  }: AttributeValueProps) {
    return (
      <label>
        {label}
        <LocalizedRequiredMark />
        <LocalizedTextInput
          historyField
          label={label}
          required
          maxLength={32}
          translationMaxLength={150}
          value={value}
          baseReadOnly={!structureEditable}
          translations={translations}
          onChange={(next, localized) => onChange(rowKey, axis, value, localized, next)}
        />
      </label>
    );
  },
  (a, b) =>
    a.rowKey === b.rowKey &&
    a.axis === b.axis &&
    a.label === b.label &&
    a.value === b.value &&
    a.structureEditable === b.structureEditable &&
    a.onChange === b.onChange &&
    JSON.stringify(a.translations) === JSON.stringify(b.translations),
);

const VariantNameField = memo(function VariantNameField({
  rowKey,
  value,
  translations,
  structureEditable,
  update,
}: {
  rowKey: string;
  value: string;
  translations?: ProductNameTranslations;
  structureEditable: boolean;
  update: UpdateRow;
}) {
  const t = useAdminT();
  return (
    <label className="col-span-2 sm:col-span-1">
      {t("catalog.variantName")}
      <LocalizedRequiredMark />
      <LocalizedTextInput
        historyField
        label={t("catalog.variantName")}
        required
        maxLength={32}
        translationMaxLength={150}
        value={value}
        baseReadOnly={!structureEditable}
        translations={getLocalizedFieldTranslations(translations, "name")}
        onChange={(next, localized) =>
          update(rowKey, {
            name: structureEditable ? next : value,
            translations: setLocalizedFieldTranslations(translations, "name", localized),
          })
        }
      />
    </label>
  );
});

const VariantNumberField = memo(function VariantNumberField({
  rowKey,
  field,
  value,
  label,
  required,
  readOnly,
  update,
}: {
  rowKey: string;
  field: "price" | "originalPrice" | "costPrice" | "stocks" | "limits";
  value: string;
  label: string;
  required?: boolean;
  readOnly?: boolean;
  update: UpdateRow;
}) {
  const integer = field === "stocks" || field === "limits";
  return (
    <label>
      {label}
      {required && <RequiredMark />}
      <FormInput
        data-variant-history-field=""
        required={required}
        readOnly={readOnly}
        {...(integer
          ? { type: "number", min: field === "stocks" ? 0 : 1, step: 1, max: 2147483647 }
          : { inputMode: "decimal" as const })}
        value={value}
        onChange={(event) => update(rowKey, { [field]: event.target.value })}
      />
    </label>
  );
});
const VariantMediaFields = memo(function VariantMediaFields({
  rowKey,
  mediaOverride,
  pictureUrl,
  gallery,
  sharedMediaLabel,
  update,
}: {
  rowKey: string;
  mediaOverride?: boolean;
  pictureUrl: string;
  gallery: string[];
  sharedMediaLabel?: string;
  update: UpdateRow;
}) {
  const t = useAdminT();
  const imageId = useId();
  return (
    <>
      {sharedMediaLabel !== undefined && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <AdminAntdProvider>
            <Checkbox
              checked={!!mediaOverride}
              onChange={(mediaOverride) => update(rowKey, { mediaOverride })}
            >
              {t("catalog.variantMediaOverride")}
            </Checkbox>
          </AdminAntdProvider>
          {!mediaOverride && (
            <span className="text-sm text-[var(--admin-muted)]">
              {t("catalog.variantMediaInherited", { name: sharedMediaLabel })}
            </span>
          )}
        </div>
      )}
      {(sharedMediaLabel === undefined || mediaOverride) && (
        <>
          <div className="mt-4 flex items-start gap-4">
            <ProductThumbnail src={pictureUrl} />
            <div className="min-w-0 flex-1">
              <label htmlFor={imageId}>{t("catalog.variantImage")}</label>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-[12px] [&>div]:mt-[6px] [&>div>button]:box-border [&>div>button]:[font:inherit] [&>div>button]:h-[calc(1lh+20px)] [&>div>button]:whitespace-nowrap">
                <FormInput
                  data-variant-history-field=""
                  id={imageId}
                  value={pictureUrl}
                  maxLength={200}
                  placeholder={t("catalog.inheritImage")}
                  onChange={(e) => update(rowKey, { pictureUrl: e.target.value })}
                />
                <MediaUpload
                  scope="product"
                  onUploaded={(url) => update(rowKey, { pictureUrl: url })}
                />
              </div>
            </div>
          </div>
          <details className="mt-4">
            <summary className="cursor-pointer font-medium">
              {t("catalog.galleryCount", { n: gallery.length })}
            </summary>
            <div className="pt-3">
              <ImageListEditor
                images={gallery}
                onChange={(gallery) => update(rowKey, { gallery })}
              />
            </div>
          </details>
        </>
      )}
    </>
  );
});

type Props = Parameters<typeof VariantRow>[0];
/** Attribute translation storage is shared, but a row consumes only the
 * axis labels and its own attribute values. Compare those if the dictionary
 * changes instead of invalidating every SKU card. */
function sameRow(a: Props, b: Props) {
  if (
    a.r !== b.r ||
    a.index !== b.index ||
    a.axes !== b.axes ||
    a.importing !== b.importing ||
    a.structureEditable !== b.structureEditable ||
    a.sharedMediaLabel !== b.sharedMediaLabel ||
    a.update !== b.update ||
    a.updateAttribute !== b.updateAttribute ||
    a.removeDisabled !== b.removeDisabled ||
    a.remove !== b.remove
  )
    return false;
  if (a.attributeTranslations === b.attributeTranslations) return true;
  return a.axes.every((axis, i) => {
    const same = (value?: string) =>
      JSON.stringify(attributeFieldTranslations(a.attributeTranslations, axis, value)) ===
      JSON.stringify(attributeFieldTranslations(b.attributeTranslations, axis, value));
    return same() && same(a.r.values[i]);
  });
}
export default memo(VariantRow, sameRow);

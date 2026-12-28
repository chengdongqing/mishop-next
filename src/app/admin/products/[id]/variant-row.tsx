import { FormInput } from "@/components/ui/form-fields";
import { useId } from "react";
import { useAdminT } from "@/i18n/admin/client";
import MediaUpload from "@/components/admin/media-upload";
import ImageListEditor from "@/components/admin/image-list-editor";
import ProductThumbnail from "../thumbnail";
export type Row = {
  key: string;
  pictureUrl: string;
  gallery: string[];
  id?: number;
  name: string;
  values: string[];
  price: string;
  originalPrice: string;
  costPrice: string;
  stocks: string;
  limits: string;
};
export default function VariantRow({
  r,
  index,
  axes,
  update,
  remove,
  importing = false,
  structureEditable = true,
}: {
  r: Row;
  importing?: boolean;
  structureEditable?: boolean;
  index: number;
  axes: string[];
  update: (key: string, patch: Partial<Row>) => void;
  remove: () => void;
}) {
  const t = useAdminT();
  const imageId = useId();
  return (
    <div
      role="group"
      aria-label={t("catalog.variantNumber", { n: index + 1 })}
      className="border-t border-neutral-200 py-5"
    >
      <div className="mb-4 flex items-center justify-between">
        <strong>
          {index + 1} · {r.id ? "SKU " + r.id : t("catalog.newVariant")}
        </strong>
        {!r.id && structureEditable && (
          <button type="button" onClick={remove}>
            {t("catalog.removeRow")}
          </button>
        )}
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {axes.map((a, i) => (
          <label key={i}>
            {a || t("catalog.attributeN", { n: i + 1 })}
            <FormInput
              required
              maxLength={32}
              value={r.values[i] ?? ""}
              readOnly={!structureEditable}
              onChange={(e) => update(r.key, { values: r.values.with(i, e.target.value) })}
            />
          </label>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr]">
        <label>
          {t("catalog.variantName")}
          <FormInput
            required
            maxLength={32}
            value={r.name}
            readOnly={!structureEditable}
            onChange={(e) => update(r.key, { name: e.target.value })}
          />
        </label>
        <label>
          {t("catalog.salePrice")}
          <FormInput
            required
            inputMode="decimal"
            value={r.price}
            onChange={(e) => update(r.key, { price: e.target.value })}
          />
        </label>
        <label>
          {t("catalog.originalPrice")}
          <FormInput
            inputMode="decimal"
            value={r.originalPrice}
            onChange={(e) => update(r.key, { originalPrice: e.target.value })}
          />
        </label>
        <label>
          {t("catalog.privateCost")}
          <FormInput
            inputMode="decimal"
            readOnly={importing}
            value={r.costPrice}
            onChange={(e) => update(r.key, { costPrice: e.target.value })}
            placeholder={t("catalog.notMaintained")}
          />
        </label>
        <label>
          {t("catalog.availableStock")}
          <FormInput
            type="number"
            required
            min={0}
            step={1}
            max={2147483647}
            readOnly={importing}
            value={r.stocks}
            onChange={(e) => update(r.key, { stocks: e.target.value })}
          />
        </label>
        <label>
          {t("catalog.limit")}
          <FormInput
            type="number"
            min={1}
            step={1}
            max={2147483647}
            value={r.limits}
            onChange={(e) => update(r.key, { limits: e.target.value })}
          />
        </label>
      </div>
      <div className="mt-4 flex items-start gap-4">
        <ProductThumbnail src={r.pictureUrl} />
        <div className="min-w-0 flex-1">
          <label htmlFor={imageId}>{t("catalog.variantImage")}</label>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-[12px] [&>div]:mt-[6px] [&>div>button]:box-border [&>div>button]:[font:inherit] [&>div>button]:h-[calc(1lh+20px)] [&>div>button]:whitespace-nowrap">
            <FormInput
              id={imageId}
              value={r.pictureUrl}
              maxLength={200}
              placeholder={t("catalog.inheritImage")}
              onChange={(e) => update(r.key, { pictureUrl: e.target.value })}
            />
            <MediaUpload scope="product" onUploaded={(url) => update(r.key, { pictureUrl: url })} />
          </div>
        </div>
      </div>
      <details className="mt-4">
        <summary className="cursor-pointer font-medium">
          {t("catalog.galleryCount", { n: r.gallery.length })}
        </summary>
        <div className="pt-3">
          <ImageListEditor images={r.gallery} onChange={(gallery) => update(r.key, { gallery })} />
        </div>
      </details>
    </div>
  );
}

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
}: {
  r: Row;
  importing?: boolean;
  index: number;
  axes: string[];
  update: (key: string, patch: Partial<Row>) => void;
  remove: () => void;
}) {
  return (
    <div
      role="group"
      aria-label={`第 ${index + 1} 个规格`}
      className="border-t border-neutral-200 py-5"
    >
      <div className="mb-4 flex items-center justify-between">
        <strong>
          {index + 1} · {r.id ? "SKU " + r.id : "待新增"}
        </strong>
        {!r.id && (
          <button type="button" onClick={remove}>
            移除本行
          </button>
        )}
      </div>
      <div className="mb-4 grid grid-cols-4 gap-4">
        {axes.map((a, i) => (
          <label key={i}>
            {a || "属性 " + (i + 1)}
            <input
              required
              maxLength={32}
              readOnly={!!r.id}
              value={r.values[i] ?? ""}
              onChange={(e) => update(r.key, { values: r.values.with(i, e.target.value) })}
            />
          </label>
        ))}
      </div>
      <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr] gap-4">
        <label>
          规格简称
          <input
            required
            maxLength={32}
            value={r.name}
            onChange={(e) => update(r.key, { name: e.target.value })}
          />
        </label>
        <label>
          售价（元）
          <input
            required
            inputMode="decimal"
            value={r.price}
            onChange={(e) => update(r.key, { price: e.target.value })}
          />
        </label>
        <label>
          原价（可选）
          <input
            inputMode="decimal"
            value={r.originalPrice}
            onChange={(e) => update(r.key, { originalPrice: e.target.value })}
          />
        </label>
        <label>
          成本价（私有）
          <input
            inputMode="decimal"
            readOnly={importing}
            value={r.costPrice}
            onChange={(e) => update(r.key, { costPrice: e.target.value })}
            placeholder="未维护"
          />
        </label>
        <label>
          可售库存
          <input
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
          限购（可选）
          <input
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
        <label className="flex-1">
          规格主图
          <input
            value={r.pictureUrl}
            maxLength={200}
            placeholder="留空沿用商品主图"
            onChange={(e) => update(r.key, { pictureUrl: e.target.value })}
          />
        </label>
        <MediaUpload scope="product" onUploaded={(url) => update(r.key, { pictureUrl: url })} />
      </div>
      <details className="mt-4">
        <summary className="cursor-pointer font-medium">规格图片画廊（{r.gallery.length}）</summary>
        <div className="pt-3">
          <ImageListEditor images={r.gallery} onChange={(gallery) => update(r.key, { gallery })} />
        </div>
      </details>
    </div>
  );
}

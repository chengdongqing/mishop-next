"use client";
import type { PresentationSku } from "@/modules/customization/product-presentation-model";
import { useAdminT } from "@/i18n/admin/client";
import styles from "./composition-preview.module.css";
/** POD's variant option behavior: on an attribute change choose a real, existing
 * combination that preserves as many other current attributes as possible. */
export function findPreviewVariant(
  skus: PresentationSku[],
  current: PresentationSku | undefined,
  name: string,
  value: string,
) {
  const candidates = skus.filter((s) =>
    s.attributes?.some((a) => a.name === name && a.value === value),
  );
  if (!candidates.length) return undefined;
  const score = (sku: PresentationSku) =>
    sku.attributes?.filter(
      (a) =>
        a.name !== name &&
        current?.attributes?.some((v) => v.name === a.name && v.value === a.value),
    ).length ?? 0;
  return candidates.reduce((best, next) => (score(next) > score(best) ? next : best));
}
export default function SkuSelect({
  skus,
  sku,
  onChange,
}: {
  skus: PresentationSku[];
  sku?: PresentationSku;
  onChange: (id: number) => void;
}) {
  const t = useAdminT(),
    groups = new Map<string, Set<string>>();
  for (const row of skus)
    for (const a of row.attributes ?? []) {
      if (!groups.has(a.name)) groups.set(a.name, new Set());
      groups.get(a.name)?.add(a.value);
    }
  const complete =
    groups.size > 0 &&
    skus.every(
      (s) =>
        s.attributes?.length === groups.size &&
        [...groups.keys()].every((k) => s.attributes?.some((a) => a.name === k)),
    );
  return (
    <div id="composition-sku" role="group" aria-label={t("binding.previewSku")}>
      {complete ? (
        [...groups].map(([name, values]) => (
          <div className={styles.skuGroup} role="group" aria-label={name} key={name}>
            <strong>{name}</strong>
            <div className={styles.skuOptions}>
              {[...values].map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={
                    sku?.attributes?.some((a) => a.name === name && a.value === value) ?? false
                  }
                  onClick={() => {
                    const next = findPreviewVariant(skus, sku, name, value);
                    if (next) onChange(next.id);
                  }}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
        ))
      ) : (
        <div className={styles.skuGroup}>
          <strong>{t("binding.previewSku")}</strong>
          <div className={styles.skuOptions}>
            {skus.map((s) => (
              <button
                type="button"
                key={s.id}
                aria-pressed={s.id === sku?.id}
                onClick={() => onChange(s.id)}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

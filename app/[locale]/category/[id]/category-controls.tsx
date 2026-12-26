"use client";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { useShopT } from "@/i18n/shop/client";
import { localizeDefaultLayoutName } from "@/i18n/shop/default-layout";
import { ProductOrderBy } from "@/enums/product";
import type { SearchFacet } from "@/modules/products/read";
import type { SearchProduct } from "@/types/product";
import FilterBar from "@/app/(shop)/search/filter-bar";
import Sorter from "@/app/(shop)/search/sorter";
import ProductList from "@/app/(shop)/search/product-list";
import Checkbox from "@/components/ui/checkbox";
import Pagination from "@/components/ui/pagination";
import { usePublicHref } from "@/contexts/public-route-locale";
export default function CategoryControls({
  id,
  rootId,
  facets,
  products,
  total,
  size,
}: {
  id: number;
  rootId: number;
  facets: [SearchFacet[], SearchFacet[], SearchFacet[]];
  products: SearchProduct[];
  total: number;
  size: number;
}) {
  const t = useShopT(),
    locale = useLocale(),
    router = useRouter(),
    localize = usePublicHref();
  const [roots, children, labels] = facets;
  const categories = (items: SearchFacet[]) =>
    items.map((item) => ({
      ...item,
      name: localizeDefaultLayoutName("category", item.id, item.name, locale),
    }));
  const baseline = () => {
    const params = new URLSearchParams({ categoryId: String(rootId) });
    if (id !== rootId) params.set("subCategoryId", String(id));
    return params;
  };
  const go = (key: string, value: string | undefined) => {
    const params = baseline();
    if (value) params.set(key, value);
    else params.delete(key);
    if (key === "categoryId") params.delete("subCategoryId");
    router.push(localize("/search?" + params.toString()));
  };
  return (
    <>
      <div className="w-primary shop-panel my-3 px-5 py-3">
        <FilterBar
          label={t("shop.category")}
          options={categories(roots)}
          value={rootId}
          onChange={(id) =>
            id ? router.push(localize("/category/" + id)) : router.push(localize("/search"))
          }
        />
        {children.length > 0 && (
          <>
            <div className="w-full border-b-1 border-[var(--color-border)]" />
            <FilterBar
              label={t("shop.subcategory")}
              options={categories(children)}
              value={id === rootId ? undefined : id}
              onChange={(next) => router.push(localize("/category/" + (next ?? rootId)))}
            />
          </>
        )}
        {labels.length > 0 && (
          <>
            <div className="w-full border-b-1 border-[var(--color-border)]" />
            <FilterBar
              label={t("shop.tag")}
              options={labels}
              value={undefined}
              onChange={(id) => go("labelId", id ? String(id) : undefined)}
            />
          </>
        )}
      </div>
      <section className="bg-primary py-5">
        <div className="w-primary shop-panel flex flex-wrap items-center justify-between gap-4 px-4 py-3">
          <Sorter
            value={ProductOrderBy.NEWEST}
            onChange={(value) => go("orderBy", value === ProductOrderBy.NEWEST ? undefined : value)}
          />
          <Checkbox
            checked={false}
            onChange={(value) => go("onlyAvailable", value ? "1" : undefined)}
          >
            {t("shop.inStockOnly")}
          </Checkbox>
        </div>
      </section>
      <section className="bg-primary pb-[30]">
        <div className="w-primary">
          {products.length ? (
            <ProductList products={products} />
          ) : (
            <p className="shop-panel py-16 text-center">{t("shop.noProducts")}</p>
          )}
          {total > size && (
            <Pagination
              current={1}
              totalSize={total}
              pageSize={size}
              onChange={(page) => go("page", page === 1 ? undefined : String(page))}
            />
          )}
        </div>
      </section>
    </>
  );
}

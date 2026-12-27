"use client";
import { useLocale } from "next-intl";
import { localizeDefaultLayoutName } from "@/i18n/shop/default-layout";
import { useShopT } from "@/i18n/shop/client";

import { productQuery } from "@/modules/products/query";
import Checkbox from "@/components/ui/checkbox";

import { ProductOrderBy } from "@/enums/product";
import type { SearchFacet } from "@/modules/products/read";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Key, use } from "react";
import FilterBar from "./filter-bar";
import Sorter from "./sorter";

export default function FilterGroup({
  filtersPromise,
}: {
  filtersPromise: Promise<[SearchFacet[], SearchFacet[], SearchFacet[]]>;
}) {
  const t = useShopT(),
    locale = useLocale();
  const displayCategories = (items: SearchFacet[]) =>
    items.map((item) => ({
      ...item,
      name: localizeDefaultLayoutName("category", item.id, item.name, locale),
    }));
  const [categories, subCategories, labels] = use(filtersPromise);

  const pathname = usePathname();
  const { replace } = useRouter();
  const searchParams = useSearchParams();
  const {
    categoryId,
    subCategoryId,
    request: { labelId, orderBy, onlyAvailable, keyword },
  } = productQuery({
    q: searchParams.get("q") ?? undefined,
    categoryId: searchParams.get("categoryId") ?? undefined,
    subCategoryId: searchParams.get("subCategoryId") ?? undefined,
    labelId: searchParams.get("labelId") ?? undefined,
    orderBy: searchParams.get("orderBy") ?? undefined,
    onlyAvailable: searchParams.get("onlyAvailable") ?? undefined,
  });
  function handleSearch(field: string, value: Key | undefined) {
    const params = new URLSearchParams(searchParams);
    if (value) {
      params.set(field, value.toString());
    } else {
      params.delete(field);
    }

    if (field === "categoryId") {
      params.delete("subCategoryId");
    }
    if (field.toLowerCase().includes("category")) {
      params.delete("labelId");
    }

    params.delete("page");
    replace(`${pathname}?${params.toString()}`);
  }

  return (
    <>
      <div className={"w-primary shop-panel my-3 px-5 py-3"}>
        <FilterBar
          label={t("shop.category")}
          options={displayCategories(categories)}
          value={categoryId}
          onChange={(id) => handleSearch("categoryId", id)}
        />
        {subCategories.length > 0 && (
          <>
            <div className={"w-full border-b-1 border-[var(--color-border)]"} />
            <FilterBar
              label={t("shop.subcategory")}
              options={displayCategories(subCategories)}
              value={subCategoryId}
              onChange={(id) => handleSearch("subCategoryId", id)}
            />
          </>
        )}
        {labels.length > 0 && (
          <>
            <div className={"w-full border-b-1 border-[var(--color-border)]"} />
            <FilterBar
              label={t("shop.tag")}
              options={labels}
              value={labelId}
              onChange={(id) => handleSearch("labelId", id)}
            />
          </>
        )}
      </div>
      <div className={"bg-primary py-5"}>
        <div
          className={
            "w-primary shop-panel flex flex-wrap items-center justify-between gap-4 px-4 py-3"
          }
        >
          <Sorter
            hasKeyword={!!keyword}
            value={orderBy}
            onChange={(value) =>
              handleSearch(
                "orderBy",
                value === (keyword ? ProductOrderBy.RELEVANCE : ProductOrderBy.NEWEST)
                  ? undefined
                  : value,
              )
            }
          />
          <Checkbox
            checked={onlyAvailable}
            onChange={(value) => handleSearch("onlyAvailable", value ? 1 : 0)}
          >
            {t("shop.inStockOnly")}
          </Checkbox>
        </div>
      </div>
    </>
  );
}

"use client";
import { AdminQueryField } from "@/components/admin/search-icon";
import CategoryFilter from "./category-filter";
import { useAdminT } from "@/i18n/admin/client";

import { Suspense, useRef } from "react";
import { useRouter } from "next/navigation";
import Form from "next/form";
import type { CatalogFilter, CatalogSort, CatalogDirection } from "@/modules/admin/catalog";
import { catalogUrl } from "./query";

export default function CatalogSearchForm({
  filter,
  query,
  category,
  categories,
  sort = "newest",
  direction = "desc",
}: {
  filter: CatalogFilter;
  query: string;
  category?: number;
  categories?: Promise<{ id: number; name: string; parentId: number }[]>;
  sort?: CatalogSort;
  direction?: CatalogDirection;
}) {
  const t = useAdminT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  return (
    <Form
      action="/admin/products"
      scroll={false}
      className="flex w-full max-w-[440px] flex-wrap items-center gap-2"
    >
      {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
      {sort !== "newest" && (
        <>
          <input type="hidden" name="sort" value={sort} />
          <input type="hidden" name="dir" value={direction} />
        </>
      )}
      <Suspense
        fallback={
          <>
            <span className="inline-block h-10 max-w-full w-44 rounded-full bg-neutral-100 motion-safe:animate-pulse" />
            <input type="hidden" name="category" value={category ?? ""} />
          </>
        }
      >
        <CategoryFilter
          key={category ?? 0}
          categories={categories ?? []}
          category={category}
          label={t("catalog.productCategory")}
          placeholder={t("catalog.searchCategory")}
          onChange={(value) =>
            router.push(
              catalogUrl(1, {
                filter,
                query: input.current?.value.trim() ?? query,
                category: value,
                sort,
                direction,
              }),
              { scroll: false },
            )
          }
        />
      </Suspense>
      <AdminQueryField
        inputRef={input}
        query={query}
        placeholder={t("catalog.searchProduct")}
        maxLength={100}
      />
    </Form>
  );
}

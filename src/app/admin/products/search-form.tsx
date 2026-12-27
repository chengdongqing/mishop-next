"use client";
import { AdminQueryField, AdminQueryActions } from "@/components/admin/search-icon";
import CategoryFilter, { type CategoryFilterHandle } from "./category-filter";
import { useAdminT } from "@/i18n/admin/client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import Form from "next/form";
import type { CatalogFilter, CatalogSort, CatalogDirection } from "@/modules/admin/catalog";
import { catalogUrl } from "./query";

export default function CatalogSearchForm({
  filter,
  query,
  category,
  categories = [],
  sort = "newest",
  direction = "desc",
}: {
  filter: CatalogFilter;
  query: string;
  category?: number;
  categories?: { id: number; name: string; parentId: number }[];
  sort?: CatalogSort;
  direction?: CatalogDirection;
}) {
  const t = useAdminT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const categoryFilter = useRef<CategoryFilterHandle>(null);
  function reset() {
    categoryFilter.current?.clear();
    router.push("/admin/products", { scroll: false });
  }
  return (
    <Form action="/admin/products" scroll={false} className="flex flex-wrap items-center gap-3">
      {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
      {sort !== "newest" && (
        <>
          <input type="hidden" name="sort" value={sort} />
          <input type="hidden" name="dir" value={direction} />
        </>
      )}
      <CategoryFilter
        ref={categoryFilter}
        key={category ?? 0}
        categories={categories}
        category={category}
        label={t("catalog.productCategory")}
        placeholder={t("catalog.allCategories")}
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
      <AdminQueryField
        inputRef={input}
        query={query}
        placeholder={t("catalog.searchProduct")}
        maxLength={100}
      />
      <AdminQueryActions inputRef={input} onReset={reset} />
    </Form>
  );
}

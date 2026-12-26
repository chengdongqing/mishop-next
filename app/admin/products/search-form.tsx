"use client";
import { AdminNativeSearchField } from "@/components/admin/search-icon";
import CategoryFilter, { type CategoryFilterHandle } from "./category-filter";
import { useAdminT } from "@/i18n/admin/client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import Form from "next/form";
import Button from "@/components/ui/button";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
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
    if (input.current) {
      input.current.value = "";
      input.current.focus();
    }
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
      <AdminNativeSearchField
        submitLabel={t("common.search")}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-neutral-300 px-3 py-2.5 focus-within:border-[var(--color-focus)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-focus)]"
      >
        <MagnifyingGlassIcon className="size-5 shrink-0 text-neutral-500" aria-hidden="true" />
        <span className="sr-only">{t("catalog.searchProduct")}</span>
        <input
          ref={input}
          key={query}
          name="q"
          defaultValue={query}
          maxLength={100}
          autoComplete="off"
          placeholder={t("catalog.searchProduct")}
          className="min-w-0 flex-1 bg-transparent outline-none"
        />
      </AdminNativeSearchField>
      <Button
        type="submit"
        className="admin-search-external-submit w-auto rounded-lg px-5 font-semibold"
      >
        {t("common.search")}
      </Button>
      <Button type="button" outlined gray className="w-auto rounded-lg px-4" onClick={reset}>
        {t("common.reset")}
      </Button>
    </Form>
  );
}

"use client";
import { useShopT } from "@/i18n/shop/client";

import { RoutePagination } from "@/components/ui/pagination";
import type { SearchPage } from "@/modules/products/read";
import { DocumentMagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { usePathname, useSearchParams } from "next/navigation";
import { use } from "react";
import ProductList from "./product-list";

export default function SearchResult({ searchPromise }: { searchPromise: Promise<SearchPage> }) {
  const t = useShopT();
  const { page, size, total, pages, data: products, searchDegraded } = use(searchPromise);

  const searchParams = useSearchParams();
  const pathname = usePathname();

  const degradedNotice = searchDegraded ? (
    <p
      role="status"
      className="shop-panel mb-3 px-4 py-3 text-sm text-[var(--color-text-secondary)]"
    >
      {t("shop.searchDegraded")}
    </p>
  ) : null;
  const pagination =
    pages > 1 || (total > 0 && page > 1) ? (
      <RoutePagination
        current={page}
        pageSize={size}
        total={total}
        href={pathname + "?" + searchParams.toString()}
        replace
        scroll
        explicitFirst
      />
    ) : null;
  if (!products.length) {
    return (
      <>
        {degradedNotice}
        <div
          className={
            "shop-panel flex flex-col items-center py-[10vh] text-center text-base text-[var(--color-text-secondary)]"
          }
        >
          <DocumentMagnifyingGlassIcon className={"mb-5 w-16"} />
          {t("shop.noProducts")}
        </div>
        {pagination}
      </>
    );
  }

  return (
    <>
      {degradedNotice}
      <ProductList products={products} fromKeywordSearch={!!searchParams.get("q")?.trim()} />
      {pagination}
    </>
  );
}

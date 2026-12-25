"use client";
import { useShopT } from "@/i18n/shop/client";

import Pagination from "@/components/ui/pagination";
import type { SearchPage } from "@/modules/products/read";
import { DocumentMagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { use } from "react";
import ProductList from "./product-list";

export default function SearchResult({ searchPromise }: { searchPromise: Promise<SearchPage> }) {
  const t = useShopT();
  const { page, size, total, pages, data: products, searchDegraded } = use(searchPromise);

  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  function switchPage(page: number) {
    const params = new URLSearchParams(searchParams);
    params.set("page", page.toString());
    router.replace(`${pathname}?${params.toString()}`);
  }

  const degradedNotice = searchDegraded ? (
    <p
      role="status"
      className="shop-panel mb-3 px-4 py-3 text-sm text-[var(--color-text-secondary)]"
    >
      {t("shop.searchDegraded")}
    </p>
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
      </>
    );
  }

  return (
    <>
      {degradedNotice}
      <ProductList products={products} />
      {pages > 1 && (
        <Pagination current={page} pageSize={size} totalSize={total} onChange={switchPage} />
      )}
    </>
  );
}

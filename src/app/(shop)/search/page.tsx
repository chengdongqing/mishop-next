import { siteTitle } from "@/modules/storefront/seo";
import { getLocale } from "next-intl/server";
import { parseLocale } from "@/i18n/locales";
import { getShopT } from "@/i18n/shop/server";
import Breadcrumb from "@/components/ui/breadcrumb";
import ShopSkeleton from "@/components/ui/shop-skeleton";
import RecommendProducts from "@/components/ui/recommend-products";

import type { Query } from "@/lib/query";
import { productQuery } from "@/modules/products/query";
import { findSearchFacets, searchProducts } from "@/modules/products/read";
import type { Metadata } from "next";
import { Suspense } from "react";
import FilterGroup from "./filter-group";
import SearchResult from "./search-result";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShopT();
  const title = t("shop.allResults") + " · " + (await siteTitle(t("shop.store")));
  return { title, description: title, keywords: [t("shop.store"), t("shop.searchProducts")] };
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<Query> }) {
  const { categoryId, request: parsed } = productQuery(await searchParams);
  const request = { ...parsed, locale: parseLocale(await getLocale()) };
  const filtersPromise = findSearchFacets(request, categoryId);
  const searchPromise = searchProducts(request);
  const searchKey = JSON.stringify(request);
  const t = await getShopT();
  return (
    <>
      <Breadcrumb value={t("shop.allResults")} split={">"} />
      <Suspense fallback={<ShopSkeleton variant="filters" />}>
        <FilterGroup filtersPromise={filtersPromise} />
      </Suspense>
      <section className={"bg-primary pb-[30]"}>
        <div className={"w-primary"}>
          <Suspense
            key={searchKey}
            fallback={<ShopSkeleton variant="search-results" contentOnly />}
          >
            <SearchResult searchPromise={searchPromise} />
            <div className={"h-20"} />
            <RecommendProducts type="carousel" categoryId={request.categoryId || undefined} />
          </Suspense>
        </div>
      </section>
    </>
  );
}

import Breadcrumb from "@/components/ui/breadcrumb";
import Loading from "@/components/ui/loading";
import RecommendProducts from "@/components/ui/recommend-products";

import type { Query } from "@/lib/query";
import { productQuery } from "@/modules/products/query";
import { findProductCategories, findProductLabels, searchProducts } from "@/modules/products/read";
import type { Metadata } from "next";
import { Suspense } from "react";
import FilterGroup from "./filter-group";
import SearchResult from "./search-result";

export const metadata: Metadata = {
  title: "所有产品-小米商城",
  description: "所有产品-小米商城",
  keywords: ["所有产品-小米商城"],
};

export default async function SearchPage({ searchParams }: { searchParams: Promise<Query> }) {
  const { categoryId, request } = productQuery(await searchParams);
  const filtersPromise = Promise.all([
    findProductCategories(),
    categoryId ? findProductCategories(categoryId) : [],
    request.categoryId ? findProductLabels(request.categoryId) : [],
  ]);
  const searchPromise = searchProducts(request);
  const searchKey = JSON.stringify(request);
  return (
    <>
      <Breadcrumb value={"全部结果"} split={">"} />
      <Suspense>
        <FilterGroup filtersPromise={filtersPromise} />
      </Suspense>
      <section className={"bg-primary pb-[30]"}>
        <div className={"w-primary"}>
          <Suspense key={searchKey} fallback={<Loading className={"bg-primary h-[20vh]"} />}>
            <SearchResult searchPromise={searchPromise} />
            <div className={"h-20"} />
            <RecommendProducts type="grid" />
          </Suspense>
        </div>
      </section>
    </>
  );
}

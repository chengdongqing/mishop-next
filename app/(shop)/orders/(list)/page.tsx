import { getShopT } from "@/i18n/shop/server";
import ShopSkeleton from "@/components/ui/shop-skeleton";
import UserLayout from "@/components/ui/user-layout";
import type { Query } from "@/lib/query";
import { orderQuery } from "@/modules/orders/query";
import { findOrders } from "@/services/orders";
import { Metadata } from "next";
import { Suspense } from "react";
import FilterBar from "../filter-bar";
import Safety from "../safety";
import SearchResult from "../search-result";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShopT();
  return { title: t("shop.orders") };
}

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Query> }) {
  const t = await getShopT();
  const request = orderQuery(await searchParams);
  const searchPromise = findOrders(request);
  const searchKey = JSON.stringify(request);
  return (
    <UserLayout label={t("shop.transactionOrders")} title={t("shop.orders")} extra={<Safety />}>
      <FilterBar />
      <Suspense key={searchKey} fallback={<ShopSkeleton variant="order-list" contentOnly />}>
        <SearchResult searchPromise={searchPromise} />
      </Suspense>
    </UserLayout>
  );
}

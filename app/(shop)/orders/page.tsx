import Loading from "@/components/ui/loading";
import UserLayout from "@/components/ui/user-layout";
import type { Query } from "@/lib/query";
import { orderQuery } from "@/modules/orders/query";
import { findOrders } from "@/services/orders";
import { Metadata } from "next";
import { Suspense } from "react";
import FilterBar from "./filter-bar";
import Safety from "./safety";
import SearchResult from "./search-result";

const title = "我的订单";

export const metadata: Metadata = {
  title,
};

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Query> }) {
  const request = orderQuery(await searchParams);
  const searchPromise = findOrders(request);
  const searchKey = JSON.stringify(request);
  return (
    <UserLayout label={"交易订单"} title={title} extra={<Safety />}>
      <FilterBar />
      <Suspense key={searchKey} fallback={<Loading className={"h-[20vh]"} />}>
        <SearchResult searchPromise={searchPromise} />
      </Suspense>
    </UserLayout>
  );
}

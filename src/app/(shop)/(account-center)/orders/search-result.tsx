"use client";
import { useShopT } from "@/i18n/shop/client";

import { RoutePagination } from "@/components/ui/pagination";
import { Empty } from "@/components/ui/user-layout";
import { Page } from "@/types/common";
import type { Order } from "@/types/order";
import { usePathname, useSearchParams } from "next/navigation";
import { use, useEffect } from "react";
import type { orderQuery } from "@/modules/orders/query";
import OrderList from "./order-list";

export default function SearchResult({
  searchPromise,
  request,
}: {
  searchPromise: Promise<Page<Order>>;
  request: ReturnType<typeof orderQuery>;
}) {
  const t = useShopT();
  const { page, size, total, pages, data: orders } = use(searchPromise);

  const searchParams = useSearchParams();
  const pathname = usePathname();

  useEffect(() => {
    const anchor = window.location.hash.slice(1);
    if (orders.some((order) => anchor === `order-${order.id}`))
      document.getElementById(anchor)?.scrollIntoView({ block: "start" });
  }, [orders]);

  if (!orders.length) {
    return <Empty>{t("shop.noData")}</Empty>;
  }

  return (
    <>
      <OrderList orders={orders} request={{ ...request, page }} />
      {pages > 1 && (
        <RoutePagination
          current={page}
          pageSize={size}
          total={total}
          href={pathname + "?" + searchParams.toString()}
          replace
          scroll
          explicitFirst
        />
      )}
    </>
  );
}

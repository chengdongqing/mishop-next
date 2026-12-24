"use client";
import Pagination from "@/components/ui/pagination";
import { useRouter } from "next/navigation";
import { catalogUrl, type CatalogView } from "./query";
export default function CatalogPagination({
  current,
  total,
  pageSize,
  view,
}: {
  current: number;
  total: number;
  pageSize: number;
  view: CatalogView;
}) {
  const router = useRouter();
  return (
    <Pagination
      current={current}
      totalSize={total}
      pageSize={pageSize}
      compact
      showTotal
      onChange={(page) => router.push(catalogUrl(page, view), { scroll: false })}
    />
  );
}

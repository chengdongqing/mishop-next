"use client";
import { useRef } from "react";
import Form from "next/form";
import { useRouter } from "next/navigation";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import Button from "@/components/ui/button";
import Pagination from "@/components/ui/pagination";
import type { AfterSaleSearch } from "@/modules/after-sales/service";
import { afterSaleUrl } from "./query";
export function AfterSaleSearch({ view }: { view: AfterSaleSearch }) {
  const router = useRouter(),
    input = useRef<HTMLInputElement>(null);
  return (
    <Form action="/admin/after-sales" scroll={false} className="flex gap-3">
      {view.state && <input type="hidden" name="state" value={view.state} />}
      <label className="flex items-center gap-2 rounded-lg border border-neutral-300 px-3 py-2.5 flex-1 focus-within:border-[var(--color-focus)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-focus)]">
        <MagnifyingGlassIcon aria-hidden className="size-5 text-neutral-500" />
        <span className="sr-only">订单号、售后编号或原因</span>
        <input
          className="flex-1 outline-none min-w-0"
          ref={input}
          key={view.keyword}
          name="q"
          defaultValue={view.keyword}
          maxLength={100}
          placeholder="搜索订单号、售后编号或原因"
        />
      </label>
      <Button type="submit" className="w-auto px-5">
        搜索
      </Button>
      <Button
        outlined
        gray
        type="button"
        className="w-auto px-4"
        onClick={() => {
          if (input.current) input.current.value = "";
          router.push("/admin/after-sales", { scroll: false });
        }}
      >
        重置
      </Button>
    </Form>
  );
}
export function AfterSalePagination({
  current,
  total,
  size,
  view,
}: {
  current: number;
  total: number;
  size: number;
  view: AfterSaleSearch;
}) {
  const router = useRouter();
  return (
    <Pagination
      current={current}
      pageSize={size}
      totalSize={total}
      compact
      showTotal
      onChange={(page) => router.push(afterSaleUrl(page, view), { scroll: false })}
    />
  );
}

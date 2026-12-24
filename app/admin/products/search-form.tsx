"use client";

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
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const select = useRef<HTMLSelectElement>(null);
  function reset() {
    if (input.current) {
      input.current.value = "";
      input.current.focus();
    }
    if (select.current) select.current.value = "";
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
      <label className="shrink-0">
        <span className="sr-only">商品分类</span>
        <select
          ref={select}
          key={category ?? 0}
          name="category"
          defaultValue={category ?? ""}
          onChange={(event) =>
            router.push(
              catalogUrl(1, {
                filter,
                query: input.current?.value.trim() ?? query,
                category: Number(event.target.value) || undefined,
                sort,
                direction,
              }),
              { scroll: false },
            )
          }
          className="h-10 max-w-44 cursor-pointer rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-700"
        >
          <option value="">全部分类</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.parentId ? "　" + c.name : c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-neutral-300 px-3 py-2.5 focus-within:border-[var(--color-focus)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-focus)]">
        <MagnifyingGlassIcon className="size-5 shrink-0 text-neutral-500" aria-hidden="true" />
        <span className="sr-only">搜索商品名称、编号或访问标识</span>
        <input
          ref={input}
          key={query}
          name="q"
          defaultValue={query}
          maxLength={100}
          autoComplete="off"
          placeholder="搜索商品名称、编号或访问标识"
          className="min-w-0 flex-1 bg-transparent outline-none"
        />
      </label>
      <Button type="submit" className="w-auto rounded-lg px-5 font-semibold">
        搜索
      </Button>
      <Button type="button" outlined gray className="w-auto rounded-lg px-4" onClick={reset}>
        重置
      </Button>
    </Form>
  );
}

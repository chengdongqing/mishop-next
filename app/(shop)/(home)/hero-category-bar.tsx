"use client";

import { LayoutHeroCategoryItemType } from "@/enums/layout";
import { LayoutHeroCategory, LayoutHeroCategoryItem } from "@/types/layout";
import { ChevronRightIcon } from "@heroicons/react/24/outline";
import Image from "next/image";
import { useState } from "react";

export default function CategoryBar({ categories }: { categories: LayoutHeroCategory[] }) {
  const [current, setCurrent] = useState<number | null>(null);
  const category = categories.find((c) => c.id === current);
  return (
    <nav
      aria-label="商品分类"

      onKeyDown={(e) => {
        if (e.key === "Escape") setCurrent(null);
      }}
      onMouseLeave={() => {
        if (window.matchMedia("(hover:hover)").matches) setCurrent(null);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setCurrent(null);
      }}
    >
      <ul className="absolute left-0 top-0 z-10 block h-[460px] w-[234px] bg-black/40 py-5">
        {categories.map((c) => (
          <li key={c.id}>
            {!c.children.length ? (
              <span className="flex h-[42px] items-center pl-[30px] text-white">{c.name}</span>
            ) : (
              <button
                type="button"
                aria-label={c.name}
                aria-expanded={current === c.id}
                className="flex w-full cursor-pointer items-center py-2 text-sm hover:bg-[var(--color-primary)] hover:text-white aria-expanded:bg-[var(--color-primary)] aria-expanded:text-white h-[42px] justify-between pr-[18px] pl-[30px] text-white"
                onMouseEnter={() => {
                  if (window.matchMedia("(hover:hover)").matches) setCurrent(c.id);
                }}
                onClick={(e) =>
                  setCurrent(
                    e.detail && window.matchMedia("(hover:hover)").matches
                      ? c.id
                      : current === c.id
                        ? null
                        : c.id,
                  )
                }
              >
                {c.name}
                <ChevronRightIcon className="size-5" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {category && <ProductsPanel items={category.children} />}
    </nav>
  );
}

function ProductsPanel({ items }: { items: LayoutHeroCategoryItem[] }) {
  if (!items.length) {
    return null;
  }

  return (
    <ul
      className={
        "grid absolute top-0 left-[234px] z-10 h-[460px] grid-flow-col grid-rows-6 border border-primary bg-[var(--color-bg)] shadow-[var(--shadow-card)]"
      }
    >
      {items.slice(0, 24).map((item) => (
        <li key={item.name} className={"bg-[var(--color-bg)]"}>
          <a
            href={getHref(item)}
            className={"hover:text-primary flex cursor-pointer items-center px-5 py-[18px]"}
          >
            <Image
              unoptimized
              src={item.pictureUrl}
              alt={""}
              width={40}
              height={40}
              className={"mr-4"}
            />
            <span className={"min-w-0 w-[152px] text-ellipsis"}>{item.name}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function getHref(item: LayoutHeroCategoryItem) {
  switch (item.type) {
    case LayoutHeroCategoryItemType.LABEL:
      return `/search?labelId=${item.associatedId}&categoryId=${item.parentCategoryId || item.categoryId || ""}&subCategoryId=${item.categoryId || ""}`;
    case LayoutHeroCategoryItemType.CATEGORY:
      return `/search?categoryId=${item.categoryId || item.associatedId}&subCategoryId=${item.associatedId || ""}`;
    case LayoutHeroCategoryItemType.PRODUCT:
      return `/products/${item.associatedId}`;
  }
}

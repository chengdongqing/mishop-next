"use client";
import { PublicAnchor } from "@/contexts/public-route-locale";
import { useHomeCommerce } from "@/contexts/home-commerce-context";
import { useShopT } from "@/i18n/shop/client";

import { LayoutHeroCategoryItemType } from "@/enums/layout";
import { LayoutHeroCategory, LayoutHeroCategoryItem } from "@/types/layout";
import { ChevronRightIcon } from "@heroicons/react/24/outline";
import Image from "next/image";
import { useRef, useState } from "react";

const categoryLabel =
  "flex h-[42px] w-full items-center px-[18px] py-2 text-start text-sm text-white";

export default function CategoryBar({ categories }: { categories: LayoutHeroCategory[] }) {
  const t = useShopT();
  const [current, setCurrent] = useState<number | null>(null);
  const triggers = useRef(new Map<number, HTMLButtonElement>());
  const category = categories.find((c) => c.id === current);
  return (
    <nav
      data-shop-hero-categories
      aria-label={t("shopHome.productCategories")}

      onKeyDown={(e) => {
        if (e.key === "Escape" && current !== null) {
          triggers.current.get(current)?.focus();
          setCurrent(null);
        }
      }}
      onMouseLeave={(event) => {
        if (
          window.matchMedia("(hover:hover)").matches &&
          !event.currentTarget.contains(document.activeElement)
        )
          setCurrent(null);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setCurrent(null);
      }}
    >
      <ul className="absolute start-0 top-0 z-10 block h-[460px] w-[234px] rounded-s-[var(--shop-card-radius)] bg-black/40 py-5">
        {categories.map((c) => (
          <li key={c.id}>
            {!c.children.length ? (
              <span className={categoryLabel}>{c.name}</span>
            ) : (
              <button
                type="button"
                ref={(node) => {
                  if (node) triggers.current.set(c.id, node);
                  else triggers.current.delete(c.id);
                }}
                aria-label={c.name}
                aria-expanded={current === c.id}
                className={`${categoryLabel} cursor-pointer justify-between hover:bg-[var(--action-bg)] hover:text-white aria-expanded:bg-[var(--action-bg)] aria-expanded:text-white`}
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
                <ChevronRightIcon className="size-5 shrink-0 rtl:rotate-180" />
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
  const commerce = useHomeCommerce();
  items = items.filter(
    (item) =>
      item.type !== LayoutHeroCategoryItemType.PRODUCT ||
      !commerce ||
      commerce.status !== "ready" ||
      commerce.rows.has(item.associatedId),
  );
  if (!items.length) {
    return null;
  }

  return (
    <ul
      className={
        "grid absolute top-0 start-[234px] z-10 h-[460px] grid-flow-col grid-rows-6 rounded-e-[var(--shop-card-radius)] border border-primary bg-[var(--color-bg)] shadow-[var(--shadow-card)]"
      }
    >
      {items.slice(0, 24).map((item) => (
        <li key={item.name} className={"bg-[var(--color-bg)]"}>
          <PublicAnchor
            href={getHref(item)}
            className={"hover:text-primary flex cursor-pointer items-center px-5 py-[18px]"}
          >
            <Image
              unoptimized
              src={item.pictureUrl}
              alt={""}
              width={40}
              height={40}
              className={"me-4"}
            />
            <span className={"min-w-0 w-[152px] text-ellipsis"}>{item.name}</span>
          </PublicAnchor>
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

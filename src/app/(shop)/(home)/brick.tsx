"use client";
import { useShopT, useShopFormats } from "@/i18n/shop/client";

import { useHomeCommerce } from "@/contexts/home-commerce-context";
import { availabilityLabel } from "@/modules/products/discovery";
import SectionHeader from "@/components/layout/section-header";
import Space from "@/components/ui/space";
import { createProductUrl } from "@/lib/utils";
import { Banner } from "@/types/banner";
import { LayoutBrickTab } from "@/types/layout";
import { ArrowRightCircleIcon } from "@heroicons/react/24/outline";
import Decimal from "decimal.js";
import clsx from "clsx";
import Image from "next/image";
import { PublicLink as Link } from "@/contexts/public-route-locale";
import { useState } from "react";
const tile =
  "min-w-0 border border-[var(--color-border)] bg-[var(--color-bg)] rounded-[var(--shop-card-radius)] transition-all duration-200 ease-linear hover:shadow-[var(--shadow-card)] hover:-translate-y-0.5";
const fullTile = clsx(tile, "h-[300px] text-center");
const compactTile = clsx(
  tile,
  "flex h-[143px] flex-row-reverse items-center justify-between ps-[30px] pe-5 text-start",
);
const imageBase = "rounded-[var(--control-radius)] bg-white object-scale-down";
const fullImage = clsx(imageBase, "mt-5 mb-[18px] inline-block size-40");
const compactImage = clsx(imageBase, "inline-block size-20");
const label =
  "mx-auto mb-0.5 max-w-[200px] text-[14px] font-medium text-[var(--color-text-primary)]";
const compactLabel =
  "mx-auto mb-[5px] max-w-[94px] whitespace-pre-wrap font-medium text-[var(--color-text-primary)]";
const description = "mx-auto mb-2.5 max-w-[200px] text-[12px] text-[var(--color-text-muted)]";
const currentPrice = "text-[14px] font-semibold text-[var(--action-text)]";

interface Props {
  name: string;
  promotions: Banner[];
  tabs: LayoutBrickTab[];
}

export default function Brick({ name, tabs, promotions }: Props) {
  const [activeId, setActiveId] = useState<number>();
  const currentTab = Math.max(
    0,
    tabs.findIndex((tab) => tab.id === activeId),
  );

  if (!tabs.length) {
    return null;
  }

  return (
    <section className="w-primary mb-[var(--grid-gap)]">
      <Header
        title={name}
        tabs={tabs}
        current={currentTab}
        onChange={(index) => setActiveId(tabs[index].id)}
      />
      <div className={"flex"}>
        <CategoryPromotions promotions={promotions} />
        <CategoryProducts tabs={tabs} current={currentTab} />
      </div>
    </section>
  );
}

function Header({
  title,
  tabs,
  current,
  onChange,
}: {
  title: string;
  tabs: LayoutBrickTab[];
  current: number;
  onChange: (index: number) => void;
}) {
  const t = useShopT();
  return (
    <SectionHeader
      moreLabel={t("shopHome.browseMore")}
      title={title}
      href={tabs.length === 1 ? tabs[0].href : undefined}
    >
      <div className="flex max-w-full gap-1.5 overflow-x-auto">
        {tabs.map((tab, index) => (
          <button
            type="button"
            key={tab.id}
            aria-pressed={index === current}
            className="cursor-pointer whitespace-nowrap rounded-[var(--control-radius)] border border-transparent px-3.5 py-[7px] text-[14px] text-[var(--color-text-secondary)] transition-[background-color,color] duration-[var(--duration-fast)] hover:bg-[var(--shop-surface-soft)] aria-pressed:border-[var(--action-text)] aria-pressed:bg-[var(--shop-selection-surface)] aria-pressed:text-[var(--action-text)]"
            onMouseEnter={() => onChange(index)}
            onClick={() => onChange(index)}
          >
            {tab.name}
          </button>
        ))}
      </div>
    </SectionHeader>
  );
}

function CategoryPromotions({ promotions }: { promotions: Banner[] }) {
  return (
    <ul className="flex h-[614px] w-[234px] flex-col">
      {promotions.slice(0, 2).map((item) => (
        <li
          key={item.src}
          className="mb-[var(--grid-gap)] flex-1 overflow-hidden rounded-[var(--shop-card-radius)] transition-all duration-200 ease-linear last:mb-0 hover:-translate-y-0.5 hover:shadow-[var(--shadow-card)]"
        >
          <Link href={item.href} target={item.target}>
            <Image
              alt={""}
              width={234}
              height={promotions.length === 2 ? 300 : 614}
              className="h-full w-full"
              src={item.src}
              unoptimized
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function CategoryProducts({ tabs, current }: { tabs: LayoutBrickTab[]; current: number }) {
  const t = useShopT();
  const { price } = useShopFormats();
  const displayPrice = (amount: string | number, multiple?: boolean | null) =>
    multiple ? t("shop.fromPrice", { price: price(amount) }) : price(amount);
  const stockLabel = (availability: Parameters<typeof availabilityLabel>[0]) =>
    availability === "available"
      ? ""
      : availability === "sold-out"
        ? t("shopHome.stockUnavailable")
        : t("shopHome.variantsUnavailable");
  const tab = tabs[current];
  const hasMultipleTabs = tabs.length > 1;
  const commerce = useHomeCommerce();
  const awaiting = commerce !== null && commerce.status !== "ready";
  const products = (tab?.children || []).flatMap((p) => {
    if (!commerce || awaiting) return [p];
    const live = commerce.rows.get(p.id);
    return live ? [{ ...p, ...live }] : [];
  });
  const overflowProduct = products[7];

  return (
    <ul className="ms-3.5 grid flex-1 grid-cols-4 gap-[var(--grid-gap)]">
      {products.slice(0, hasMultipleTabs ? 7 : 8).map((product) => (
        <li key={product.id} className={fullTile}>
          <Link
            target={"_blank"}
            href={createProductUrl(product)}
            className={"block h-full w-full"}
          >
            <Image
              className={fullImage}
              unoptimized
              src={product.pictureUrl}
              alt={product.name}
              width={160}
              height={160}
            />
            <div>
              <div className={clsx(label, "text-ellipsis")}>{product.name}</div>
              <div className={clsx(description, "text-ellipsis")}>
                {(!awaiting && stockLabel(product.availability)) || product.description}
              </div>
              <Space>
                <span className={currentPrice}>
                  {awaiting ? (
                    <span aria-busy="true">…</span>
                  ) : (
                    displayPrice(product.price, product.hasMultipleSkus)
                  )}
                </span>
                {!awaiting &&
                  !!product.originalPrice &&
                  new Decimal(product.originalPrice).gt(product.price) && (
                    <span className="text-[14px] font-semibold text-[var(--color-text-muted)] line-through">
                      {displayPrice(product.originalPrice, product.hasMultipleSkus)}
                    </span>
                  )}
              </Space>
            </div>
          </Link>
        </li>
      ))}

      {hasMultipleTabs && (
        <li className="grid grid-rows-2 gap-[var(--grid-gap)]">
          {!!overflowProduct && (
            <Link
              className={compactTile}
              href={createProductUrl(overflowProduct)}
              target={"_blank"}
            >
              <Image
                className={compactImage}
                unoptimized
                src={overflowProduct.pictureUrl}
                alt={overflowProduct.name}
                width={80}
                height={80}
              />
              <div>
                <div className={clsx(compactLabel, "text-[14px] text-ellipsis")}>
                  {overflowProduct.name}
                </div>
                <span className={currentPrice}>
                  {awaiting ? (
                    <span aria-busy="true">…</span>
                  ) : (
                    stockLabel(overflowProduct.availability) ||
                    displayPrice(overflowProduct.price, overflowProduct.hasMultipleSkus)
                  )}
                </span>
              </div>
            </Link>
          )}
          <Link target={"_blank"} href={tab.href} className={compactTile}>
            <div className="flex size-20 items-center justify-center">
              <ArrowRightCircleIcon className="text-[var(--color-primary)]" />
            </div>
            <div>
              <div className={clsx(compactLabel, "text-[18px]")}>{t("shopHome.browseMore")}</div>
              <div className="mx-auto max-w-[200px] text-[12px] text-ellipsis text-[var(--color-text-muted)]">
                {tab.name}
              </div>
            </div>
          </Link>
        </li>
      )}
    </ul>
  );
}

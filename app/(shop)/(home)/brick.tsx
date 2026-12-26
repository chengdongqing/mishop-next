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
import styles from "./styles.module.css";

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
    <section className={styles.brick}>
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
      <div className={styles.tabs}>
        {tabs.map((tab, index) => (
          <button
            type="button"
            key={tab.id}
            aria-pressed={index === current}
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
    <ul className={styles.banners}>
      {promotions.slice(0, 2).map((item) => (
        <li key={item.src} className={styles.banner_item}>
          <Link href={item.href} target={item.target}>
            <Image
              alt={""}
              width={234}
              height={promotions.length === 2 ? 300 : 614}
              className={styles.picture}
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
    <ul className={styles.products}>
      {products.slice(0, hasMultipleTabs ? 7 : 8).map((product) => (
        <li key={product.id} className={styles.product_item}>
          <Link
            target={"_blank"}
            href={createProductUrl(product)}
            className={"block h-full w-full"}
          >
            <Image
              className={styles.picture}
              unoptimized
              src={product.pictureUrl}
              alt={product.name}
              width={160}
              height={160}
            />
            <div>
              <div className={clsx(styles.label, "text-ellipsis")}>{product.name}</div>
              <div className={clsx(styles.description, "text-ellipsis")}>
                {(!awaiting && stockLabel(product.availability)) || product.description}
              </div>
              <Space>
                <span className={styles.price}>
                  {awaiting ? (
                    <span aria-busy="true">…</span>
                  ) : (
                    displayPrice(product.price, product.hasMultipleSkus)
                  )}
                </span>
                {!awaiting &&
                  !!product.originalPrice &&
                  new Decimal(product.originalPrice).gt(product.price) && (
                    <span className={clsx(styles.price, styles.original)}>
                      {displayPrice(product.originalPrice, product.hasMultipleSkus)}
                    </span>
                  )}
              </Space>
            </div>
          </Link>
        </li>
      ))}

      {hasMultipleTabs && (
        <li className={styles.stack}>
          {!!overflowProduct && (
            <Link
              className={clsx(styles.product_item, styles.small)}
              href={createProductUrl(overflowProduct)}
              target={"_blank"}
            >
              <Image
                className={styles.picture}
                unoptimized
                src={overflowProduct.pictureUrl}
                alt={overflowProduct.name}
                width={80}
                height={80}
              />
              <div>
                <div className={clsx(styles.label, "text-ellipsis")}>{overflowProduct.name}</div>
                <span className={styles.price}>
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
          <Link
            target={"_blank"}
            href={tab.href}
            className={clsx(styles.product_item, styles.small)}
          >
            <div className={styles.picture}>
              <ArrowRightCircleIcon className={styles.icon} />
            </div>
            <div>
              <div className={styles.label}>{t("shopHome.browseMore")}</div>
              <div className={clsx(styles.description, "text-ellipsis")}>{tab.name}</div>
            </div>
          </Link>
        </li>
      )}
    </ul>
  );
}

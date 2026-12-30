"use client";
import { useShopT } from "@/i18n/shop/client";

import { useProduct } from "@/contexts/product-context";
import { ProductDetailItem } from "@/types/product";
import clsx from "clsx";
import Image from "next/image";
import { useState } from "react";

export default function ProductDetails() {
  const { product } = useProduct();

  return product.staticDetails?.length ? (
    <DetailsTab tabs={product.staticDetails} />
  ) : (
    <PriceExplanation />
  );
}

export function ProductDetailTabs({
  labels,
  current,
  onChange,
}: {
  labels: readonly string[];
  current: number;
  onChange: (index: number) => void;
}) {
  return (
    <div className="w-primary my-6 shop-panel flex flex-wrap items-center justify-center gap-2 p-3">
      {labels.map((label, index) => (
        <button
          type="button"
          aria-pressed={current === index}
          key={index}
          className={clsx(
            "shop-option min-h-11 min-w-28 cursor-pointer px-5 py-2 text-center font-medium text-[var(--color-text-secondary)] hover:bg-[var(--shop-surface-soft)]",
            { "text-primary": index === current },
          )}
          onClick={() => onChange(index)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function DetailsTab({
  tabs,
  showPriceExplanation = true,
}: {
  tabs: ProductDetailItem[];
  showPriceExplanation?: boolean;
}) {
  const [current, setCurrent] = useState(0);

  return (
    <>
      <ProductDetailTabs
        labels={tabs.map((tab) => tab.name)}
        current={current}
        onChange={setCurrent}
      />

      <div className={"bg-primary"}>
        <div
          className={clsx("w-primary", {
            "pb-[50]": current !== 0,
          })}
        >
          {(tabs[current]?.children ?? []).map((item, index) => (
            <Image
              key={index + ":" + item}
              src={item}
              alt={""}
              width={1000}
              height={1000}
              unoptimized
              draggable={false}
              className={"w-full"}
            />
          ))}
        </div>

        {showPriceExplanation && current === 0 && <PriceExplanation weixin />}
      </div>
    </>
  );
}

function PriceExplanation({ weixin = false }: { weixin?: boolean }) {
  const t = useShopT();
  return (
    <section className={"bg-primary mt-3 pb-[50]"}>
      <div className={"w-primary"}>
        {weixin && (
          <>
            <div className={"shop-section-heading py-5"}>{t("shop.wechat")}</div>
            <Image
              src={"https://i8.mifile.cn/b2c-mimall-media/1a84b2b629512205bf528aae91361efb.jpg"}
              alt={""}
              width={2452}
              height={320}
              unoptimized
            />
          </>
        )}
        <h3 className={"shop-section-heading py-5"}>{t("shop.priceInfo")}</h3>
        <Image
          data-shop-neutral-illustration="both"
          src={"https://cdn.cnbj1.fds.api.mi-img.com/mi-mall/43e2954feb6d1b108438481f1d5b0bd3.png"}
          alt={""}
          width={2452}
          height={378}
          unoptimized
        />
      </div>
    </section>
  );
}

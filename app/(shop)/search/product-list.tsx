import { useShopT, useShopFormats } from "@/i18n/shop/client";
import Decimal from "decimal.js";
import { createProductUrl } from "@/lib/utils";
import { SearchProduct } from "@/types/product";
import clsx from "clsx";
import ProductImage from "@/components/ui/product-image";
import Link from "next/link";
import { useState } from "react";

export default function ProductList({ products }: { products: SearchProduct[] }) {
  return (
    <ul data-search-results className={"grid grid-cols-4 gap-[var(--grid-gap)]"}>
      {products.map((product) => (
        <ProductItem key={product.id} product={product} />
      ))}
    </ul>
  );
}

function ProductItem({ product }: { product: SearchProduct }) {
  const t = useShopT(),
    { price } = useShopFormats();
  const [currentImage, setCurrentImage] = useState(0);

  return (
    <li className="shop-card min-w-0 p-4 text-start">
      <Link className="block" href={createProductUrl(product)}>
        <ProductImage
          src={product.pictureUrls[currentImage] ?? product.pictureUrl}
          alt={product.name}
          width={200}
          height={200}
          className={"mx-auto mb-4 aspect-square w-full rounded-lg bg-white object-contain"}
        />
        <div
          className={"line-clamp-2 min-h-10 text-base font-medium text-[var(--color-text-primary)]"}
        >
          {product.name}
        </div>
        <div>
          <span className="text-primary shop-price text-lg">
            {product.hasMultipleSkus
              ? t("shop.fromPrice", { price: price(product.price) })
              : price(product.price)}
          </span>
          {product.originalPrice && new Decimal(product.originalPrice).gt(product.price) && (
            <span className={"ms-1 text-[var(--color-text-secondary)] line-through"}>
              {price(product.originalPrice)}
            </span>
          )}
        </div>
        {product.availability === "sold-out" && (
          <span className="text-sm text-[var(--color-text-secondary)]">{t("shop.outOfStock")}</span>
        )}
      </Link>
      <ProductPictures
        urls={product.pictureUrls}
        current={currentImage}
        onChange={setCurrentImage}
      />
    </li>
  );
}

function ProductPictures({
  urls,
  current,
  onChange,
}: {
  urls: string[];
  current: number;
  onChange: (index: number) => void;
}) {
  const t = useShopT();
  if (!urls.length) return null;
  return (
    <ul className={"mt-4 flex flex-wrap gap-1.5"}>
      {urls.map((pictureUrl, index) => (
        <li key={index}>
          <button
            type="button"
            aria-pressed={index === current}
            aria-label={t("shop.viewImage", { n: index + 1 })}
            onClick={() => onChange(index)}
            className={clsx(
              "shop-option cursor-pointer overflow-hidden border-1 p-0.5 duration-200",
              index === current ? "border-[var(--color-primary)]" : "border-primary",
            )}
            onMouseEnter={() => onChange(index)}
          >
            <ProductImage
              src={pictureUrl}
              alt=""
              width={36}
              height={36}
              className={"size-9 object-scale-down"}
            />
          </button>
        </li>
      ))}
    </ul>
  );
}

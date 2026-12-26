"use client";
import { useHomeCommerce } from "@/contexts/home-commerce-context";
import { useShopT, useShopFormats } from "@/i18n/shop/client";
import StorefrontProductPrice from "@/components/ui/storefront-product-price";
import cardStyles from "@/components/ui/storefront-product-card.module.css";
import { createProductUrl } from "@/lib/utils";
import { SearchProduct } from "@/types/product";
import clsx from "clsx";
import ProductImage from "@/components/ui/product-image";
import { PublicLink as Link } from "@/contexts/public-route-locale";
import { useState } from "react";

export default function ProductList({ products }: { products: SearchProduct[] }) {
  const commerce = useHomeCommerce();
  const awaiting = commerce !== null && commerce.status !== "ready";
  const visible = products.flatMap((p) => {
    if (!commerce || awaiting) return [p];
    const live = commerce.rows.get(p.id);
    return live ? [{ ...p, ...live }] : [];
  });
  return (
    <ul data-search-results className={clsx(cardStyles.grid, cardStyles.searchGrid)}>
      {visible.map((product) => (
        <ProductItem key={product.id} product={product} awaiting={awaiting} />
      ))}
    </ul>
  );
}

function ProductItem({ product, awaiting }: { product: SearchProduct; awaiting: boolean }) {
  const t = useShopT(),
    { price } = useShopFormats();
  const [currentImage, setCurrentImage] = useState(0);

  return (
    <li className={clsx("shop-card", cardStyles.card)}>
      <Link className={cardStyles.cardLink} href={createProductUrl(product)}>
        <div className={cardStyles.imageFrame}>
          <div className={cardStyles.imageSlot}>
            <ProductImage
              src={product.pictureUrls[currentImage] ?? product.pictureUrl}
              alt={product.name}
              width={200}
              height={200}
              className={cardStyles.image}
            />
          </div>
        </div>
        <div className={cardStyles.title} title={product.name}>
          {product.name}
        </div>
        <StorefrontProductPrice
          amount={product.price}
          original={awaiting ? undefined : product.originalPrice}
        >
          {awaiting ? (
            <span aria-busy="true">…</span>
          ) : product.hasMultipleSkus ? (
            t("shop.fromPrice", { price: price(product.price) })
          ) : (
            price(product.price)
          )}
        </StorefrontProductPrice>
        {!awaiting && product.availability === "sold-out" && (
          <span className={cardStyles.meta}>{t("shop.outOfStock")}</span>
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
    <ul className={clsx("flex flex-wrap gap-1.5", cardStyles.thumbnails)}>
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

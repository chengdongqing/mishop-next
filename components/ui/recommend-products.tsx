"use client";
import { useShopT, useShopFormats } from "@/i18n/shop/client";

import Button from "@/components/ui/button";
import Carousel, { CarouselInstance } from "@/components/ui/carousel";
import Loading from "@/components/ui/loading";
import popup from "@/components/ui/popup";
import { useCart } from "@/contexts/cart-context";
import useDebounce from "@/hooks/useDebounce";
import { createProductUrl } from "@/lib/utils";
import { findRecommendedProducts } from "@/services/products";
import { RecommendedProduct } from "@/types/product";
import clsx from "clsx";
import ProductImage from "@/components/ui/product-image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

interface Props {
  title?: string;
  type?: "carousel" | "grid";
  size?: number;
}

export default function RecommendProducts({ title, type = "carousel", size = 10 }: Props) {
  const t = useShopT();
  const [products, setProducts] = useState<RecommendedProduct[]>([]);
  const [isPending, startTransition] = useTransition();

  const loadProducts = useDebounce(() => {
    startTransition(async () => {
      await findRecommendedProducts(size).then(setProducts);
    });
  });
  useEffect(() => {
    loadProducts();
  }, [loadProducts, size]);

  return (
    <section>
      <Header title={title ?? t("shopHome.youMayLike")} />

      {isPending ? (
        <Loading className={"h-[300]"} />
      ) : type === "carousel" ? (
        <ProductCarousel products={products} />
      ) : (
        <ProductGrid products={products} />
      )}
    </section>
  );
}

function Header({ title }: { title: string }) {
  return <h2 className="shop-section-heading mb-5 mt-6">{title}</h2>;
}

export function ProductCarousel({ products }: { products: RecommendedProduct[] }) {
  const t = useShopT();
  const carouselRef = useRef<CarouselInstance>(null);
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);

  const panels = useMemo(() => {
    const data = [];
    for (let i = 0; i < products.length; i++) {
      if (i % 5 === 0) {
        data.push(products.slice(i, i + 5));
      }
    }
    return data;
  }, [products]);

  return (
    <div>
      <Carousel
        ref={carouselRef}
        interval={5000}
        autoplay={!paused}
        animation={"scrollX"}
        afterChange={setCurrent}
        style={{ height: 320 }}
      >
        {panels.map((products, index) => (
          <ProductGrid key={index} products={products} />
        ))}
      </Carousel>
      <ul className={"flex items-center justify-center p-3.5"}>
        {panels.map((_, index) => (
          <li key={index}>
            <button
              type="button"
              aria-label={t("shopHome.recommendationGroup", { n: index + 1 })}
              aria-pressed={index === current}
              className={clsx(
                "mx-2 h-2.5 w-2.5 cursor-pointer border-2 border-[var(--color-border)] opacity-80 duration-500",
                index === current
                  ? "border-[var(--color-primary)] bg-[var(--color-bg-secondary)] opacity-100"
                  : "bg-[rgba(0,0,0,.4)]",
              )}
              onClick={() => {
                carouselRef.current?.to(index);
              }}
            />
          </li>
        ))}
        {panels.length > 1 && (
          <li>
            <button
              type="button"
              className="ms-2 px-2 text-xs text-[var(--color-text-secondary)] cursor-pointer hover:text-primary"
              onClick={() => setPaused(!paused)}
            >
              {t(paused ? "shop.resumeCarousel" : "shop.pauseCarousel")}
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}

export function ProductGrid({ products }: { products: RecommendedProduct[] }) {
  return (
    <ul className={"grid grid-cols-5 gap-[var(--grid-gap)]"}>
      {products.map((product) => (
        <ProductCard key={product.skuId} product={product} />
      ))}
    </ul>
  );
}

function ProductCard({ product }: { product: RecommendedProduct }) {
  const t = useShopT();
  const { price } = useShopFormats();
  const [isActive, setIsActive] = useState(false);
  const { addToCart } = useCart();
  const [isPending, startTransition] = useTransition();

  return (
    <li className="shop-card group relative flex h-[320px] min-w-0 flex-col overflow-hidden">
      <Link
        className="flex min-h-0 flex-1 flex-col items-start px-4 pb-2"
        href={createProductUrl({
          id: product.productId,
          slug: product.productSlug,
        })}
      >
        <ProductImage
          src={product.pictureUrl}
          alt={product.fullName}
          width={140}
          height={140}
          className={"mx-auto mt-4 mb-3 size-[132px] shrink-0 rounded-lg bg-white object-contain"}
        />
        <h4 className={"mb-2 w-full line-clamp-2 font-medium"}>{product.fullName}</h4>
        <span className={"text-primary shop-price mb-1 text-base"}>{price(product.price)}</span>
        <span className={"text-[var(--color-text-muted)]"}>
          {t("shopHome.reviewCount", { n: product.reviews })}
        </span>
      </Link>
      <Button
        outlined
        size={"small"}
        loading={isPending}
        className={"mx-4 mb-3 !w-auto self-stretch"}
        onClick={(e) => {
          e.preventDefault();

          startTransition(async () => {
            try {
              await addToCart({
                ...product,
                quantity: 1,
                checked: true,
              });
              setIsActive(true);
              setTimeout(() => {
                setIsActive(false);
              }, 1000);
            } catch (e) {
              if (e instanceof Error) {
                popup.alert(e.message);
              }
            }
          });
        }}
      >
        {t("shopHome.addCart")}
      </Button>
      <div
        className={clsx(
          "pointer-events-none absolute top-0 inset-x-0 flex h-[38] items-center justify-center bg-[var(--color-success)] text-white duration-200 ease-linear",
          isActive ? "translate-y-0 opacity-100" : "translate-y-[-10px] opacity-0",
        )}
      >
        {t("shopHome.addedCart")}
      </div>
    </li>
  );
}

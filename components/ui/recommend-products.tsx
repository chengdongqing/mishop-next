"use client";

import Button from "@/components/ui/button";
import Carousel, { CarouselInstance } from "@/components/ui/carousel";
import Loading from "@/components/ui/loading";
import popup from "@/components/ui/popup";
import { useCart } from "@/contexts/cart-context";
import useDebounce from "@/hooks/useDebounce";
import { createProductUrl, formatAmount } from "@/lib/utils";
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

export default function RecommendProducts({
  title = "猜你喜欢",
  type = "carousel",
  size = 10,
}: Props) {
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
      <Header title={title} />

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
  return (
    <div
      className={clsx(
        "relative mb-6 text-center text-3xl text-[#757575]",
        "before:absolute before:top-1/2 before:left-0 before:h-0.25 before:w-3/10 before:bg-[var(--color-border)]",
        "after:absolute after:top-1/2 after:right-0 after:h-0.25 after:w-3/10 after:bg-[var(--color-border)]",
      )}
    >
      {title}
    </div>
  );
}

export function ProductCarousel({ products }: { products: RecommendedProduct[] }) {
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
        style={{ height: 300 }}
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
              aria-label={`显示第 ${index + 1} 组推荐商品`}
              aria-pressed={index === current}
              className={clsx(
                "mx-2 h-2.5 w-2.5 cursor-pointer border-2 border-[#f5f5f5] opacity-80 duration-500",
                index === current
                  ? "border-[var(--color-primary)] bg-[#f5f5f5] opacity-100"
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
              className="ml-2 px-2 text-xs text-[var(--color-text-secondary)] cursor-pointer hover:text-primary"
              onClick={() => setPaused(!paused)}
            >
              {paused ? "继续轮播" : "暂停轮播"}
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
  const [isActive, setIsActive] = useState(false);
  const { addToCart } = useCart();
  const [isPending, startTransition] = useTransition();

  return (
    <li className="group relative min-w-0 overflow-hidden bg-[var(--color-bg)]">
      <Link
        className="flex h-[300px] flex-col items-center"
        href={createProductUrl({
          id: product.productId,
          slug: product.productSlug,
        })}
      >
        <ProductImage
          src={product.pictureUrl}
          alt={"product image"}
          width={140}
          height={140}
          className={"mt-[40] mb-[20] h-[140] w-[140] object-scale-down"}
        />
        <h4 className={"mb-2.5 w-full px-5 text-ellipsis"}>{product.fullName}</h4>
        <span className={"text-primary mb-2.5"}>{formatAmount(product.price)}元</span>
        <span className={"text-[#757575]"}>{product.reviews}人好评</span>
      </Link>
      <Button
        outlined
        size={"small"}
        loading={isPending}
        className={
          "absolute left-1/2 -translate-x-1/2 bottom-[-30] group-hover:bottom-3.5 focus-visible:bottom-3.5"
        }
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
        加入购物车
      </Button>
      <div
        className={clsx(
          "absolute top-0 right-0 left-0 flex h-[38] items-center justify-center bg-[var(--color-success)] text-white duration-200 ease-linear",
          isActive ? "translate-y-0 opacity-100" : "translate-y-[-10px] opacity-0",
        )}
      >
        成功加入购物车
      </div>
    </li>
  );
}

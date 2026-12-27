import { PublicAnchor } from "@/contexts/public-route-locale";
import { useHomeCommerce } from "@/contexts/home-commerce-context";
import { useShopT, useShopFormats } from "@/i18n/shop/client";
import Loading from "@/components/ui/loading";
import MiLogo from "@/components/ui/mi-logo";
import { createProductUrl } from "@/lib/utils";
import { LayoutHeaderNav } from "@/types/layout";
import { Product } from "@/types/product";
import clsx from "clsx";
import Image from "next/image";
import { PublicLink as Link } from "@/contexts/public-route-locale";
import { Suspense, use, useEffect, useRef, useState } from "react";
import Search from "./search";

export default function NavBar({
  navsPromise,
  hotNamesPromise,
  refreshHotNames = false,
}: {
  navsPromise: Promise<LayoutHeaderNav[]>;
  hotNamesPromise: Promise<string[]>;
  refreshHotNames?: boolean;
}) {
  const [products, setProducts] = useState<Product[]>([]);
  const isMouseEnter = useRef(false);
  const timer = useRef<NodeJS.Timeout>(null);

  return (
    <section
      data-shop-navigation
      onKeyDown={(e) => {
        if (e.key === "Escape") setProducts([]);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setProducts([]);
      }}
      className={"relative"}
      onMouseLeave={() => setProducts([])}
    >
      <div className={"h-[100px]"}>
        <div className={"w-primary flex h-full items-center"}>
          <div className={"w-[234px]"}>
            <MiLogo />
          </div>
          <Suspense
            fallback={
              <div className={"flex-1 text-center"}>
                <Loading />
              </div>
            }
          >
            <Navs
              activeProducts={products}
              navsPromise={navsPromise}
              onProductsChange={(products) => {
                if (timer.current) {
                  clearTimeout(timer.current);
                }
                setProducts(products);
              }}
              onMouseLeave={() => {
                timer.current = setTimeout(() => {
                  if (!isMouseEnter.current) {
                    setProducts([]);
                  }
                }, 300);
              }}
            />
          </Suspense>
          <Suspense>
            <Search hotNamesPromise={hotNamesPromise} refreshHotNames={refreshHotNames} />
          </Suspense>
        </div>
      </div>

      <ProductsPanel
        products={products}
        onMouseEnter={() => (isMouseEnter.current = true)}
        onMouseLeave={() => (isMouseEnter.current = false)}
      />
    </section>
  );
}

function Navs({
  activeProducts,
  navsPromise,
  onProductsChange,
  onMouseLeave,
}: {
  navsPromise: Promise<LayoutHeaderNav[]>;
  activeProducts: Product[];
  onProductsChange: (products: Product[]) => void;
  onMouseLeave: () => void;
}) {
  const navs = use(navsPromise);

  return (
    <ul className={"flex h-full"} onMouseLeave={onMouseLeave}>
      {navs.map((nav) => (
        <NavItem
          key={nav.id}
          expanded={!!nav.children?.length && nav.children === activeProducts}
          name={nav.name}
          href={nav.href}
          target={"_blank"}
          onMouseEnter={() => onProductsChange(nav.children || [])}
        />
      ))}
    </ul>
  );
}

function NavItem({
  expanded,
  name,
  href,
  target,
  onMouseEnter,
}: {
  expanded: boolean;
  name: string;
  href?: string;
  target?: string;
  onMouseEnter?: () => void;
}) {
  return (
    <li
      className={
        "hover:text-primary flex h-full cursor-pointer items-center px-[10px] text-base duration-200"
      }
      onMouseEnter={onMouseEnter}
    >
      {href ? (
        <PublicAnchor rel={"nofollow"} href={href} target={target} onFocus={onMouseEnter}>
          {name}
        </PublicAnchor>
      ) : (
        <button
          type="button"
          className="cursor-pointer"
          aria-expanded={expanded}
          onClick={onMouseEnter}
        >
          {name}
        </button>
      )}
    </li>
  );
}

function ProductsPanel({
  products,
  onMouseEnter,
  onMouseLeave,
}: {
  products: Product[];
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}) {
  const t = useShopT();
  const { price } = useShopFormats();
  const [cachedProducts, setCachedProducts] = useState<Product[]>([]);
  const commerce = useHomeCommerce();
  const awaiting = commerce !== null && commerce.status !== "ready";
  const visible = cachedProducts.flatMap((p) => {
    if (!commerce || awaiting) return [p];
    const row = commerce.rows.get(p.id);
    return row ? [{ ...p, ...row }] : [];
  });

  useEffect(() => {
    const timeoutId = setTimeout(
      () => {
        setCachedProducts(products);
      },
      products.length ? 0 : 300,
    );

    return () => clearTimeout(timeoutId);
  }, [products]);

  return (
    <div
      data-shop-nav-products
      inert={!products.length}
      className={clsx(
        "border-primary absolute top-[100] start-0 z-24 w-full overflow-hidden bg-[var(--color-bg)]",
        products.length ? "h-[229] border-t-1 shadow-[0_3px_4px_rgba(0,0,0,.18)]" : "h-0",
      )}
      style={{
        transition: "height .3s, border .3s, box-shadow .8s",
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <ul className={"w-primary flex"}>
        {visible.map((product, index) => (
          <li
            key={product.id}
            className={clsx(
              "relative flex-1 px-[12] pt-[35]",
              "after:absolute after:top-[35] after:end-0 after:w-[1] after:bg-[var(--color-border)]",
              {
                "after:h-[110]": index < visible.length - 1,
              },
            )}
          >
            <Link
              className={"flex cursor-pointer flex-col items-center text-xs"}
              href={createProductUrl(product)}
            >
              <Image
                unoptimized
                src={product.pictureUrl}
                alt={""}
                width={160}
                height={110}
                className={"mb-4 h-[110] w-[160]"}
              />
              <span className={"text-center leading-[20px]"}>{product.name}</span>
              <span className={"text-primary leading-[20px]"}>
                {awaiting
                  ? "…"
                  : product.hasMultipleSkus
                    ? t("shop.fromPrice", { price: price(product.price) })
                    : price(product.price)}
              </span>
            </Link>
          </li>
        ))}

        {/* 不足6个时空元素占位 */}
        {[...Array(Math.max(0, 6 - visible.length))].map((_, index) => (
          <li key={index} className={"flex-1 px-[12]"} />
        ))}
      </ul>
    </div>
  );
}

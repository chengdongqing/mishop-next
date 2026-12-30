"use client";
import { useLocale } from "next-intl";
import { CheckIcon, ShoppingCartIcon } from "@heroicons/react/24/outline";
import { localizeShopError } from "@/i18n/shop/errors";
import StorefrontProductPrice from "./storefront-product-price";
import { productCardStyles as cardStyles } from "./storefront-product-card";
import { useShopT } from "@/i18n/shop/client";

import Button from "@/components/ui/button";
import Carousel, { CarouselInstance } from "@/components/ui/carousel";
import Loading from "@/components/ui/loading";
import shopDialog from "@/components/ui/shop-dialog";
import { useCart } from "@/contexts/cart-context";
import { useUserInfo, useUserInfoStatus } from "@/contexts/user-info-context";
import { createProductUrl } from "@/lib/utils";
import { findRecommendedProducts } from "@/services/products";
import { RecommendedProduct } from "@/types/product";
import clsx from "clsx";
import ProductImage from "@/components/ui/product-image";
import { PublicLink as Link } from "@/contexts/public-route-locale";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";

interface Props {
  title?: string;
  type?: "carousel" | "grid";
  size?: number;
  contextProductIds?: number[];
  categoryId?: number;
}

export default function RecommendProducts({
  title,
  type = "carousel",
  size = 10,
  contextProductIds,
  categoryId,
}: Props) {
  const t = useShopT();
  const locale = useLocale();
  const [result, setResult] = useState<{ key: string; rows: RecommendedProduct[] } | null>(null);
  const viewer = useUserInfo(),
    viewerStatus = useUserInfoStatus();
  const { products: cartProducts, isLoading: cartLoading } = useCart();
  const canonical = (ids: number[]) =>
    [...new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0))].sort((a, b) => a - b);
  const cartIds = canonical(cartProducts.map((p) => p.productId));
  const explicitIds = canonical(contextProductIds ?? []);
  const contextKey = JSON.stringify({
    productIds: explicitIds.length ? explicitIds : cartIds,
    excludeProductIds: cartIds,
    categoryId,
    cartStyle: true,
  });
  // The identity is local to the request key; never sent to the recommendation API.
  const key = JSON.stringify([size, contextKey, viewerStatus, viewer?.id ?? null, locale]);
  const isPending = cartLoading || viewerStatus === "pending" || result?.key !== key;
  const products = !isPending && result ? result.rows : [];
  useEffect(() => {
    if (cartLoading || viewerStatus === "pending" || result?.key === key) return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const rows = await findRecommendedProducts(size, JSON.parse(contextKey), locale);
        if (live)
          setResult({
            key,
            rows: rows.map((product) =>
              product.flashTiming
                ? { ...product, flashTiming: { ...product.flashTiming, receivedAt: Date.now() } }
                : product,
            ),
          });
      } catch {
        if (live) setResult({ key, rows: [] });
      }
    }, 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [size, contextKey, key, cartLoading, viewerStatus, result?.key, locale]);
  if (!isPending && !products.length) return null;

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
  const [keyboardFocus, setKeyboardFocus] = useState(false);

  const panels = useMemo(() => {
    const data = [];
    for (let i = 0; i < products.length; i++) {
      if (i % 5 === 0) {
        data.push(products.slice(i, i + 5));
      }
    }
    return data;
  }, [products]);

  if (panels.length <= 1) return <ProductGrid products={products} />;

  return (
    <div
      onFocusCapture={(event) => setKeyboardFocus(event.target.matches(":focus-visible"))}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardFocus(false);
      }}
    >
      <Carousel
        ref={carouselRef}
        interval={5000}
        autoplay={!keyboardFocus}
        animation={"scrollX"}
        afterChange={setCurrent}
        className={cardStyles.recommendCarousel}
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
                "mx-2 h-2.5 w-2.5 cursor-pointer rounded-full border-2 border-[var(--color-border)] opacity-80 duration-500",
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
      </ul>
    </div>
  );
}

export function ProductGrid({ products }: { products: RecommendedProduct[] }) {
  return (
    <ul className={cardStyles.grid}>
      {products.map((product) => (
        <RecommendationCard key={product.skuId} product={product} />
      ))}
    </ul>
  );
}

/** The recommendation card is identical in grid and carousel panels. Only the
 * enclosing layout and the contextual recommendation query differ. */
function RecommendationCard({ product }: { product: RecommendedProduct }) {
  const t = useShopT(),
    locale = useLocale();
  const { addToCart } = useCart();
  const [added, setAdded] = useState(false);
  const [pending, startTransition] = useTransition();
  const reset = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(reset.current), []);
  const href = createProductUrl({ id: product.productId, slug: product.productSlug });
  const original = product.flashItemId ? product.ordinaryPrice : product.originalPrice;
  const unavailable = !!product.flashIssue || product.stocks === 0;
  const reason = product.flashIssue
    ? localizeShopError(t, product.flashIssue, locale)
    : product.stocks === 0
      ? t("shop.outOfStock")
      : undefined;
  const reasonId = useId();
  return (
    <li
      className={clsx("shop-card", cardStyles.card, cardStyles.recommendCard)}
      data-recommendation-card
      data-recommendation-action-active={pending || added || undefined}
    >
      <Link
        className={cardStyles.cardLink}
        href={href}
        aria-describedby={reason ? reasonId : undefined}
      >
        <div className={cardStyles.imageFrame}>
          <div className={cardStyles.imageSlot}>
            <ProductImage
              src={product.pictureUrl}
              alt={product.fullName}
              width={200}
              height={200}
              className={cardStyles.image}
            />
          </div>
        </div>
        <h4 title={product.productName} className={cardStyles.title}>
          {product.productName}
        </h4>
        <p title={product.skuName} className={cardStyles.variant}>
          {product.skuName !== product.productName ? product.skuName : ""}
        </p>
        <StorefrontProductPrice amount={product.price} original={original} />
        <span className={cardStyles.meta}>{t("shopHome.reviewCount", { n: product.reviews })}</span>
      </Link>
      <div className={cardStyles.footer}>
        {reason && (
          <span id={reasonId} className={cardStyles.note}>
            {reason}
          </span>
        )}
        {product.requiresDetails ? (
          <Link data-recommendation-cart-action href={href}>
            {t("shop.viewProduct")}
          </Link>
        ) : (
          <Button
            data-recommendation-cart-action
            outlined
            size="small"
            disabled={unavailable}
            aria-describedby={reason ? reasonId : undefined}
            loading={pending}
            onClick={() =>
              startTransition(async () => {
                try {
                  await addToCart({ ...product, quantity: 1, checked: true });
                  setAdded(true);
                  clearTimeout(reset.current);
                  reset.current = setTimeout(() => setAdded(false), 1500);
                } catch (e) {
                  if (e instanceof Error) shopDialog.alert(localizeShopError(t, e.message, locale));
                }
              })
            }
          >
            {added ? (
              <CheckIcon aria-hidden="true" className="me-1.5 size-4" />
            ) : (
              <ShoppingCartIcon aria-hidden="true" className="me-1.5 size-4" />
            )}
            <span aria-live="polite">
              {added ? t("shopHome.addedCart") : t("shopHome.addCart")}
            </span>
          </Button>
        )}
      </div>
    </li>
  );
}

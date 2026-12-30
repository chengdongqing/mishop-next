"use client";
import { localizeShopError } from "@/i18n/shop/errors";
import { useShopT } from "@/i18n/shop/client";
import { useShopFormats } from "@/i18n/shop/client";

import Loading from "@/components/ui/loading";
import shopDialog from "@/components/ui/shop-dialog";
import { cartLineIdentity } from "@/modules/cart/state";
import { useCart } from "@/contexts/cart-context";
import { createProductUrl } from "@/lib/utils";
import { CartProduct } from "@/types/product";
import { ShoppingCartIcon as ShoppingCartIcon1, XMarkIcon } from "@heroicons/react/16/solid";
import { ShoppingCartIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { motion } from "motion/react";
import ProductImage from "@/components/ui/product-image";
import { PublicLink as Link } from "@/contexts/public-route-locale";
import { useId, useState, useTransition } from "react";
import { useLocale } from "next-intl";

export default function MiniCart() {
  const t = useShopT();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const { totalCount: count, isLoading } = useCart();

  return (
    <li
      className={"group relative ms-6 h-full"}
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.currentTarget.querySelector("a")?.focus();
          setOpen(false);
        }
      }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={(event) => {
        if (!event.currentTarget.contains(document.activeElement)) setOpen(false);
      }}
    >
      <Link href={"/cart"} aria-expanded={open} aria-controls={panelId}>
        <div
          data-shop-mini-cart-trigger
          className={clsx(
            "relative z-21 flex h-full cursor-pointer items-center px-3.5",
            "hover:text-primary hover:bg-[var(--color-bg)]",
            "group-hover:bg-[var(--color-bg)] group-hover:text-[var(--color-primary)]",
            count ? "bg-[var(--action-bg)] text-white" : "bg-[#424242]",
          )}
        >
          {count ? (
            <ShoppingCartIcon1 className={"me-1 h-5 w-5"} />
          ) : (
            <ShoppingCartIcon className={"me-1 h-5 w-5"} />
          )}
          {isLoading ? t("shopHome.cart") : t("shop.cartCount", { n: count })}
        </div>
      </Link>

      <CartPopover id={panelId} open={open} />
    </li>
  );
}

function CartPopover({ id, open }: { id: string; open: boolean }) {
  const t = useShopT();
  const { isLoading: loading, products } = useCart();
  return (
    <motion.div
      id={id}
      data-shop-mini-cart-panel
      inert={!open}
      aria-hidden={!open}
      className={
        "absolute top-full end-0 z-20 flex max-h-[500px] w-[320px] flex-col overflow-hidden bg-[var(--color-bg)] shadow-[0_2px_10px_rgba(0,0,0,0.15)]"
      }
      initial={{ height: 0 }}
      animate={{ height: open ? "auto" : 0 }}
    >
      {loading ? (
        <Loading style={{ padding: 50 }} />
      ) : products.length ? (
        <>
          <ProductList />
          <CartTotal />
        </>
      ) : (
        <div
          data-shop-mini-cart-empty
          className="py-[40px] text-center text-[var(--color-text-primary)]"
        >
          {t("shop.emptyCart")}
        </div>
      )}
    </motion.div>
  );
}

function ProductList() {
  const { products } = useCart();

  return (
    <ul data-shop-mini-cart-list className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
      {products.map((product) => (
        <ProductItem key={cartLineIdentity(product)} product={product} />
      ))}
    </ul>
  );
}

function ProductItem({ product }: { product: CartProduct }) {
  const t = useShopT();
  const { price } = useShopFormats();
  const locale = useLocale();
  const { removeFromCart } = useCart();
  const [isPending, startTransition] = useTransition();

  const linkUrl = createProductUrl({
    id: product.productId,
    slug: product.productSlug,
  });

  return (
    <li
      data-shop-mini-cart-item
      className={
        "border-primary group/product flex h-[80px] items-center justify-between border-b-1 text-[var(--color-text-primary)] last:border-b-0"
      }
    >
      <div className={"flex min-w-0 flex-1 items-center"}>
        {product.skuDeleted ? (
          <ProductImage
            src={product.pictureUrl}
            alt={product.fullName}
            width={60}
            height={60}
            className="size-[60px] object-scale-down"
          />
        ) : (
          <Link href={linkUrl}>
            <ProductImage
              src={product.pictureUrl}
              alt={product.fullName}
              width={60}
              height={60}
              className="size-[60px] object-scale-down"
            />
          </Link>
        )}
        {product.skuDeleted ? (
          <div className="me-3 ms-2.5 min-w-0 flex-1">
            <span
              title={product.fullName}
              data-mini-cart-product-name
              className="line-clamp-1 break-words"
            >
              {product.fullName}
            </span>
            <p className="mt-0.5 text-xs text-[var(--color-error)]">
              {localizeShopError(t, "规格已失效，请移除", locale)}
            </p>
          </div>
        ) : (
          <Link
            href={linkUrl}
            title={product.fullName}
            data-mini-cart-product-name
            className="hover:text-primary me-3 ms-2.5 line-clamp-2 min-w-0 flex-1 overflow-hidden whitespace-normal [text-overflow:ellipsis] [overflow-wrap:anywhere] duration-200"
          >
            {product.fullName}
          </Link>
        )}
      </div>
      <span className="shrink-0 whitespace-nowrap tabular-nums">
        {price(product.price)} x {product.quantity}
      </span>
      <button
        aria-label={t("shop.removeProduct", { name: product.fullName })}
        disabled={isPending}
        className={clsx(
          "ms-1.5 text-[var(--color-text-muted)] group-hover/product:opacity-100 focus-visible:opacity-100 hover:text-[var(--color-text-primary)]",
          product.skuDeleted ? "opacity-100" : "opacity-0",
          isPending ? "cursor-progress" : "cursor-pointer",
        )}
        onClick={() => {
          startTransition(async () => {
            try {
              await removeFromCart(product);
            } catch (e) {
              if (e instanceof Error) {
                shopDialog.alert(localizeShopError(t, e.message));
              }
            }
          });
        }}
      >
        <XMarkIcon className={"w-4"} />
      </button>
    </li>
  );
}

function CartTotal() {
  const t = useShopT();
  const { price, count } = useShopFormats();
  const { totalCount, totalAmount } = useCart();

  return (
    <div
      data-shop-mini-cart-total
      className="flex items-center justify-between gap-3 bg-[var(--color-bg-secondary)] px-5 py-[15px]"
    >
      <div>
        <div className={"text-[var(--color-text-muted)]"}>{count(totalCount)}</div>
        <div className={"text-primary -mt-1"}>
          <span className={"text-2xl"}>{price(totalAmount)}</span>
        </div>
      </div>
      <Link
        href="/cart"
        data-shop-mini-cart-checkout
        className="flex h-[40px] w-[130px] shrink-0 items-center justify-center bg-[var(--action-bg)] text-sm text-white transition-colors hover:bg-[var(--action-hover)]"
      >
        {t("shop.checkoutCart")}
      </Link>
    </div>
  );
}

"use client";

import Loading from "@/components/ui/loading";
import popup from "@/components/ui/popup";
import { useCart } from "@/contexts/cart-context";
import { createProductUrl, formatAmount } from "@/lib/utils";
import { CartProduct } from "@/types/product";
import { ShoppingCartIcon as ShoppingCartIcon1, XMarkIcon } from "@heroicons/react/16/solid";
import { ShoppingCartIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { motion } from "motion/react";
import ProductImage from "@/components/ui/product-image";
import Link from "next/link";
import { useId, useState, useTransition } from "react";

export default function MiniCart() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const { totalCount: count } = useCart();

  return (
    <li
      className={"group relative ml-6 h-full"}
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
          className={clsx(
            "relative z-21 flex h-full cursor-pointer items-center px-3.5",
            "hover:text-primary hover:bg-[var(--color-bg)]",
            "group-hover:bg-[var(--color-bg)] group-hover:text-[var(--color-primary)]",
            count ? "bg-[var(--action-bg)] text-white" : "bg-[#424242]",
          )}
        >
          {count ? (
            <ShoppingCartIcon1 className={"mr-1 h-5 w-5"} />
          ) : (
            <ShoppingCartIcon className={"mr-1 h-5 w-5"} />
          )}
          购物车（{count}）
        </div>
      </Link>

      <CartPopover id={panelId} open={open} count={count} />
    </li>
  );
}

function CartPopover({ id, open, count }: { id: string; open: boolean; count: number }) {
  const { isLoading: loading } = useCart();
  return (
    <motion.div
      id={id}
      inert={!open}
      aria-hidden={!open}
      className={
        "absolute top-full right-0 z-20 flex max-h-[500] w-[320] flex-col overflow-hidden bg-[var(--color-bg)] shadow-[0_2px_10px_rgba(0,0,0,0.15)]"
      }
      initial={{ height: 0 }}
      animate={{ height: open ? "auto" : 0 }}
    >
      {loading ? (
        <Loading style={{ padding: 50 }} />
      ) : count ? (
        <>
          <ProductList />
          <CartTotal />
        </>
      ) : (
        <div className={"py-[40] text-center text-[#424242]"}>购物车中还没有商品，赶紧选购吧！</div>
      )}
    </motion.div>
  );
}

function ProductList() {
  const { products } = useCart();

  return (
    <ul className={"flex-1 overflow-y-auto px-5"}>
      {products.map((product) => (
        <ProductItem key={product.skuId} product={product} />
      ))}
    </ul>
  );
}

function ProductItem({ product }: { product: CartProduct }) {
  const { removeFromCart } = useCart();
  const [isPending, startTransition] = useTransition();

  const linkUrl = createProductUrl({
    id: product.productId,
    slug: product.productSlug,
  });

  return (
    <li
      className={
        "border-primary group/product flex h-[80] items-center justify-between border-b-1 text-[#424242] last:border-b-0"
      }
    >
      <div className={"flex flex-1 items-center"}>
        <Link href={linkUrl}>
          <ProductImage
            src={product.pictureUrl}
            alt={product.fullName}
            width={60}
            height={60}
            className={"h-[60] w-[60] object-scale-down"}
          />
        </Link>
        <Link
          href={linkUrl}
          className={
            "hover:text-primary mr-5 ml-2.5 max-h-[65] flex-1 overflow-hidden duration-200"
          }
        >
          {product.fullName}
        </Link>
      </div>
      <span>
        {formatAmount(product.price)}元 x {product.quantity}
      </span>
      <button
        aria-label={`删除${product.fullName}`}
        disabled={isPending}
        className={clsx(
          "opacity-0 ml-1.5 text-[#757575] group-hover/product:opacity-100 focus-visible:opacity-100 hover:text-[#424242]",
          isPending ? "cursor-progress" : "cursor-pointer",
        )}
        onClick={() => {
          startTransition(async () => {
            try {
              await removeFromCart(product);
            } catch (e) {
              if (e instanceof Error) {
                popup.alert(e.message);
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
  const { totalCount, totalAmount } = useCart();

  return (
    <div className={"flex items-center justify-between bg-[#fafafa] p-[15_20]"}>
      <div>
        <div className={"text-[#757575]"}>共{totalCount}件商品</div>
        <div className={"text-primary -mt-1"}>
          <span className={"text-2xl"}>{formatAmount(totalAmount)}</span>元
        </div>
      </div>
      <Link
        href="/cart"
        className="flex h-[40px] w-[130px] items-center justify-center bg-[var(--action-bg)] text-sm text-white transition-colors hover:bg-[var(--action-hover)]"
      >
        去购物车结算
      </Link>
    </div>
  );
}

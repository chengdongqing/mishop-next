"use client";
import { useShopT } from "@/i18n/shop/client";

import { useCart } from "@/contexts/cart-context";
import useElementVisible from "@/hooks/useElementVisible";
import clsx from "clsx";
import Image from "next/image";
import Link from "next/link";

export default function ToolBar({ onlyToTop }: { onlyToTop?: boolean }) {
  return (
    <div data-shop-floating-tools className={"fixed end-0 bottom-[70] z-99"}>
      {!onlyToTop && <ToCartButton />}
      <ToTopButton />
    </div>
  );
}

function ToCartButton() {
  const t = useShopT();
  const { totalCount } = useCart();

  return (
    <ToolButton
      href="/cart"
      label={t("shopHome.cart")}
      iconUrl={"https://i8.mifile.cn/b2c-mimall-media/d7db56d1d850113f016c95e289e36efa.png"}
      iconHLUrl={"https://i8.mifile.cn/b2c-mimall-media/692a6c3b0a93a24f74a29c0f9d68ec71.png"}
      badge={totalCount}
      accessibleLabel={t("shop.cartCount", { n: totalCount })}
    />
  );
}

function ToTopButton() {
  const t = useShopT();
  const visible = useElementVisible(null, () => {
    return window.scrollY > 500;
  });

  if (!visible) {
    return null;
  }

  return (
    <ToolButton
      label={t("shopHome.backTop")}
      iconUrl={"https://i1.mifile.cn/f/i/2018/home/totop.png"}
      iconHLUrl={"https://i1.mifile.cn/f/i/2018/home/totop_hover.png"}
      className={"border-t-0"}
      onClick={() => {
        window.scrollTo(0, 0);
      }}
    />
  );
}

function ToolButton(props: {
  href?: string;
  iconUrl: string;
  iconHLUrl: string;
  label: string;
  badge?: number;
  accessibleLabel?: string;
  className?: string;
  onClick?: () => void;
}) {
  const className = clsx(
    "group relative flex h-[90] w-[82] cursor-pointer flex-col items-center justify-center border-1 border-[var(--color-border)] bg-[var(--color-bg)]",
    props.className,
  );
  const content = (
    <>
      <div className={"relative mb-2"}>
        <Image
          src={props.iconUrl}
          alt={""}
          width={30}
          height={30}
          unoptimized
          className={"duration-200 group-hover:opacity-0"}
        />
        <Image
          src={props.iconHLUrl}
          alt={""}
          width={30}
          height={30}
          unoptimized
          className={"absolute top-0 opacity-0 duration-200 group-hover:opacity-100"}
        />
      </div>
      <span
        className={
          "px-1 text-center text-sm leading-tight text-[var(--color-text-muted)] duration-200 group-hover:text-[var(--color-primary)]"
        }
      >
        {props.label}
      </span>

      {!!props.badge && (
        <div
          className={
            "absolute top-4.5 end-3.5 rounded-xl border-2 border-white bg-[var(--action-bg)] px-[5] text-[10px] text-white"
          }
        >
          {props.badge}
        </div>
      )}
    </>
  );
  return props.href ? (
    <Link
      href={props.href}
      className={className}
      title={props.label}
      aria-label={props.accessibleLabel ?? props.label}
    >
      {content}
    </Link>
  ) : (
    <button
      type="button"
      className={className}
      onClick={props.onClick}
      title={props.label}
      aria-label={props.accessibleLabel ?? props.label}
    >
      {content}
    </button>
  );
}

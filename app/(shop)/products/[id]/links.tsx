"use client";

import { isRegisteredTemplate } from "@/modules/products/presentation";
import { ButtonLink } from "@/components/ui/button";
import { DetailProduct } from "@/types/product";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PropsWithChildren } from "react";

export default function Links({ product }: { product: DetailProduct }) {
  const { id, slug } = product;
  const ref = slug ?? id;

  return (
    <div className={"flex items-center"}>
      {isRegisteredTemplate(product.detailMode, product.detailTemplate) && (
        <>
          <ProductLink href={`/products/${ref}`}>概述页</ProductLink>
          <Sep />
          <ProductLink href={`/products/${ref}/specs`}>参数页</ProductLink>
          <Sep />
        </>
      )}
      <ProductLink href={`/products/${id}/reviews`}>用户评价</ProductLink>
      <BuyNowButton id={id} available={product.skus.some((s) => s.stocks > 0)} />
    </div>
  );
}

function ProductLink({ children, href }: PropsWithChildren<{ href: string }>) {
  return (
    <Link href={href} className={"hover:text-primary cursor-pointer leading-[10px] text-[#616161]"}>
      {children}
    </Link>
  );
}

function BuyNowButton({ id, available }: { id: number; available: boolean }) {
  const pathname = usePathname();

  if (pathname.endsWith("/buy")) {
    return null;
  }

  return (
    <ButtonLink href={`/products/${id}/buy`} size={"small"} className="ml-2">
      {available ? "立即购买" : "查看商品"}
    </ButtonLink>
  );
}

function Sep() {
  return <span className={"mx-2 text-xs text-[var(--color-border)]"}>|</span>;
}

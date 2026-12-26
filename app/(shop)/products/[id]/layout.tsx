import { ProductProvider } from "@/contexts/product-context";
import { findProductDetails } from "@/modules/products/read";
import { Metadata } from "next";
import { notFound } from "next/navigation";
import { PropsWithChildren } from "react";
import Links from "./links";

/**
 * 动态生成SEO信息
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const product = await findProductDetails(id);

  return {
    title: product?.name,
    description: product?.description,
  };
}

/**
 * 将在首次访问时生成静态页面；导出`generateStaticParams`并返回空数组也可以
 * 导出`generateStaticParams`并返回参数列表，将在构建时直接生成对应具体商品的静态页面
 */
// export const dynamic = 'force-static';

export default async function ProductsLayout({
  children,
  params,
}: PropsWithChildren<{ params: Promise<{ id: string }> }>) {
  const { id } = await params;
  const product = await findProductDetails(id);

  if (!product) {
    notFound();
  }

  return (
    <>
      <div
        data-shop-product-header
        className={
          "sticky top-0 z-10 border-y border-[var(--color-border)] bg-[var(--color-bg)] shadow-[var(--shop-surface-shadow)]"
        }
      >
        <div
          className={
            "w-primary flex min-h-[65px] flex-wrap items-center justify-between gap-3 py-3"
          }
        >
          <h2 className={"min-w-0 font-semibold text-[var(--color-text-primary)] text-lg"}>
            {product.name}
          </h2>
          <Links product={product} />
        </div>
      </div>
      <ProductProvider product={product}>{children}</ProductProvider>
    </>
  );
}

import VisibilityGuard from "./visibility-guard";
import { ProductProvider } from "@/contexts/product-context";
import Links from "@/app/(shop)/products/[id]/links";
import PublicShopFrame from "../../_components/public-shop-frame";
import type { DetailProduct } from "@/types/product";
import type { Locale } from "@/types/common";
import type { PropsWithChildren } from "react";
export default function ProductFrame({
  product,
  locale,
  children,
}: PropsWithChildren<{ product: DetailProduct; locale: Locale }>) {
  return (
    <PublicShopFrame locale={locale} productIds={[product.id]} onDemand>
      <VisibilityGuard productId={product.id}>
        <ProductProvider product={product}>
          <div
            data-shop-product-header
            className="sticky top-0 z-10 border-y border-[var(--color-border)] bg-[var(--color-bg)] shadow-[var(--shop-surface-shadow)]"
          >
            <div className="w-primary flex min-h-[65px] flex-wrap items-center justify-between gap-3 py-3">
              <h2 className="min-w-0 font-semibold text-[var(--color-text-primary)] text-lg">
                {product.name}
              </h2>
              <Links product={product} />
            </div>
          </div>
          {children}
        </ProductProvider>
      </VisibilityGuard>
    </PublicShopFrame>
  );
}

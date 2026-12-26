import { orderSkuAttributes } from "@/modules/orders/sku-snapshot";
import { shopPrice } from "@/i18n/shop/messages";
import { createProductUrl } from "@/lib/utils";
import type { OrderItem } from "@/types/order";
import ProductImage from "@/components/ui/product-image";
import CustomizationSummary from "@/components/ui/customization-summary";
import Link from "next/link";

export default function ProductList({
  products,
  locale,
}: {
  products: OrderItem[];
  locale: string;
}) {
  return (
    <ul className="mb-[25px]">
      {products.map((product) => {
        const linkUrl = createProductUrl({ id: product.productId, slug: product.productSlug });
        const attributes = orderSkuAttributes(product.skuAttributes);
        return (
          <li
            key={product.id}
            className="border-primary flex flex-wrap items-start gap-4 border-b-1 py-3"
          >
            <Link href={linkUrl} target="_blank" className="shrink-0">
              <ProductImage
                src={product.pictureUrl}
                alt={product.productName + " " + product.skuName}
                width={80}
                height={80}
                className="size-[80px] object-contain"
              />
            </Link>
            <div className="min-w-0 flex-1">
              <Link
                href={linkUrl}
                target="_blank"
                className="hover:text-primary break-words duration-200"
              >
                {product.productName} {product.skuName}
              </Link>
              {attributes && (
                <p className="mt-1 text-xs text-[var(--color-text-muted)]">{attributes}</p>
              )}
              {product.customization && (
                <CustomizationSummary
                  display={product.customization.display}
                  photoIds={product.customizationPhotoIds}
                  effectPreviewUrl={product.customizationEffectPreviewUrl}
                  feePerUnit={product.customizationFee}
                  quantity={product.quantity}
                  locale={locale}
                />
              )}
            </div>
            <span className="shrink-0 text-end">
              {shopPrice(locale, product.price)} x {product.quantity}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

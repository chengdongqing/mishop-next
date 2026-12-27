import { useShopFormats } from "@/i18n/shop/client";
import { useShopT } from "@/i18n/shop/client";
import { createProductUrl } from "@/lib/utils";
import { CartProduct } from "@/types/product";
import ProductImage from "@/components/ui/product-image";
import CustomizationSummary from "@/components/ui/customization-summary";
import { useLocale } from "next-intl";
import Link from "next/link";
import Title from "./title";

export default function CheckoutProducts({ products }: { products: CartProduct[] }) {
  const t = useShopT();
  return (
    <section>
      <Title>{t("shop.productInfo")}</Title>
      <ul>
        {products.map((product) => (
          <ProductItem key={product.id} product={product} />
        ))}
      </ul>
    </section>
  );
}

function ProductItem({ product }: { product: CartProduct }) {
  const { price } = useShopFormats();
  const locale = useLocale();
  return (
    <li
      className={
        "flex items-center gap-3 border-b border-[var(--color-border)] py-4 text-[var(--color-text-primary)] last:border-b-0"
      }
    >
      <div className={"flex min-w-0 flex-1 items-center gap-x-4"}>
        <ProductImage
          src={product.pictureUrl}
          alt={product.fullName}
          width={64}
          height={64}
          className={"size-16 shrink-0 rounded-lg bg-white object-contain"}
        />
        <div className="min-w-0 flex-1">
          <Link
            href={createProductUrl({ id: product.productId, slug: product.productSlug })}
            target="_blank"
            className="hover:text-primary cursor-pointer [overflow-wrap:anywhere] duration-200"
          >
            {product.fullName}
          </Link>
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
      </div>
      <div className={"w-[200px] shrink-0 text-end"}>
        {price(product.price)} x {product.quantity}
        {product.ordinaryPrice && product.flashItemId && (
          <del className="block text-xs text-[var(--color-text-muted)]">
            {price(product.ordinaryPrice)}
          </del>
        )}
      </div>
      <div className={"text-primary w-[300px] shrink-0 text-end shop-price"}>
        {price(product.subtotal)}
      </div>
    </li>
  );
}

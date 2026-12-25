import { useShopFormats } from "@/i18n/shop/client";
import { useShopT } from "@/i18n/shop/client";
import { createProductUrl } from "@/lib/utils";
import { CartProduct } from "@/types/product";
import ProductImage from "@/components/ui/product-image";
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
        <Link
          href={createProductUrl({
            id: product.productId,
            slug: product.productSlug,
          })}
          target={"_blank"}
          className={"hover:text-primary min-w-0 break-words cursor-pointer duration-200"}
        >
          <div>
            {product.fullName}
            {product.customization && (
              <div className="mt-1 text-xs text-neutral-600">
                {product.customization.display.map((entry, index) => (
                  <p key={index}>
                    {entry.label}: {entry.value}
                  </p>
                ))}
              </div>
            )}
          </div>
        </Link>
      </div>
      <div className={"w-[200] text-end"}>
        {price(product.price)} x {product.quantity}
      </div>
      <div className={"text-primary w-[300] text-end shop-price"}>{price(product.subtotal)}</div>
    </li>
  );
}

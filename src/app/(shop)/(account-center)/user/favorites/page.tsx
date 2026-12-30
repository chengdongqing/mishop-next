import { shopPrice } from "@/i18n/shop/messages";
import { getLocale } from "next-intl/server";
import { getShopT } from "@/i18n/shop/server";
import Button, { ButtonLink } from "@/components/ui/button";
import { Empty, UserPanelHeading } from "@/components/ui/user-layout";
import { favoriteProducts } from "@/lib/schema";
import { createProductUrl } from "@/lib/utils";
import { deleteFavoriteProduct, findFavoriteProducts } from "@/services/favorite-products";

import { Metadata } from "next";
import ProductImage from "@/components/ui/product-image";
import Link from "next/link";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getShopT())("shopHome.favorites") };
}

export default async function FavoriteProductsPage() {
  const title = (await getShopT())("shopHome.favorites");
  const t = await getShopT();
  const products = await findFavoriteProducts(await getLocale());

  return (
    <>
      <UserPanelHeading title={title} />
      {products.length ? (
        <div className={"grid grid-cols-3 gap-3"}>
          {products.map((product) => (
            <ProductItem key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <Empty>{t("shopHome.emptyFavorites")}</Empty>
      )}
    </>
  );
}

async function ProductItem({ product }: { product: typeof favoriteProducts.$inferSelect }) {
  const t = await getShopT();
  const productUrl = createProductUrl({
    id: product.productId,
    slug: product.productSlug,
  });

  return (
    <div className={"shop-card group min-w-0 p-4 text-start"}>
      <Link className={"cursor-pointer"} href={productUrl} target={"_blank"}>
        <ProductImage
          src={product.pictureUrl}
          alt={product.productName}
          width={200}
          height={200}
          className={
            "mx-auto block aspect-square w-full max-w-[200px] rounded-lg bg-white object-contain"
          }
        />
        <h4 className={"hover:text-primary mt-3 line-clamp-2 font-medium"}>
          {product.productName} {product.skuName}
        </h4>
      </Link>
      <span className={"text-primary shop-price mt-1"}>
        {shopPrice(await getLocale(), product.price)}
      </span>
      <div className={"mt-5 flex flex-wrap gap-2"}>
        <Button
          outlined
          gray
          size="small"
          className="min-w-24 flex-1"
          onClick={async () => {
            "use server";
            await deleteFavoriteProduct(product.productId);
          }}
        >
          {t("shopHome.delete")}
        </Button>
        <ButtonLink href={productUrl} target={"_blank"} size="small" className="min-w-24 flex-1">
          {t("shopHome.viewDetails")}
        </ButtonLink>
      </div>
    </div>
  );
}

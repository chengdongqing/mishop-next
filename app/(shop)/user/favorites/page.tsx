import Button, { ButtonLink } from "@/components/ui/button";
import UserLayout, { Empty } from "@/components/ui/user-layout";
import { favoriteProducts } from "@/lib/schema";
import { createProductUrl, formatAmount } from "@/lib/utils";
import { deleteFavoriteProduct, findFavoriteProducts } from "@/services/favorite-products";

import { Metadata } from "next";
import ProductImage from "@/components/ui/product-image";
import Link from "next/link";

const title = "喜欢的商品";

export const metadata: Metadata = {
  title,
};

export default async function FavoriteProductsPage() {
  const products = await findFavoriteProducts();

  return (
    <UserLayout label={title} title={title}>
      {products.length ? (
        <div className={"grid grid-cols-3"}>
          {products.map((product) => (
            <ProductItem key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <Empty>您暂未收藏任何商品。</Empty>
      )}
    </UserLayout>
  );
}

function ProductItem({ product }: { product: typeof favoriteProducts.$inferSelect }) {
  const productUrl = createProductUrl({
    id: product.productId,
    slug: product.productSlug,
  });

  return (
    <div className={"border-primary group border-b-1 pt-[40] pb-5 text-center"}>
      <Link className={"cursor-pointer"} href={productUrl} target={"_blank"}>
        <ProductImage
          src={product.pictureUrl}
          alt={product.productName}
          width={200}
          height={200}
          className={"inline-block h-[200] w-[200] object-scale-down"}
        />
        <h4 className={"hover:text-primary mt-2.5 text-ellipsis"}>
          {product.productName} {product.skuName}
        </h4>
      </Link>
      <span className={"text-primary mt-1"}>{formatAmount(product.price)}元</span>
      <div
        className={
          "mt-[36] flex justify-center gap-x-[14] opacity-0 duration-200 group-hover:opacity-100 group-focus-within:opacity-100"
        }
      >
        <Button
          outlined
          gray
          size="small"
          className="w-[110px]"
          onClick={async () => {
            "use server";
            await deleteFavoriteProduct(product.productId);
          }}
        >
          删除
        </Button>
        <ButtonLink href={productUrl} target={"_blank"} size="small" className="w-[110px]">
          查看详情
        </ButtonLink>
      </div>
    </div>
  );
}

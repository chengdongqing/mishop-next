"use client";
import { useShopT } from "@/i18n/shop/client";

import ShopSkeleton from "@/components/ui/shop-skeleton";
import MiniHeader from "@/components/layout/mini-header";
import RecommendProducts from "@/components/ui/recommend-products";
import { useCart } from "@/contexts/cart-context";
import CartBar from "./cart-bar";
import EmptyCart from "./empty";
import ProductTable from "./product-table";

export default function Cart() {
  const t = useShopT();
  const { products, isLoading } = useCart();
  const isEmpty = !products.length;

  return (
    <>
      <MiniHeader title={t("shop.cartTitle")} extra={!isEmpty && t("shop.cartHint")} />
      <div className={"bg-primary py-[38]"}>
        <div className={"w-primary"}>
          {isLoading ? (
            <ShopSkeleton variant="cart" contentOnly />
          ) : (
            <CartContent isEmpty={isEmpty} />
          )}
        </div>
      </div>
    </>
  );
}

function CartContent({ isEmpty }: { isEmpty: boolean }) {
  const t = useShopT();
  return (
    <>
      {isEmpty ? (
        <EmptyCart />
      ) : (
        <>
          <ProductTable />
          <CartBar />
        </>
      )}

      <RecommendProducts
        type={"grid"}
        size={isEmpty ? 20 : 10}
        title={isEmpty ? t("shop.recommend") : t("shop.alsoBought")}
      />
    </>
  );
}

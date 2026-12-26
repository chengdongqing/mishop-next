"use client";
import { useShopT } from "@/i18n/shop/client";

import ShopSkeleton from "@/components/ui/shop-skeleton";
import { CartFrame } from "./cart-frame";
import RecommendProducts from "@/components/ui/recommend-products";
import { useCart } from "@/contexts/cart-context";
import CartBar from "./cart-bar";
import EmptyCart from "./empty";
import ProductTable from "./product-table";

export default function Cart() {
  const { products, isLoading } = useCart();
  const isEmpty = !products.length;

  return (
    <CartFrame>
      {isLoading ? <ShopSkeleton variant="cart" contentOnly /> : <CartContent isEmpty={isEmpty} />}
    </CartFrame>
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

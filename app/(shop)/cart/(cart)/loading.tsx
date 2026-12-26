import ShopSkeleton from "@/components/ui/shop-skeleton";
import { CartFrame } from "../cart-frame";

export default function Loading() {
  return (
    <CartFrame>
      <ShopSkeleton variant="cart" contentOnly />
    </CartFrame>
  );
}

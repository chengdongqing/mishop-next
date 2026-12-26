import ShopSkeleton from "@/components/ui/shop-skeleton";
import { CheckoutFrame } from "../cart-frame";

export default function Loading() {
  return (
    <CheckoutFrame>
      <ShopSkeleton variant="checkout" contentOnly />
    </CheckoutFrame>
  );
}

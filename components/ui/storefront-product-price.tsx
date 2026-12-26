import type { ReactNode } from "react";
import Decimal from "decimal.js";
import { useShopFormats } from "@/i18n/shop/client";
import { productCardStyles as styles } from "./storefront-product-card";

export default function StorefrontProductPrice({
  amount,
  original,
  children,
}: {
  amount: string;
  original?: string | null;
  children?: ReactNode;
}) {
  const { price } = useShopFormats();
  return (
    <div className={styles.prices}>
      <span className={styles.currentPrice}>{children ?? price(amount)}</span>
      {original && new Decimal(original).gt(amount) && (
        <del className={styles.previousPrice}>{price(original)}</del>
      )}
    </div>
  );
}

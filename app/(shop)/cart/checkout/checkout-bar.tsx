import { useShopT } from "@/i18n/shop/client";
import openAddressFormPopup from "@/app/(shop)/user/addresses/form";
import type { CartProduct } from "@/types/product";
import Button from "@/components/ui/button";
import popup from "@/components/ui/popup";
import { useCart } from "@/contexts/cart-context";
import { displayAddress } from "@/lib/utils";
import { createOrder } from "@/services/orders";
import { ShippingAddress } from "@/types/user";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

export default function CheckoutBar({
  address,
  products,
}: {
  products: CartProduct[];
  address: ShippingAddress | null;
}) {
  const t = useShopT();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { reloadCart } = useCart();

  return (
    <section
      className={
        "mx-[-32px] flex flex-wrap items-center justify-between gap-4 border-t border-[var(--color-border)] p-[20px_32px]"
      }
    >
      <div className={"text-sm text-[var(--color-text-primary)]"}>
        {!!address && (
          <>
            <span>
              {address.recipientName} {address.recipientPhone}
              <br />
              {displayAddress(address.city)} {address.address}
            </span>
            <button
              type="button"
              onClick={() => openAddressFormPopup(address, t)}
              className={"text-primary ms-2 cursor-pointer"}
            >
              {t("shop.edit")}
            </button>
          </>
        )}
      </div>
      <div className={"flex flex-wrap gap-x-3 gap-y-2"}>
        <Button outlined gray onClick={() => router.push("/cart")}>
          {t("shop.backCart")}
        </Button>
        <Button
          loading={isPending}
          onClick={() => {
            if (!address) {
              popup.alert(t("shop.selectAddress"));
              return;
            }

            startTransition(async () => {
              const res = await createOrder(
                address.id,
                products.map(({ id, skuId, quantity, price, lineKey, attributeRevision }) => ({
                  id,
                  skuId,
                  quantity,
                  price,
                  lineKey,
                  attributeRevision,
                })),
              );
              if (res.ok) {
                void reloadCart();
                router.replace(`/orders/pay?id=${res.data}`);
              } else {
                popup.alert(res.error);
              }
            });
          }}
        >
          {t("shop.placeOrder")}
        </Button>
      </div>
    </section>
  );
}

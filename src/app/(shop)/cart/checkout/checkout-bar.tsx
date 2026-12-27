import { needsCartReconfirmation } from "@/modules/cart/checkout-feedback";
import { useLocale } from "next-intl";
import { localizeShopError } from "@/i18n/shop/errors";
import { useShopT } from "@/i18n/shop/client";
import openAddressFormPopup from "@/app/(shop)/(account-center)/user/addresses/form";
import type { CartProduct } from "@/types/product";
import Button from "@/components/ui/button";
import shopDialog from "@/components/ui/shop-dialog";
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
  const locale = useLocale();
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
              shopDialog.alert(t("shop.selectAddress"));
              return;
            }

            startTransition(async () => {
              const res = await createOrder(
                address.id,
                products.map(
                  ({ id, skuId, quantity, price, lineKey, attributeRevision, flashItemId }) => ({
                    id,
                    skuId,
                    quantity,
                    price,
                    lineKey,
                    attributeRevision,
                    flashItemId,
                  }),
                ),
              );
              if (res.ok) {
                void reloadCart();
                router.replace(`/orders/pay?id=${res.data}`);
              } else {
                shopDialog.alert(
                  localizeShopError(t, res.error, locale),
                  needsCartReconfirmation(res.error)
                    ? () => {
                        void reloadCart();
                        router.replace("/cart?checkout=changed");
                      }
                    : undefined,
                );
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

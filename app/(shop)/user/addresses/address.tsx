"use client";
import { useShopT } from "@/i18n/shop/client";

import shopDialog from "@/components/ui/shop-dialog";
import { displayAddress } from "@/lib/utils";
import { deleteShippingAddress } from "@/services/shipping-address";
import { ShippingAddress } from "@/types/user";
import clsx from "clsx";
import openAddressFormPopup from "./form";

export default function AddressBox({
  address,
  active,
  allowDelete = true,
  onClickAction,
  onEditAction,
}: {
  address: ShippingAddress;
  active?: boolean;
  allowDelete?: boolean;
  onClickAction?: () => void;
  onEditAction?: (address: ShippingAddress) => void;
}) {
  const t = useShopT();
  return (
    <li
      className={clsx(
        "shop-address-card group relative h-[178] border-1 p-[16_24] leading-[22px] text-[var(--color-text-secondary)] duration-200",
        active
          ? "border-[var(--color-primary)]"
          : "border-primary hover:border-[var(--control-border)]",
      )}
    >
      {onClickAction && (
        <button
          type="button"
          aria-label={t("shopHome.chooseAddress", {
            address: [
              address.recipientName,
              address.recipientPhone,
              displayAddress(address.city),
              address.address,
            ].join(" "),
          })}
          aria-pressed={!!active}
          className="absolute inset-0 cursor-pointer focus-visible:-outline-offset-4"
          onClick={onClickAction}
        />
      )}
      <div className={"mb-2.5 flex items-center justify-between"}>
        <span className={"text-lg text-[var(--color-text-primary)]"}>{address.recipientName}</span>
        <span className={"text-[var(--color-text-muted)]"}>{address.label}</span>
      </div>
      <div>{address.recipientPhone}</div>
      <div>
        {displayAddress(address.city)}
        <br />
        {address.address}
      </div>
      <div
        className={
          "absolute end-6 bottom-2.5 flex gap-x-2.5 text-[var(--action-text)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
        }
      >
        <button
          className={"cursor-pointer"}
          type="button"
          aria-label={t("shopHome.editAddressFor", { name: address.recipientName })}
          onClick={() => (onEditAction ? onEditAction(address) : openAddressFormPopup(address, t))}
        >
          {t("shopHome.edit")}
        </button>
        {allowDelete && (
          <button
            className={"cursor-pointer"}
            type="button"
            aria-label={t("shopHome.deleteAddressFor", { name: address.recipientName })}
            onClick={() => {
              shopDialog.confirm(t("shopHome.deleteAddressAsk"), {
                okText: t("shopHome.confirm"),
                cancelText: t("shopHome.cancel"),
                async onOk() {
                  await deleteShippingAddress(address.id);
                },
              });
            }}
          >
            {t("shopHome.delete")}
          </button>
        )}
      </div>
    </li>
  );
}

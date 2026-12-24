"use client";

import popup from "@/components/ui/popup";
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
}: {
  address: ShippingAddress;
  active?: boolean;
  allowDelete?: boolean;
  onClickAction?: () => void;
}) {
  return (
    <li
      className={clsx(
        "group relative h-[178] border-1 p-[16_24] leading-[22px] text-[var(--color-text-secondary)] duration-200",
        active ? "border-[var(--color-primary)]" : "border-primary hover:border-[#b0b0b0]",
      )}
    >
      {onClickAction && (
        <button
          type="button"
          aria-label={`选择收货地址 ${address.recipientName} ${address.recipientPhone} ${displayAddress(address.city)} ${address.address}`}
          aria-pressed={!!active}
          className="absolute inset-0 cursor-pointer focus-visible:-outline-offset-4"
          onClick={onClickAction}
        />
      )}
      <div className={"mb-2.5 flex items-center justify-between"}>
        <span className={"text-lg text-[#333]"}>{address.recipientName}</span>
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
          "absolute right-6 bottom-2.5 flex gap-x-2.5 text-[var(--action-text)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
        }
      >
        <button
          className={"cursor-pointer"}
          type="button"
          aria-label={`修改${address.recipientName}的收货地址`}
          onClick={() => openAddressFormPopup(address)}
        >
          修改
        </button>
        {allowDelete && (
          <button
            className={"cursor-pointer"}
            type="button"
            aria-label={`删除${address.recipientName}的收货地址`}
            onClick={() => {
              popup.confirm("确定删除该地址吗？", {
                async onOk() {
                  await deleteShippingAddress(address.id);
                },
              });
            }}
          >
            删除
          </button>
        )}
      </div>
    </li>
  );
}

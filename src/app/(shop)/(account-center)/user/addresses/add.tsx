"use client";
import { useShopT } from "@/i18n/shop/client";

import { PlusCircleIcon } from "@heroicons/react/16/solid";
import openAddressFormPopup from "./form";

export default function AddBox({ onAddAction }: { onAddAction?: () => void } = {}) {
  const t = useShopT();
  return (
    <li>
      <button
        type="button"
        className="shop-address-card border-primary flex h-[178px] w-full cursor-pointer flex-col items-center justify-center border text-[var(--color-text-secondary)] duration-200 hover:border-[var(--control-border)] focus-visible:-outline-offset-4"
        onClick={() => (onAddAction ? onAddAction() : openAddressFormPopup(undefined, t))}
      >
        <PlusCircleIcon
          aria-hidden="true"
          className="mb-2 w-[35px] text-[var(--color-text-muted)]"
        />
        {t("shopHome.addNewAddress")}
      </button>
    </li>
  );
}

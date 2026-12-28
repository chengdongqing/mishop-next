import { useShopT } from "@/i18n/shop/client";
import AddBox from "@/app/(shop)/(account-center)/user/addresses/add";
import AddressBox from "@/app/(shop)/(account-center)/user/addresses/address";
import Button from "@/components/ui/button";
import useElementVisible from "@/hooks/useElementVisible";
import useToggle from "@/hooks/useToggle";
import { displayAddress } from "@/lib/utils";
import { ShippingAddress } from "@/types/user";
import { ChevronDownIcon } from "@heroicons/react/16/solid";
import clsx from "clsx";

import { useRef, type RefObject } from "react";
import Title from "./title";

interface Props {
  addresses: ShippingAddress[];
  value: ShippingAddress | null;
  onChange: (value: ShippingAddress) => void;
  compact?: boolean;
  onAddAction?: () => void;
  onEditAction?: (address: ShippingAddress) => void;
}

export default function CheckoutAddresses({
  addresses,
  value,
  onChange,
  compact = false,
  onAddAction,
  onEditAction,
}: Props) {
  const t = useShopT();
  const [expanded, onToggle] = useToggle();
  const firstRow = addresses.slice(0, 4);
  if (value && !firstRow.some((item) => item.id === value.id)) firstRow[3] = value;
  const visible = expanded ? addresses : firstRow;
  const containerRef = useRef<HTMLElement | null>(null);

  return (
    <>
      <section className={"mb-[30] scroll-mt-2"} ref={containerRef}>
        <Title>{t("shop.shippingAddress")}</Title>
        <ul
          id="checkout-addresses"
          className={clsx("grid gap-4", compact ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-4")}
        >
          {visible.map((address) => (
            <AddressBox
              key={address.id}
              address={address}
              active={address.id === value?.id}
              allowDelete={false}
              onClickAction={() => onChange(address)}
              onEditAction={onEditAction}
            />
          ))}
          {(expanded || addresses.length < 4) && <AddBox onAddAction={onAddAction} />}
        </ul>
        {addresses.length >= 4 && <ExpandButton expanded={expanded} onToggle={onToggle} />}
      </section>

      {!compact && !value && addresses.length > 0 && (
        <AddressTopBar
          address={addresses[0]}
          containerRef={containerRef}
          onSelect={() => {
            onChange(addresses[0]);

            containerRef.current?.scrollIntoView({
              behavior: "smooth",
            });
          }}
        />
      )}
    </>
  );
}

function ExpandButton({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  const t = useShopT();
  return (
    <button
      className={
        "shop-option mt-4 flex h-[44px] w-full cursor-pointer items-center justify-center bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)]"
      }
      type="button"
      aria-controls="checkout-addresses"
      aria-expanded={expanded}
      onClick={onToggle}
    >
      {expanded ? t("shop.lessAddresses") : t("shop.moreAddresses")}
      <ChevronDownIcon
        className={clsx("w-6 duration-200", {
          "rotate-180": expanded,
        })}
      />
    </button>
  );
}

function AddressTopBar({
  address,
  containerRef,
  onSelect,
}: {
  address: ShippingAddress;
  containerRef: RefObject<HTMLElement | null>;
  onSelect: () => void;
}) {
  const t = useShopT();
  const visible = useElementVisible(containerRef, (rect) => !!rect && rect.bottom <= 8);

  if (!visible) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 top-2 z-40">
      <div
        data-shop-checkout-address-bar
        className="w-primary pointer-events-auto flex min-h-[64px] items-center justify-between gap-4 py-3 text-sm"
      >
        <div className="flex min-w-0 flex-wrap gap-x-2 break-words">
          <span>{address.recipientName}</span>
          <span>{address.recipientPhone}</span>
          <span>
            {displayAddress(address.city)} {address.address}
          </span>
        </div>
        <Button className="shrink-0" onClick={onSelect}>
          {t("shop.chooseAddress")}
        </Button>
      </div>
    </div>
  );
}

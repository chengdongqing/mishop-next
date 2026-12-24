import AddBox from "@/app/(shop)/user/addresses/add";
import AddressBox from "@/app/(shop)/user/addresses/address";
import Button from "@/components/ui/button";
import useElementVisible from "@/hooks/useElementVisible";
import useToggle from "@/hooks/useToggle";
import { displayAddress } from "@/lib/utils";
import { ShippingAddress } from "@/types/user";
import { ChevronDownIcon } from "@heroicons/react/16/solid";
import clsx from "clsx";

import { useRef } from "react";
import Title from "./title";

interface Props {
  addresses: ShippingAddress[];
  value: ShippingAddress | null;
  onChange: (value: ShippingAddress) => void;
}

export default function CheckoutAddresses({ addresses, value, onChange }: Props) {
  const [expanded, onToggle] = useToggle();
  const firstRow = addresses.slice(0, 4);
  if (value && !firstRow.some((item) => item.id === value.id)) firstRow[3] = value;
  const visible = expanded ? addresses : firstRow;
  const containerRef = useRef<HTMLElement | null>(null);

  return (
    <>
      <section className={"mb-[30]"} ref={containerRef}>
        <Title>收货地址</Title>
        <ul id="checkout-addresses" className="grid grid-cols-4 gap-4">
          {visible.map((address) => (
            <AddressBox
              key={address.id}
              address={address}
              active={address.id === value?.id}
              allowDelete={false}
              onClickAction={() => onChange(address)}
            />
          ))}
          {(expanded || addresses.length < 4) && <AddBox />}
        </ul>
        {addresses.length >= 4 && <ExpandButton expanded={expanded} onToggle={onToggle} />}
      </section>

      {!value && addresses.length > 0 && (
        <AddressTopBar
          address={addresses[0]}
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
  return (
    <button
      className={
        "mt-5 flex h-[50] w-full cursor-pointer items-center justify-center bg-[#eee] text-[#424242]"
      }
      type="button"
      aria-controls="checkout-addresses"
      aria-expanded={expanded}
      onClick={onToggle}
    >
      {expanded ? "收起更多地址" : "显示更多地址或添加新地址"}
      <ChevronDownIcon
        className={clsx("w-6 duration-200", {
          "rotate-180": expanded,
        })}
      />
    </button>
  );
}

function AddressTopBar({ address, onSelect }: { address: ShippingAddress; onSelect: () => void }) {
  const visible = useElementVisible(null, () => {
    return window.scrollY > 300;
  });

  if (!visible) {
    return null;
  }

  return (
    <div
      className={
        "fixed top-0 right-0 left-0 z-20 bg-[var(--color-bg)] shadow-[0_3px_6px_#0000001a]"
      }
    >
      <div className={"w-primary flex h-[70] items-center justify-between"}>
        <div className={"flex gap-x-1"}>
          <span>{address.recipientName}</span>
          <span>{address.recipientPhone}</span>
          <span>
            {displayAddress(address.city)} {address.address}
          </span>
        </div>
        <Button onClick={onSelect}>选择该收货地址</Button>
      </div>
    </div>
  );
}

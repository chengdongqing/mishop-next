"use client";
import { FormInput } from "@/components/ui/form-fields";
import { useShopT } from "@/i18n/shop/client";

import { MinusIcon, PlusIcon } from "@heroicons/react/16/solid";
import { useState } from "react";
import clsx from "clsx";
import styles from "./styles.module.css";

const adjustClass =
  "flex h-full flex-1 cursor-pointer items-center justify-center text-[var(--color-text-secondary)] transition-all duration-300 enabled:hover:bg-[var(--color-border)] disabled:cursor-not-allowed disabled:bg-[var(--control-disabled-bg)] disabled:text-[var(--control-disabled-text)]";

interface NumberInputProps {
  value?: number;
  min?: number;
  max?: number;
  storefrontStyle?: boolean;
  labels?: { decrease: string; increase: string; quantity: string };

  onChange?(value: number): void;
}

export default function NumberInput({
  value = 0,
  min = 0,
  max = Number.MAX_VALUE,
  onChange,
  storefrontStyle,
  labels,
}: NumberInputProps) {
  const t = useShopT();
  const [empty, setEmpty] = useState(false);
  function handleChange(val: number) {
    if (val >= min && val <= max) {
      onChange?.(val);
    }
  }

  return (
    <div
      className={clsx(
        "flex h-[var(--control-height)] w-[150px] items-center border border-[var(--color-border)] bg-[var(--color-bg)] focus-within:outline-[length:var(--focus-width)] focus-within:outline-[var(--color-focus)] focus-within:outline-offset-1",
        styles.container,
        storefrontStyle && styles.storefrontControl,
      )}
    >
      <button
        type="button"
        className={adjustClass}
        aria-label={labels?.decrease ?? t("shopHome.decrease")}
        disabled={value <= min}
        onClick={() => {
          handleChange(value - 1);
        }}
      >
        <MinusIcon className={"w-4"} />
      </button>
      <FormInput
        variant="borderless"
        type={"number"}
        aria-label={labels?.quantity ?? t("shopHome.quantity")}
        min={min}
        max={max}
        value={empty ? "" : value}
        onBlur={() => setEmpty(false)}
        className={clsx(
          styles.input,
          "h-full w-[72px] border-0 text-center text-[16px] text-[var(--color-text-primary)] outline-none",
        )}
        onChange={(e) => {
          setEmpty(e.target.value === "");
          if (!e.target.value) return;
          const val = Number(e.target.value);
          if (Number.isInteger(val) && val >= 0) {
            handleChange(val);
          }
        }}
      />
      <button
        type="button"
        className={adjustClass}
        aria-label={labels?.increase ?? t("shopHome.increase")}
        disabled={value >= max}
        onClick={() => {
          handleChange(value + 1);
        }}
      >
        <PlusIcon className={"w-4"} />
      </button>
    </div>
  );
}

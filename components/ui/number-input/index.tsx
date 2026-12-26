"use client";
import { useShopT } from "@/i18n/shop/client";

import { MinusIcon, PlusIcon } from "@heroicons/react/16/solid";
import { useState } from "react";
import clsx from "clsx";
import styles from "./styles.module.css";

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
    <div className={clsx(styles.container, storefrontStyle && styles.storefrontControl)}>
      <button
        type="button"
        aria-label={labels?.decrease ?? t("shopHome.decrease")}
        disabled={value <= min}
        onClick={() => {
          handleChange(value - 1);
        }}
      >
        <MinusIcon className={"w-4"} />
      </button>
      <input
        type={"number"}
        aria-label={labels?.quantity ?? t("shopHome.quantity")}
        min={min}
        max={max}
        value={empty ? "" : value}
        onBlur={() => setEmpty(false)}
        className={styles.input}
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

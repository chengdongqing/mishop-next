"use client";

import Input from "@/components/ui/input";
import type { createShopT } from "@/i18n/shop/messages";
import { useState } from "react";

const presets = [
  "shopHome.addressTagHome",
  "shopHome.addressTagCompany",
  "shopHome.addressTagSchool",
] as const;

export default function AddressLabelField({
  t,
  initialLabel,
  disabled = false,
  error = false,
}: {
  t: ReturnType<typeof createShopT>;
  initialLabel?: string | null;
  disabled?: boolean;
  error?: boolean;
}) {
  const [value, setValue] = useState(initialLabel ?? "");
  return (
    <div className="flex flex-col gap-2">
      <Input
        name="label"
        placeholder={t("shopHome.addressTag")}
        value={value}
        onChange={setValue}
        maxLength={10}
        disabled={disabled}
        error={error}
        aria-describedby="label-error"
      />
      <div
        role="group"
        aria-label={t("shopHome.addressTagPresets")}
        className="flex flex-wrap items-center gap-2"
      >
        {presets.map((key) => {
          const label = t(key);
          return (
            <button
              key={key}
              type="button"
              aria-pressed={value === label}
              disabled={disabled}
              onClick={() => setValue(label)}
              className="shop-option min-h-8 min-w-12 cursor-pointer rounded-md border border-[var(--color-border)] px-3 py-1 text-xs text-[var(--color-text-secondary)] transition-colors enabled:hover:border-[var(--action-text)] enabled:hover:text-[var(--action-text)] aria-pressed:border-[var(--action-text)] aria-pressed:bg-[var(--color-bg-secondary)] aria-pressed:text-[var(--action-text)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

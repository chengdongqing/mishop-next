"use client";
import { createShopT } from "@/i18n/shop/messages";
import CloseIcon from "@/components/ui/close-icon";
import { displayAddress } from "@/lib/utils";
import { CityItem } from "@/types/user";
import clsx from "clsx";
import { useId, useLayoutEffect, useRef, useState } from "react";
import cities, { City } from "./cities";

interface CitySelectorProps {
  t?: ReturnType<typeof createShopT>;
  value?: CityItem[];
  placeholder?: string;
  name?: string;
  required?: boolean;
  error?: boolean;
  "aria-describedby"?: string;
  ariaDescribedby?: string;
  onChange?(values: CityItem[]): void;
}
function childrenFor(path: CityItem[]): City[] {
  let options = cities;
  for (const item of path)
    options = options.find((city) => city.code === item.code)?.children ?? [];
  return options;
}

export default function CityPicker({
  value: propValue = [],
  t = createShopT("zh-CN"),
  placeholder = t("shopHome.city"),
  name,
  required,
  error,
  ariaDescribedby,
  "aria-describedby": describedBy,
  onChange,
}: CitySelectorProps) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState<CityItem[]>(propValue);
  const [draft, setDraft] = useState<CityItem[]>(propValue);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const level = draft.length === 3 ? 2 : draft.length;
  const path = draft.slice(0, level);
  const options = childrenFor(path);
  const tips = [t("shopHome.province"), t("shopHome.cityRegion"), t("shopHome.district")][level];
  // Focus the next set of choices after opening or selecting a level.
  useLayoutEffect(() => {
    if (open) panel.current?.querySelector<HTMLButtonElement>("[data-city-choice]")?.focus();
  }, [open, draft.length]);
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  function choose(item: City) {
    const next = [...path, { name: item.name, code: item.code }];
    setDraft(next);
    if (next.length >= 3 || !item.children?.length) {
      setValue(next);
      onChange?.(next);
      close();
    }
  }
  return (
    <div
      className="relative"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
    >
      <input type="hidden" name={name} value={value.length ? JSON.stringify(value) : ""} />
      <button
        ref={trigger}
        type="button"
        aria-label={`${placeholder}${required ? t("shopHome.required") : ""}${value.length ? "：" + displayAddress(value) : ""}${error ? t("shopHome.addressCheck") : ""}`}
        aria-expanded={open}
        aria-controls={panelId}
        aria-describedby={describedBy ?? ariaDescribedby}
        className={clsx(
          "h-[60px] w-full cursor-pointer rounded-sm border px-5 text-start text-[17px] bg-[var(--color-field)]",
          error ? "border-[var(--color-error)]" : "border-transparent",
          value.length ? "text-[var(--color-text-primary)]" : "text-[var(--color-text-muted)]",
          open && "!border-[var(--color-primary)]",
        )}
        onClick={() => {
          if (open) close();
          else {
            setDraft(value);
            setOpen(true);
          }
        }}
      >
        {value.length ? displayAddress(value) : placeholder}
      </button>
      <div
        ref={panel}
        id={panelId}
        role="group"
        aria-label={t("shopHome.chooseCity")}
        className="absolute inset-x-0 top-full z-1 mt-2.5 rounded-[4px] border border-[var(--color-primary)] bg-[var(--color-bg)] p-4 shadow-[0_0_0_2px_rgba(255,92,0,0.2)]"
        hidden={!open}
      >
        <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3 text-[14px] text-[var(--color-text-muted)]">
          <div className="flex gap-2">
            {draft.map((item, index) => (
              <button
                key={item.code}
                type="button"
                className="cursor-pointer text-[var(--color-primary)]"
                aria-label={t("shopHome.reselect", { name: item.name })}
                onClick={() => setDraft(draft.slice(0, index))}
              >
                {item.name}
              </button>
            ))}
            <span aria-live="polite">{t("shopHome.chooseRegion", { region: tips })}</span>
          </div>
          <CloseIcon
            aria-label={t("shopHome.closeCity")}
            size={24}
            hoverable={false}
            onClick={close}
          />
        </div>
        <div className="cursor-pointer pt-3.5 text-[14px] leading-5 text-[var(--color-text-primary)]">
          <div className="flex flex-wrap gap-3.5">
            {options.map((item) => (
              <button
                key={item.code}
                type="button"
                data-city-choice
                className="transition-all duration-200 hover:text-[var(--color-primary)]"
                onClick={() => choose(item)}
              >
                {item.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";
import { createShopT } from "@/i18n/shop/messages";
import CloseIcon from "@/components/ui/close-icon";
import { displayAddress } from "@/lib/utils";
import { CityItem } from "@/types/user";
import clsx from "clsx";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { regionChildren, type City } from "@/modules/locations/china-regions";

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
  const options = regionChildren(path.map((item) => item.code));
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
          "flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-3 rounded-full border bg-[var(--color-field)] px-5 py-2 text-start text-base transition-colors",
          error
            ? "border-[var(--color-error)]"
            : "border-transparent hover:border-[var(--color-border)] aria-expanded:border-[var(--color-focus)]",
          value.length ? "text-[var(--color-text-primary)]" : "text-[var(--color-text-muted)]",
        )}
        onClick={() => {
          if (open) close();
          else {
            setDraft(value);
            setOpen(true);
          }
        }}
      >
        <span className="min-w-0 break-words">
          {value.length ? displayAddress(value) : placeholder}
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className={clsx(
            "size-4 shrink-0 text-[var(--color-text-muted)] motion-safe:transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      <div
        ref={panel}
        id={panelId}
        role="group"
        data-shop-region-panel=""
        aria-label={t("shopHome.chooseCity")}
        className="absolute inset-x-0 top-full z-10 mt-2 rounded-[20px] border border-[var(--glass-border,var(--color-border))] bg-[var(--shop-surface-raised,var(--color-bg))] p-3 shadow-[var(--glass-elevation,0_8px_24px_rgb(0_0_0/0.15))] sm:p-4"
        hidden={!open}
      >
        <div className="flex items-start justify-between gap-2 border-b border-[var(--color-border)] pb-2 text-sm text-[var(--color-text-muted)]">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {draft.map((item, index) => (
              <button
                key={item.code}
                type="button"
                className="min-h-8 max-w-full cursor-pointer rounded-full bg-[var(--color-field)] px-3 py-1 text-[var(--action-text)] hover:bg-[var(--color-bg-secondary)]"
                aria-label={t("shopHome.reselect", { name: item.name })}
                onClick={() => setDraft(draft.slice(0, index))}
              >
                {item.name}
              </button>
            ))}
            <span
              aria-live="polite"
              className="inline-flex min-h-8 items-center rounded-full border border-[var(--action-text)] px-3 font-medium text-[var(--action-text)]"
            >
              {t("shopHome.chooseRegion", { region: tips })}
            </span>
          </div>
          <CloseIcon
            aria-label={t("shopHome.closeCity")}
            size={24}
            hoverable={false}
            onClick={close}
          />
        </div>
        <div className="mt-2 flex max-h-[min(15rem,45dvh)] flex-wrap items-start gap-1.5 overflow-y-auto p-1 text-sm text-[var(--color-text-primary)]">
          {options.map((item) => (
            <button
              key={item.code}
              type="button"
              data-city-choice
              aria-pressed={draft[level]?.code === item.code}
              className="min-h-9 max-w-full cursor-pointer rounded-full border border-transparent px-3 py-1.5 text-start hover:bg-[var(--color-field)] aria-pressed:border-[var(--action-text)] aria-pressed:bg-[var(--color-field)] aria-pressed:text-[var(--action-text)]"
              onClick={() => choose(item)}
            >
              {item.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

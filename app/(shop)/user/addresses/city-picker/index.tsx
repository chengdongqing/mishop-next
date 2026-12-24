"use client";
import CloseIcon from "@/components/ui/close-icon";
import { displayAddress } from "@/lib/utils";
import { CityItem } from "@/types/user";
import clsx from "clsx";
import { useId, useLayoutEffect, useRef, useState } from "react";
import cities, { City } from "./cities";
import styles from "./styles.module.css";

interface CitySelectorProps {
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
  placeholder = "城市",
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
  const tips = ["省份/自治区", "城市/地区", "区县"][level];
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
        aria-label={`${placeholder}${required ? "（必填）" : ""}${value.length ? "：" + displayAddress(value) : ""}${error ? "，请核对选择" : ""}`}
        aria-expanded={open}
        aria-controls={panelId}
        aria-describedby={describedBy ?? ariaDescribedby}
        className={clsx(
          "h-[60px] w-full cursor-pointer rounded-sm border text-left px-5 text-[17px] bg-[#f9f9f9] dark:bg-[#333] dark:text-[#ddd]",
          error ? "border-[var(--color-error)]" : "border-transparent",
          value.length ? "text-[#333]" : "text-neutral-500",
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
        aria-label="选择收货城市"
        className={styles.picker}
        hidden={!open}
      >
        <div className={styles.header}>
          <div className="flex gap-2">
            {draft.map((item, index) => (
              <button
                key={item.code}
                type="button"
                className={styles.active}
                aria-label={`重新选择${item.name}`}
                onClick={() => setDraft(draft.slice(0, index))}
              >
                {item.name}
              </button>
            ))}
            <span aria-live="polite">选择{tips}</span>
          </div>
          <CloseIcon aria-label="关闭城市选择" size={24} hoverable={false} onClick={close} />
        </div>
        <div className={styles.options}>
          <div className="flex flex-wrap gap-3.5">
            {options.map((item) => (
              <button
                key={item.code}
                type="button"
                data-city-choice
                className={styles.item}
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

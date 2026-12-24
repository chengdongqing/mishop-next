"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon, MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/outline";
import type { CustomerOption } from "@/modules/admin/customers";
import { findCustomerOptions } from "./actions";

export default function CustomerPicker({
  selected,
  selectedId,
  onSelect,
}: {
  selected?: CustomerOption;
  selectedId?: number;
  onSelect: (customer?: CustomerOption) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<CustomerOption[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const pending = useRef<{ sequence: number; timer?: ReturnType<typeof setTimeout> }>({
    sequence: 0,
  });
  const anchor = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) search.current?.focus();
  }, [open]);
  useEffect(() => {
    const state = pending.current;
    const close = (event: PointerEvent) => {
      if (!anchor.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      clearTimeout(state.timer);
      state.sequence++;
    };
  }, []);
  function change(value: string) {
    setQuery(value);
    clearTimeout(pending.current.timer);
    const request = ++pending.current.sequence;
    if (!value.trim()) {
      setOptions([]);
      setStatus("idle");
      return;
    }
    setOptions([]);
    setStatus("loading");
    pending.current.timer = setTimeout(async () => {
      try {
        const result = await findCustomerOptions(value);
        if (request === pending.current.sequence) {
          setOptions(result);
          setStatus("done");
        }
      } catch {
        if (request === pending.current.sequence) setStatus("error");
      }
    }, 250);
  }
  return (
    <div
      ref={anchor}
      className="relative flex shrink-0 items-center rounded-lg border border-neutral-300 bg-white"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex h-10 max-w-56 cursor-pointer items-center gap-2 px-3 text-sm hover:bg-neutral-50"
      >
        <span className="max-w-40 truncate">
          {selected
            ? selected.name + (selected.phone === "—" ? "" : " · " + selected.phone)
            : selectedId
              ? "客户 #" + selectedId
              : "全部客户"}
        </span>
        <ChevronDownIcon className="size-4 shrink-0 text-neutral-500" />
      </button>
      {selectedId && (
        <button
          type="button"
          aria-label="清除客户筛选"
          className="mr-2 cursor-pointer rounded p-1 text-neutral-500 hover:bg-neutral-100"
          onClick={() => {
            setOpen(false);
            trigger.current?.focus();
            onSelect();
          }}
        >
          <XMarkIcon className="size-4" />
        </button>
      )}
      {open && (
        <div className="absolute top-full left-0 z-30 mt-2 w-72 rounded-xl border border-neutral-200 bg-white p-3 shadow-lg">
          <label className="flex items-center gap-2 rounded-md border border-neutral-300 px-3 py-2 focus-within:border-[var(--color-focus)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-focus)]">
            <MagnifyingGlassIcon className="size-4 text-neutral-500" />
            <span className="sr-only">搜索客户昵称或手机号</span>
            <input
              ref={search}
              value={query}
              onChange={(event) => change(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.preventDefault();
              }}
              maxLength={80}
              autoComplete="off"
              placeholder="昵称、手机号或尾号"
              className="w-full outline-none text-sm"
            />
          </label>
          <div className="mt-2 max-h-60 overflow-y-auto">
            <p aria-live="polite" className="px-2 py-2 text-xs text-neutral-500">
              {status === "idle"
                ? "输入昵称或至少四位手机号数字"
                : status === "loading"
                  ? "正在搜索…"
                  : status === "error"
                    ? "搜索失败，请重试"
                    : options.length
                      ? "搜索结果"
                      : "没有匹配客户"}
            </p>
            {options.map((option) => (
              <button
                key={option.id}
                type="button"
                className="block w-full cursor-pointer rounded-lg px-2 py-2.5 text-left text-sm hover:bg-orange-50 focus-visible:bg-orange-50"
                onClick={() => {
                  setOpen(false);
                  trigger.current?.focus();
                  onSelect(option);
                }}
              >
                <span className="block font-medium">{option.name}</span>
                <span className="block text-xs text-neutral-500">
                  {option.phone} · #{option.id}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

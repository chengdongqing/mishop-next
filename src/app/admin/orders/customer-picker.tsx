"use client";

import { useEffect, useRef, useState } from "react";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import AdminSelect from "@/components/admin/admin-select";
import { useAdminT } from "@/i18n/admin/client";
import type { CustomerOption } from "@/modules/admin/customers";
import { findCustomerOptions } from "./actions";

export default function CustomerPicker({
  selected,
  selectedId,
  onSelect,
}: {
  selected?: React.ReactNode;
  selectedId?: number;
  onSelect: (customer?: CustomerOption) => void;
}) {
  const t = useAdminT();
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<CustomerOption[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const pending = useRef<{ sequence: number; timer?: ReturnType<typeof setTimeout> }>({
    sequence: 0,
  });
  useEffect(() => {
    const state = pending.current;
    return () => {
      clearTimeout(state.timer);
      state.sequence++;
    };
  }, []);

  function change(value: string) {
    // Supersede prior requests; never show stale results for a newer query.
    const next = value.slice(0, 80);
    setQuery(next);
    clearTimeout(pending.current.timer);
    const request = ++pending.current.sequence;
    if (!next.trim()) {
      setOptions([]);
      setStatus("idle");
      return;
    }
    setOptions([]);
    setStatus("loading");
    pending.current.timer = setTimeout(async () => {
      try {
        const result = await findCustomerOptions(next);
        if (request === pending.current.sequence) {
          setOptions(result);
          setStatus("done");
        }
      } catch {
        if (request === pending.current.sequence) setStatus("error");
      }
    }, 250);
  }

  function customerLabel(customer: CustomerOption) {
    return customer.name + (customer.phone === "—" ? "" : " · " + customer.phone);
  }

  const label =
    selected ??
    (selectedId ? t("order.customerPicker.id", { id: selectedId }) : t("order.customerPicker.all"));

  return (
    <AdminSelect
      label={t("order.customerPicker.label")}
      className="admin-search-select admin-compact-filter shrink-0"
      size="large"
      placeholder={t("order.customerPicker.placeholder")}
      prefix={
        <MagnifyingGlassIcon className="size-4 text-[var(--glass-muted)]" aria-hidden="true" />
      }
      value={selectedId ? String(selectedId) : ""}
      allowClear={!!selectedId}
      showSearch
      searchValue={query}
      onSearch={change}
      filterOption={false}
      loading={status === "loading"}
      notFoundContent={
        <span role="status">
          {status === "idle"
            ? t("order.customerPicker.hint")
            : status === "loading"
              ? t("order.customerPicker.loading")
              : status === "error"
                ? t("order.customerPicker.error")
                : t("order.customerPicker.empty")}
        </span>
      }
      labelRender={({ value, label: optionLabel }) =>
        value === String(selectedId) ? label : optionLabel
      }
      options={options.map((option) => ({
        value: String(option.id),
        label: customerLabel(option),
      }))}
      optionRender={(option) => {
        const customer = options.find((item) => String(item.id) === String(option.value));
        if (!customer) return option.label;
        return (
          <span className="block">
            <span className="block font-medium">{customer.name}</span>
            <span className="block text-xs text-neutral-500">
              {customer.phone} · #{customer.id}
            </span>
          </span>
        );
      }}
      onChange={(value) => {
        if (!value) {
          onSelect();
          return;
        }
        const item = options.find((option) => String(option.id) === value);
        if (item) onSelect(item);
      }}
      onOpenChange={(open) => {
        if (!open) change("");
      }}
    />
  );
}

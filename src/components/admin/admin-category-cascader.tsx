"use client";

import { Cascader } from "antd";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { useEffect, useId, useMemo, useRef, useState, type ComponentRef } from "react";
import { useAdminT } from "@/i18n/admin/client";
import {
  categoryOptions,
  categoryPath,
  type CategoryOption,
  type CategoryRow,
} from "@/lib/category-tree";
import AdminAntdProvider from "./antd-provider";

type Props = {
  categories: readonly CategoryRow[];
  label: string;
  placeholder: string;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  value?: number;
  defaultValue?: number;
  onChange?: (value?: number) => void;
};

/** Form fields retain the selected category ID, not the intermediate search text or path. */
export default function AdminCategoryCascader({
  categories,
  label,
  placeholder,
  name,
  required = false,
  disabled,
  className,
  value,
  defaultValue,
  onChange,
}: Props) {
  const t = useAdminT();
  const uid = useId();
  const anchor = useRef<HTMLSpanElement>(null);
  const control = useRef<ComponentRef<typeof Cascader>>(null);
  const [internal, setInternal] = useState(defaultValue);
  const [invalid, setInvalid] = useState(false);
  const options = useMemo(() => categoryOptions(categories), [categories]);
  const actual = value ?? internal;
  const path = useMemo(() => categoryPath(options, actual), [options, actual]);
  const selectedId = path.at(-1);

  useEffect(() => {
    const form = anchor.current?.closest("form");
    if (!form) return;
    const reset = () => {
      setInternal(defaultValue);
      setInvalid(false);
    };
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [defaultValue]);

  return (
    <AdminAntdProvider>
      <span
        ref={anchor}
        className={className}
        style={{ position: "relative", display: "inline-block", minWidth: 0 }}
        onChange={(event) => event.stopPropagation()}
      >
        <Cascader<CategoryOption, "value">
          ref={control}
          id={uid}
          aria-label={label}
          aria-required={required || undefined}
          aria-invalid={invalid && !selectedId ? true : undefined}
          aria-errormessage={invalid && !selectedId ? uid + "-error" : undefined}
          status={invalid && !selectedId ? "error" : undefined}
          disabled={disabled}
          size="large"
          style={{ width: "100%" }}
          options={options}
          value={path}
          placeholder={placeholder}
          prefix={
            <MagnifyingGlassIcon className="size-4 text-[var(--glass-muted)]" aria-hidden="true" />
          }
          allowClear
          showSearch
          changeOnSelect
          expandTrigger="click"
          displayRender={(labels) => labels.join(" / ")}
          getPopupContainer={(trigger) => trigger.closest("dialog") ?? document.body}
          onChange={(next) => {
            const id = next?.at(-1);
            if (value === undefined) setInternal(id);
            setInvalid(false);
            onChange?.(id);
          }}
        />
        {name && <input type="hidden" name={name} value={selectedId ?? ""} disabled={disabled} />}
        {required && (
          <input
            aria-hidden="true"
            tabIndex={-1}
            required
            disabled={disabled}
            value={selectedId ?? ""}
            onChange={() => {}}
            style={{
              position: "absolute",
              opacity: 0,
              width: 1,
              height: 1,
              padding: 0,
              border: 0,
              pointerEvents: "none",
            }}
            onInvalid={(event) => {
              event.preventDefault();
              setInvalid(true);
              control.current?.focus();
            }}
          />
        )}
        {invalid && !selectedId && (
          <span
            id={uid + "-error"}
            role="alert"
            className="block pt-1 text-xs text-[var(--color-error)]"
          >
            {t("ops.field.required", { field: label })}
          </span>
        )}
      </span>
    </AdminAntdProvider>
  );
}

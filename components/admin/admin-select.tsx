"use client";

import { Select, type SelectProps } from "antd";
import { useEffect, useId, useRef, useState, type ComponentRef, type CSSProperties } from "react";
import { useAdminT } from "@/i18n/admin/client";
import AdminAntdProvider from "./antd-provider";

type Props = Omit<SelectProps<string>, "value" | "defaultValue" | "onChange" | "mode"> & {
  /** Label of the actual combobox, also used in the required-field message. */
  label: string;
  /** Native form field name, including when the selection is an empty string. */
  name?: string;
  required?: boolean;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
};

// An actual validation control is necessary: input[type=hidden] cannot be
// required, and the searchable AntD input contains a query, not the selection.
const validationStyle: CSSProperties = {
  position: "absolute",
  opacity: 0,
  width: 1,
  height: 1,
  padding: 0,
  margin: 0,
  border: 0,
  pointerEvents: "none",
};

const fullWidth: CSSProperties = { width: "100%" };

/**
 * A styled Select retaining HTML FormData, native constraint validation and
 * reset semantics. No global styling/locale changes leak to the storefront.
 */
export default function AdminSelect({
  label,
  name,
  required = false,
  value,
  defaultValue = "",
  onChange,
  disabled,
  className,
  style,
  id,
  ...props
}: Props) {
  const t = useAdminT();
  const uid = useId();
  const control = useRef<ComponentRef<typeof Select>>(null);
  const formAnchor = useRef<HTMLSpanElement>(null);
  const [internal, setInternal] = useState(defaultValue);
  const [invalid, setInvalid] = useState(false);
  const actual = value ?? internal;

  useEffect(() => {
    const form = formAnchor.current?.closest("form");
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
        ref={formAnchor}
        className={className}
        // The search text is not a form field change. Consumers use onChange
        // for committed selections (including product editor dirty tracking).
        onChange={(event) => event.stopPropagation()}
        style={{ position: "relative", display: "inline-block", minWidth: 0, ...style }}
      >
        <Select<string>
          {...props}
          id={id ?? uid}
          ref={control}
          aria-label={label}
          aria-required={required || undefined}
          aria-invalid={invalid && !actual ? true : undefined}
          aria-errormessage={invalid && !actual ? uid + "-error" : undefined}
          status={invalid && !actual ? "error" : props.status}
          value={actual || (props.options?.some((option) => option.value === "") ? "" : undefined)}
          disabled={disabled}
          style={fullWidth}
          onChange={(next) => {
            const normalized = next ?? "";
            if (value === undefined) setInternal(normalized);
            setInvalid(false);
            onChange?.(normalized);
          }}
          // Native showModal() uses the browser's top layer; a popup attached to
          // body would be obscured and inert. Keep its options inside the dialog.
          getPopupContainer={(trigger) => trigger.closest("dialog") ?? document.body}
        />
        {name && <input type="hidden" name={name} value={actual} disabled={disabled} />}
        {required && (
          <input
            aria-hidden="true"
            tabIndex={-1}
            value={actual}
            onChange={() => {}}
            required
            disabled={disabled}
            style={validationStyle}
            onInvalid={(event) => {
              event.preventDefault();
              setInvalid(true);
              control.current?.focus();
            }}
          />
        )}
        {invalid && !actual && (
          <span id={uid + "-error"} role="alert" className="block pt-1 text-xs text-red-700">
            {t("ops.field.required", { field: label })}
          </span>
        )}
      </span>
    </AdminAntdProvider>
  );
}

"use client";

import clsx from "clsx";
import { Checkbox as AntdCheckbox } from "antd";
import { type ComponentRef, type PropsWithChildren, useEffect, useRef, useState } from "react";
import styles from "./checkbox.module.css";

interface Props {
  "aria-label"?: string;
  "aria-describedby"?: string;
  name?: string;
  value?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  disabled?: boolean;
  indeterminate?: boolean;
  required?: boolean;
  preserveSelectionOnReset?: boolean;
  alignToFirstLine?: boolean;

  onChange?(checked: boolean): void;
}

export default function Checkbox({
  children,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  name,
  value,
  checked: propChecked,
  defaultChecked,
  disabled,
  indeterminate,
  required,
  preserveSelectionOnReset = false,
  alignToFirstLine = false,
  onChange,
}: PropsWithChildren<Props>) {
  const control = useRef<ComponentRef<typeof AntdCheckbox>>(null);
  const [internal, setInternal] = useState(defaultChecked ?? false);
  const checked = propChecked ?? internal;
  useEffect(() => {
    const input = control.current?.input;
    if (!input) return;
    input.defaultChecked = propChecked ?? (preserveSelectionOnReset ? checked : !!defaultChecked);
    const form = input.form;
    const reset = (event: Event) => {
      if (!event.defaultPrevented && propChecked === undefined && !preserveSelectionOnReset)
        setInternal(!!defaultChecked);
    };
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [checked, defaultChecked, propChecked, preserveSelectionOnReset]);
  return (
    <AntdCheckbox
      ref={control}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      name={name}
      value={value}
      checked={checked}
      required={required}
      disabled={disabled}
      indeterminate={indeterminate}
      className={clsx(styles.control, alignToFirstLine && styles.firstLine)}
      onChange={(e) => {
        if (propChecked === undefined) setInternal(e.target.checked);
        onChange?.(e.target.checked);
      }}
    >
      {children}
    </AntdCheckbox>
  );
}

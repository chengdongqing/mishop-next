"use client";

import { CheckIcon, MinusIcon } from "@heroicons/react/16/solid";
import clsx from "clsx";
import { PropsWithChildren } from "react";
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
  return (
    <span className={"flex"}>
      <label
        className={clsx(
          "group relative flex gap-x-1.5 select-none has-[:disabled]:cursor-default",
          alignToFirstLine ? "items-start" : "items-center",
          disabled ? "cursor-default" : "cursor-pointer",
        )}
      >
        <input
          ref={(element) => {
            if (element) element.indeterminate = !!indeterminate;
          }}
          aria-label={ariaLabel}
          aria-describedby={ariaDescribedBy}
          name={name}
          value={value}
          type="checkbox"
          checked={propChecked}
          defaultChecked={defaultChecked}
          required={required}
          disabled={disabled}
          className={clsx(
            styles.input,
            "peer absolute start-0 h-4.5 w-4.5 opacity-0",
            alignToFirstLine ? "top-px" : "top-0",
          )}
          onChange={(e) => {
            const { checked } = e.target;
            // Only preserve a choice made by this user in this form instance.
            if (preserveSelectionOnReset && propChecked === undefined)
              e.currentTarget.defaultChecked = checked;
            onChange?.(checked);
          }}
        />
        <span
          className={clsx(
            "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--color-focus)] z-1 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-xs border-1 text-white duration-200",
            styles.visual,
            alignToFirstLine && "mt-px",
            "border-[var(--control-border)] bg-[var(--color-bg)]",
            {
              "opacity-80": disabled,
            },
            !disabled &&
              "group-hover:border-[var(--action-text)] peer-disabled:opacity-80 peer-disabled:group-hover:border-[var(--control-border)]",
          )}
        >
          <CheckIcon aria-hidden="true" className={clsx("w-4", styles.check)} />
          <MinusIcon aria-hidden="true" className={clsx("w-4", styles.minus)} />
        </span>
        {!!children && (
          <span
            className={clsx(
              "text-sm text-[var(--color-text-secondary)]",
              !disabled &&
                "group-hover:text-[var(--action-text)] peer-disabled:group-hover:text-[var(--color-text-secondary)]",
            )}
          >
            {children}
          </span>
        )}
      </label>
    </span>
  );
}

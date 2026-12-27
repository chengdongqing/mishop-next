"use client";

import clsx from "clsx";
import { PropsWithChildren } from "react";

interface Props {
  name?: string;
  value?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  disabled?: boolean;
  required?: boolean;

  onClick?(): void;
}

export default function Radio({
  children,
  name,
  value,
  checked,
  defaultChecked,
  disabled,
  required,
  onClick,
}: PropsWithChildren<Props>) {
  return (
    <span className={"flex"}>
      <label
        className={clsx(
          "group relative flex cursor-pointer items-center gap-x-1.5 select-none has-[:disabled]:cursor-default",
        )}
      >
        <input
          name={name}
          value={value}
          type="radio"
          checked={checked}
          defaultChecked={defaultChecked}
          onChange={(event) => {
            if (event.target.checked) onClick?.();
          }}
          required={required}
          disabled={disabled}
          className={"absolute top-0 start-0 peer h-5 w-5 opacity-0"}
        />
        <span
          className={clsx(
            "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--color-focus)] z-1 h-5 w-5 shrink-0 rounded-full bg-[var(--color-bg)] duration-200",
            "border-1 border-[var(--control-border)] peer-checked:border-5 peer-checked:border-[var(--color-primary)]",
            {
              "opacity-80": disabled,
            },
            "group-hover:border-[var(--color-primary)] peer-disabled:opacity-80",
          )}
        />
        {!!children && (
          <span
            className={
              "text-sm text-[var(--color-text-secondary)] group-hover:text-[var(--action-text)] peer-disabled:group-hover:text-[var(--color-text-secondary)]"
            }
          >
            {children}
          </span>
        )}
      </label>
    </span>
  );
}

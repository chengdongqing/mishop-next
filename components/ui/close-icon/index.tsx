import { XMarkIcon as XMarkIcon1 } from "@heroicons/react/16/solid";
import { XMarkIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { ButtonHTMLAttributes } from "react";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: 30 | 24;
  hoverable?: boolean;
}

export default function CloseIcon({ size = 30, hoverable = true, ...rest }: Props) {
  return (
    <button
      type="button"
      aria-label="关闭"
      {...rest}
      className={clsx(
        "inline-flex cursor-pointer items-center justify-center rounded-full text-[16px] text-[var(--color-text-muted)] transition-all duration-200",
        hoverable && "hover:bg-[#e53935] hover:text-white",
      )}
      style={{ width: size, height: size }}
    >
      {size === 30 ? (
        <XMarkIcon aria-hidden="true" className={"w-6"} />
      ) : (
        <XMarkIcon1 aria-hidden="true" className={"w-4"} />
      )}
    </button>
  );
}

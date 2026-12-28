"use client";

import { CaretDownIcon } from "@/components/icons";
import useUpdateEffect from "@/hooks/useUpdateEffect";
import clsx from "clsx";
import {
  type CSSProperties,
  type Key,
  type PropsWithChildren,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface MenuOption<K = string> {
  key: K;
  label: ReactNode;
  disabled?: boolean;
}
interface Props<K> extends PropsWithChildren {
  menus: MenuOption<K>[];
  active?: Key;
  label?: string;
  arrow?: boolean;
  trigger?: "hover" | "click";
  isSelect?: boolean;
  overlayStyle?: CSSProperties;
  style?: CSSProperties;
  className?: string;
  onChange?: (key: K) => void;
  onOpenChange?: (open: boolean) => void;
}

export default function Dropdown<K>({
  children,
  menus,
  active,
  label,
  arrow = true,
  trigger = "hover",
  style,
  className,
  isSelect,
  overlayStyle,
  onChange,
  onOpenChange,
}: Props<K>) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const pendingFocus = useRef<"first" | "last" | null>(null);
  const enabled = () =>
    Array.from(menu.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
  useUpdateEffect(() => {
    onOpenChange?.(open);
  }, [open]);
  useLayoutEffect(() => {
    if (open && pendingFocus.current) {
      const items = Array.from(
        menu.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [],
      );
      (pendingFocus.current === "first" ? items[0] : items.at(-1))?.focus();
      pendingFocus.current = null;
    }
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  function close(restore = false) {
    setOpen(false);
    pendingFocus.current = null;
    if (restore) button.current?.focus();
  }
  function focusMenu(position: "first" | "last") {
    if (!open) {
      pendingFocus.current = position;
      setOpen(true);
      return;
    }
    const items = enabled();
    (position === "first" ? items[0] : items.at(-1))?.focus();
  }
  return (
    <div
      ref={root}
      style={style}
      className={clsx("relative py-1", className)}
      onMouseEnter={() => {
        if (trigger === "hover") setOpen(true);
      }}
      onMouseLeave={() => {
        if (trigger === "hover" && !root.current?.contains(document.activeElement)) close();
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          close(true);
          return;
        }
        if (event.target === button.current) {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            focusMenu(event.key === "ArrowDown" ? "first" : "last");
          }
          return;
        }
        if (!open || !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        const items = enabled();
        if (!items.length) return;
        event.preventDefault();
        const current = items.indexOf(document.activeElement as HTMLButtonElement);
        const index =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? items.length - 1
              : (current + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        items[index]?.focus();
      }}
    >
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        className="flex cursor-pointer items-center gap-x-2"
        onClick={(event) => {
          if (event.detail === 0) focusMenu("first");
          else if (open) close();
          else setOpen(true);
        }}
      >
        {children}
        {arrow && (
          <CaretDownIcon
            aria-hidden="true"
            className={clsx("text-[12px] transition-all duration-300", open && "rotate-180")}
          />
        )}
      </button>
      <ul
        ref={menu}
        id={id}
        role="menu"
        data-shop-menu-panel=""
        aria-label={label ?? "选项"}
        hidden={!open}
        style={overlayStyle}
        className={clsx(
          "absolute top-full z-[99] rounded-[1px] bg-[var(--color-bg)] shadow-[0_5px_29px_0_hsla(0,0%,64%,0.2)] [transform-origin:0_0] transition-all duration-200",
          isSelect ? "inset-x-0 max-h-[300px] overflow-y-auto" : "left-1/2",
          open
            ? isSelect
              ? "opacity-100 [transform:scaleY(1)]"
              : "opacity-100 [transform:scaleY(1)_translateX(-50%)]"
            : isSelect
              ? "opacity-0 [transform:scaleY(0.8)]"
              : "opacity-0 [transform:scaleY(0.8)_translateX(-50%)]",
        )}
      >
        {menus.map((item) => (
          <li role="none" key={item.key as string}>
            <button
              type="button"
              role={isSelect ? "menuitemradio" : "menuitem"}
              aria-checked={isSelect ? item.key === active : undefined}
              tabIndex={-1}
              disabled={item.disabled}
              className={clsx(
                "block w-full whitespace-nowrap px-3.5 transition-all duration-300 dark:text-[hsla(0,0%,100%,.8)]! dark:hover:bg-[hsla(0,0%,100%,.15)]!",
                isSelect
                  ? "h-[60px] text-start text-[17px] leading-[60px]"
                  : "h-[38px] text-center text-[14px] leading-[38px]",
                item.disabled ? "cursor-not-allowed" : "cursor-pointer",
                item.key === active
                  ? "active bg-[var(--color-active-surface,#fff3e6)] text-[var(--color-text-primary)]"
                  : item.disabled
                    ? "text-[rgba(0,0,0,0.25)]"
                    : clsx(
                        isSelect ? "text-[#aaa]" : "text-[rgba(0,0,0,0.85)]",
                        "hover:bg-[var(--color-bg-secondary)] hover:text-[var(--color-text-primary)]",
                      ),
              )}
              onClick={() => {
                onChange?.(item.key);
                close(true);
              }}
            >
              {item.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

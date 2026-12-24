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
import styles from "./styles.module.css";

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
        className={styles.content}
        onClick={(event) => {
          if (event.detail === 0) focusMenu("first");
          else if (open) close();
          else setOpen(true);
        }}
      >
        {children}
        {arrow && (
          <CaretDownIcon aria-hidden="true" className={clsx(styles.arrow, open && styles.active)} />
        )}
      </button>
      <ul
        ref={menu}
        id={id}
        role="menu"
        aria-label={label ?? "选项"}
        hidden={!open}
        style={overlayStyle}
        className={clsx(
          "dark:!bg-[#2c2c2e]",
          styles.overlay,
          isSelect && styles.select,
          open && styles.open,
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
                "block w-full dark:!text-[hsla(0,0%,100%,.8)] hover:dark:!bg-[hsla(0,0%,100%,.15)]",
                styles.item,
                item.disabled && styles.disabled,
                item.key === active && [styles.active, "active"],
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

// Keep the server-compatible button off the client-only customization icon barrel.
import { LoadingIcon } from "@/components/icons/loading-icon";
import clsx from "clsx";
import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps } from "react";
import styles from "./styles.module.css";

interface Appearance {
  gray?: boolean;
  outlined?: boolean;
  size?: "small" | "default" | "large" | "xlarge";
  className?: string;
  storefrontStyle?: boolean;
}

function buttonClass({ gray, outlined, size = "default", className, storefrontStyle }: Appearance) {
  return clsx(
    "flex select-none items-center justify-center",
    styles.btn,
    size !== "default" && styles[size],
    gray && styles.gray,
    outlined && styles.outlined,
    storefrontStyle && styles.storefrontControl,
    className,
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & Appearance & { loading?: boolean };
export default function Button({
  gray,
  outlined,
  size,
  className,
  storefrontStyle,
  loading,
  disabled,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass({ gray, outlined, size, className, storefrontStyle })}
    >
      {loading && (
        <LoadingIcon
          aria-hidden="true"
          className={clsx("me-2", size === "small" ? "w-4" : "w-6")}
        />
      )}
      {children}
    </button>
  );
}

export function ButtonLink({
  gray,
  outlined,
  size,
  className,
  storefrontStyle,
  ...props
}: ComponentProps<typeof Link> & Appearance) {
  return (
    <Link
      {...props}
      className={buttonClass({ gray, outlined, size, className, storefrontStyle })}
    />
  );
}

import { LoadingIcon } from "@/components/icons";
import clsx from "clsx";
import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps } from "react";
import styles from "./styles.module.css";

interface Appearance {
  gray?: boolean;
  outlined?: boolean;
  size?: "small" | "default" | "large" | "xlarge";
  className?: string;
}

function buttonClass({ gray, outlined, size = "default", className }: Appearance) {
  return clsx(
    styles.btn,
    size !== "default" && styles[size],
    gray && styles.gray,
    outlined && styles.outlined,
    className,
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & Appearance & { loading?: boolean };
export default function Button({
  gray,
  outlined,
  size,
  className,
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
      className={buttonClass({ gray, outlined, size, className })}
    >
      {loading && (
        <LoadingIcon
          aria-hidden="true"
          className={clsx("mr-2", size === "small" ? "w-4" : "w-6")}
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
  ...props
}: ComponentProps<typeof Link> & Appearance) {
  return <Link {...props} className={buttonClass({ gray, outlined, size, className })} />;
}

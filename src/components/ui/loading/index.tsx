"use client";
import { useShopT } from "@/i18n/shop/client";
import clsx from "clsx";
import { HTMLAttributes } from "react";
import styles from "./styles.module.css";

export default function Loading({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const t = useShopT();
  return (
    <div
      role="status"
      aria-label={t("shopHome.loading")}
      className={clsx("m-auto flex items-center justify-center p-2.5", className)}
      {...rest}
    >
      {[...Array(3)].map((_, index) => (
        <span
          key={index}
          className={clsx(
            styles.indicatorItem,
            "me-[5px] inline-block w-1 bg-[var(--color-primary)]",
          )}
        />
      ))}
    </div>
  );
}

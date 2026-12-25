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
      className={clsx(styles.loading, className)}
      {...rest}
    >
      {[...Array(3)].map((_, index) => (
        <span key={index} className={styles.indicatorItem} />
      ))}
    </div>
  );
}

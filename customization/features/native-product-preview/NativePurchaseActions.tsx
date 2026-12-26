"use client";

import type { ReactNode, Ref } from "react";
import styles from "@pod/features/(front)/styles.module.css";

/** One shared two-row control group for inline and drawer, with exactly one
 * purchase action sink and favorite control. */
export default function NativePurchaseActions({
  preview,
  favorite,
  actionRef,
  fallback,
}: {
  preview?: ReactNode;
  favorite?: ReactNode;
  actionRef?: Ref<HTMLDivElement>;
  fallback?: ReactNode;
}) {
  return (
    <div className="flex w-[300px] max-w-full flex-col gap-2" data-native-purchase-controls>
      {preview}
      <div className="flex w-full items-start gap-2" data-native-purchase-action-row>
        <div
          ref={actionRef}
          className={`min-w-0 flex-1 ${styles.PurchaseActionSink}`}
          data-native-cart-action
        >
          {fallback}
        </div>
        {favorite}
      </div>
    </div>
  );
}

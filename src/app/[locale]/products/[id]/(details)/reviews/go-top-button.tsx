"use client";

import { useShopT } from "@/i18n/shop/client";
import useElementVisible from "@/hooks/useElementVisible";
import { ChevronUpIcon } from "@heroicons/react/24/outline";

export default function GoTopButton() {
  const visible = useElementVisible(null, () => window.scrollY > 200);
  const t = useShopT();
  if (!visible) return null;

  return (
    <div className="flex justify-end">
      <button
        type="button"
        aria-label={t("shop.backTop")}
        title={t("shop.backTop")}
        className="shop-panel flex size-11 cursor-pointer items-center justify-center text-[var(--color-text-secondary)] transition-colors hover:text-[var(--action-text)]"
        onClick={() =>
          window.scrollTo({
            top: 0,
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
              ? "instant"
              : "smooth",
          })
        }
      >
        <ChevronUpIcon aria-hidden="true" className="size-5" />
      </button>
    </div>
  );
}

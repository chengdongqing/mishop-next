import { useShopFormats } from "@/i18n/shop/client";
import { useShopT } from "@/i18n/shop/client";
import { cartIssue } from "@/modules/cart/state";
import Button from "@/components/ui/button";
import toast from "@/components/ui/toast";
import shopDialog from "@/components/ui/shop-dialog";
import { useCart } from "@/contexts/cart-context";
import { useUserInfo } from "@/contexts/user-info-context";
import useElementVisible from "@/hooks/useElementVisible";
import clsx from "clsx";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";

export default function CartBar() {
  const { price, count } = useShopFormats();
  const t = useShopT();
  const { selectedCount, selectedProducts, selectedAmount, removeSelected, isSaving } = useCart();

  const footerRef = useRef<HTMLDivElement>(null);
  const fixed = useElementVisible(footerRef, (rect) =>
    rect ? rect.bottom >= window.innerHeight : false,
  );

  return (
    <div
      ref={footerRef}
      data-shop-cart-bar
      className={clsx(
        "shop-panel sticky bottom-0 mt-5 mb-[60] z-10 flex min-h-[64px] flex-wrap items-center justify-between gap-3 px-4 py-3",
        fixed
          ? "bg-[var(--color-bg-secondary)] shadow-[0_-3px_6px_rgba(0,0,0,.1)]"
          : "bg-[var(--color-bg)]",
      )}
    >
      <div className={"flex items-center ps-4 text-[var(--color-text-muted)]"}>
        <Link href={"/"} className={"hover:text-primary"}>
          {t("shop.continueShopping")}
        </Link>
        {!!selectedCount && (
          <>
            <Sep />
            <button
              disabled={isSaving}
              className={"cursor-pointer hover:text-[var(--color-error)] disabled:cursor-wait"}
              onClick={() => {
                shopDialog.confirm(
                  t("shop.removeSelectedConfirm", { n: selectedProducts.length }),
                  {
                    onOk: async () => {
                      try {
                        await removeSelected();
                      } catch {
                        toast.error(t("shop.removeFailed"));
                      }
                    },
                  },
                );
              }}
            >
              {t("shop.removeSelected")}
            </button>
          </>
        )}
        <Sep />
        <div>
          {t("shop.selected")} <span className={"text-primary mx-1"}>{count(selectedCount)}</span>
        </div>
      </div>
      <div className={"relative flex items-center"}>
        <div className={"text-primary"}>
          {t("shop.total")}
          <span className={"shop-price ms-2 text-[28px]"}>{price(selectedAmount)}</span>
        </div>
        <CheckoutButton />
      </div>
    </div>
  );
}

function CheckoutButton() {
  const t = useShopT();
  const { selectedCount, isSaving, selectedProducts } = useCart();
  const blocked = selectedProducts.some((p) => !!cartIssue(p));
  const noChecked = !selectedCount;
  const hasLogin = !!useUserInfo();
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();

  return (
    <>
      <Button
        disabled={noChecked || isSaving || blocked}
        loading={navigating}
        size="large"
        className="ms-5 w-[202px] text-lg"
        onClick={() => {
          if (noChecked || isSaving || blocked || navigating) return;
          startNavigation(() => {
            try {
              router.push(
                hasLogin
                  ? "/cart/checkout"
                  : `/auth/signin?callback=${encodeURIComponent("/cart")}`,
              );
            } catch {
              toast.error(t("shop.checkoutTemporarilyUnavailable"));
            }
          });
        }}
      >
        {t("shop.checkout")}
      </Button>

      {(noChecked || blocked) && (
        <div
          className={
            "text-primary absolute top-[-58] end-0 z-1 rounded-[var(--control-radius)] h-[50] w-[202] border-1 border-[var(--color-primary)] bg-[var(--color-bg)] text-center leading-[48px]"
          }
        >
          {blocked ? t("shop.adjustInvalid") : t("shop.selectCheckout")}
          <i
            className={
              "absolute bottom-[-8] left-1/2 -translate-x-1/2 border-x-10 border-t-8 border-[var(--color-primary)] border-x-transparent"
            }
          />
          <i
            className={
              "absolute bottom-[-7] left-1/2 -translate-x-1/2 border-x-8 border-t-7 border-[var(--color-bg)] border-x-transparent"
            }
          />
        </div>
      )}
    </>
  );
}

function Sep() {
  return <span className={"mx-4 text-[var(--color-border)]"}>|</span>;
}

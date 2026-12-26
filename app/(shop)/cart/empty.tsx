import { useShopT } from "@/i18n/shop/client";
import { ButtonLink } from "@/components/ui/button";
import { useUserInfo } from "@/contexts/user-info-context";
import useAuthCallback from "@/hooks/useAuthCallback";
import Image from "next/image";

export default function EmptyCart() {
  const t = useShopT();
  const callback = useAuthCallback();
  const hasLogin = !!useUserInfo();

  return (
    <div className={"my-6 mb-12 flex items-center gap-12 p-12"}>
      <div className={"flex w-[42%] shrink-0 justify-center"}>
        <Image
          unoptimized
          data-shop-neutral-illustration="both"
          src={"https://cdn.cnbj1.fds.api.mi-img.com/staticsfile/cart/cart-empty.png"}
          alt={""}
          width={359}
          height={273}
          draggable={false}
        />
      </div>
      <div className={"text-[var(--color-text-secondary)]"}>
        <h2 className={"shop-heading"}>{t("shop.emptyCartTitle")}</h2>
        {!hasLogin && <p className={"mt-2 text-base"}>{t("shop.cartRestore")}</p>}
        <div className={"mt-5 flex gap-x-2.5"}>
          {!hasLogin && (
            <ButtonLink href={`/auth/signin${callback}`} size="large" className="w-[172px] text-sm">
              {t("shop.signinNow")}
            </ButtonLink>
          )}
          <ButtonLink
            href="/search"
            size="large"
            className="w-[172px] text-sm"
            outlined={!hasLogin}
          >
            {t("shop.shopNow")}
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}

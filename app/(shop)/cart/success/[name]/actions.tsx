"use client";
import { useShopT } from "@/i18n/shop/client";

import Button, { ButtonLink } from "@/components/ui/button";
import Space from "@/components/ui/space";

import { useRouter } from "next/navigation";

export default function Actions() {
  const router = useRouter();

  const t = useShopT();
  return (
    <Space size={14}>
      <Button outlined gray className="w-[182px]" onClick={router.back}>
        {t("shop.goBack")}
      </Button>
      <ButtonLink className="w-[182px]" href="/cart" replace>
        {t("shop.checkoutCart")}
      </ButtonLink>
    </Space>
  );
}

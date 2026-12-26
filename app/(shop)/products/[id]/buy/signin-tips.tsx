"use client";
import { useShopT } from "@/i18n/shop/client";

import { useUserInfoStatus, useUserInfo } from "@/contexts/user-info-context";
import useAuthCallback from "@/hooks/useAuthCallback";
import useToggle from "@/hooks/useToggle";
import { XMarkIcon } from "@heroicons/react/16/solid";
import Link from "next/link";

export default function SigninTips() {
  const t = useShopT();
  const [visible, toggleVisible] = useToggle(true);

  const callback = useAuthCallback();
  const user = useUserInfo();
  const identity = useUserInfoStatus();
  if (!visible || user || identity === "pending") {
    return null;
  }

  return (
    <div className={"bg-primary flex h-[50] items-center justify-center"}>
      <span>{t("shop.signinHint")}</span>
      <Link href={`/auth/signin${callback}`} className={"text-primary ml-[25]"}>
        {t("shop.signinNow")}
      </Link>
      <button
        aria-label={t("shop.closeSignin")}
        className={"ml-2.5 cursor-pointer"}
        onClick={toggleVisible}
      >
        <XMarkIcon className={"w-4.5 text-[#b5b5b5]"} />
      </button>
    </div>
  );
}

"use client";
import { useShopT } from "@/i18n/shop/client";

import openAccountModifyPopup from "@/app/account/(home)/account-modify";
import openPasswordModifyPopup from "@/app/account/(home)/password-modify";
import popup from "@/components/ui/popup";
import { useUserInfo } from "@/contexts/user-info-context";
import { useEffect } from "react";
import SettingItem from "./setting-item";

export default function AccountLinks({ action }: { action?: "password" }) {
  const t = useShopT();
  const userInfo = useUserInfo()!;

  useEffect(() => {
    if (action === "password") {
      openPasswordModifyPopup(() => {
        window.location.replace("/auth/signin");
      }, t);
    }
  }, [action, t]);

  return (
    <ul className={"p-5"}>
      <SettingItem
        icon={"/account/phone.png"}
        label={t("shopHome.securityPhone")}
        value={userInfo.phone ? `+86 ${userInfo.phone}` : t("shopHome.unbound")}
        onClick={() =>
          openAccountModifyPopup(
            "phoneNumber",
            () => {
              popup.alert(t("shopHome.phoneChanged"));
            },
            t,
          )
        }
      />
      <SettingItem
        icon={"/account/email.png"}
        label={t("shopHome.securityEmail")}
        value={userInfo.emailVerified ? userInfo.email : t("shopHome.verifyEmail")}
        onClick={() =>
          openAccountModifyPopup(
            "email",
            () => {
              popup.alert(t("shopHome.emailChanged"));
            },
            t,
          )
        }
      />
      {!userInfo.emailVerified && (
        <li className="px-5 pb-3 text-sm text-[var(--color-text-secondary)]">
          {t("shopHome.emailBindingHelp")}
        </li>
      )}
      <SettingItem
        icon={"/account/password.png"}
        label={t("shopHome.changePassword")}
        onClick={() =>
          openPasswordModifyPopup(() => {
            window.location.replace("/auth/signin");
          }, t)
        }
      />
      <SettingItem icon={"/account/account.png"} label={t("shopHome.thirdPartyAccount")} />
    </ul>
  );
}

"use client";
import { useShopT } from "@/i18n/shop/client";

import SettingItem from "./setting-item";

export default function AccountSecurity() {
  const t = useShopT();
  return (
    <ul className={"p-5"}>
      <SettingItem icon={"/account/security.png"} label={t("shopHome.securityQuestion")} />
      <SettingItem
        icon={"/account/device.png"}
        label={t("shopHome.deviceManagement")}
        href="/account/devices"
      />
    </ul>
  );
}

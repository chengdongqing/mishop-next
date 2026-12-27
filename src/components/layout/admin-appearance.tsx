"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useLayoutEffect } from "react";
import { adminAppearanceScope } from "@/modules/admin/appearance/model";
import { applyAdminAppearance, useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import ShopAppearanceSwitch from "./shop-appearance-switch";

export function AdminAppearanceController() {
  const pathname = usePathname();
  const callback = useSearchParams().get("callback");
  const resolved = useResolvedAdminAppearance();
  const scope = adminAppearanceScope(pathname, callback);
  useLayoutEffect(() => {
    applyAdminAppearance(scope);
  }, [scope, resolved]);
  return null;
}

export function AuthAppearancePicker() {
  const pathname = usePathname();
  const callback = useSearchParams().get("callback");
  return <ShopAppearanceSwitch admin={adminAppearanceScope(pathname, callback) === "login"} />;
}

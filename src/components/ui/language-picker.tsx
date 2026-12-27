"use client";

import ShopLanguageDialog from "@/components/layout/shop-language-dialog";
import { usePathname, useSearchParams } from "next/navigation";
import { adminAppearanceScope } from "@/modules/admin/appearance/model";

export default function LanguagePicker({ admin = false }: { admin?: boolean }) {
  return <ShopLanguageDialog admin={admin} />;
}

export function AuthLanguagePicker() {
  const pathname = usePathname();
  const callback = useSearchParams().get("callback");
  return <LanguagePicker admin={adminAppearanceScope(pathname, callback) === "login"} />;
}

"use client";
import { useShopT } from "@/i18n/shop/client";
import { useAdminT } from "@/i18n/admin/client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import SignInForm from "./form";

export default function SignInPage() {
  const params = useSearchParams();
  const shopT = useShopT();
  return (
    <>
      {params.get("social") === "unbound" && (
        <p role="status" className="mb-3 text-sm">
          {shopT("shopHome.socialUnbound")}
        </p>
      )}
      <SignInForm />
      <Links />
    </>
  );
}

function Links() {
  const t = useAdminT();
  const searchParams = useSearchParams();

  return (
    <div className={"mt-2.5 flex flex-wrap justify-between gap-x-3 gap-y-2"}>
      <Link href={"/auth/reset-password"} className={"text-primary text-base hover:text-[#ff7e29]"}>
        {t("auth.forgotPassword")}
      </Link>
      <Link
        href={`/auth/signin/email?${searchParams.toString()}`}
        className={"text-primary text-base hover:text-[#ff7e29]"}
        replace
      >
        {t("auth.emailLogin")}
      </Link>
    </div>
  );
}

"use client";
import { useShopT } from "@/i18n/shop/client";
import { useAdminT } from "@/i18n/admin/client";

import { PublicLink as Link } from "@/contexts/public-route-locale";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import SignInForm from "./form";

export default function SignInPage() {
  return (
    <>
      <Suspense>
        <Notice />
      </Suspense>
      <SignInForm />
      <Suspense fallback={<Links query="" />}>
        <QueryLinks />
      </Suspense>
    </>
  );
}

function Notice() {
  const params = useSearchParams();
  const t = useShopT();
  return params.get("social") === "unbound" ? (
    <p role="status" className="mb-3 text-sm">
      {t("shopHome.socialUnbound")}
    </p>
  ) : null;
}
function QueryLinks() {
  return <Links query={useSearchParams().toString()} />;
}
function Links({ query }: { query: string }) {
  const t = useAdminT();

  return (
    <div className={"mt-2.5 flex flex-wrap justify-between gap-x-3 gap-y-2"}>
      <Link href={"/auth/reset-password"} className={"text-primary text-base hover:text-[#ff7e29]"}>
        {t("auth.forgotPassword")}
      </Link>
      <Link
        href={`/auth/signin/email?${query}`}
        className={"text-primary text-base hover:text-[#ff7e29]"}
        replace
      >
        {t("auth.emailLogin")}
      </Link>
    </div>
  );
}

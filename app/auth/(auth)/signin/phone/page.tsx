"use client";
import { useAdminT } from "@/i18n/admin/client";

import { useSearchParams } from "next/navigation";
import SignInForm from "./form";
import { PublicLink as Link, PublicAnchor } from "@/contexts/public-route-locale";
import { Suspense } from "react";

export default function SignInByPhonePage() {
  return (
    <>
      <SignInForm />
      <Suspense fallback={<Links query="" />}>
        <QueryLinks />
      </Suspense>
    </>
  );
}

function QueryLinks() {
  return <Links query={useSearchParams().toString()} />;
}
function Links({ query }: { query: string }) {
  const t = useAdminT();

  return (
    <div className={"mt-2.5 flex justify-between"}>
      <PublicAnchor
        target={"_blank"}
        rel={"noopener noreferrer"}
        href={"/legal/help#account-recovery"}
        className={"text-primary text-base hover:text-[#ff7e29]"}
      >
        {t("auth.forgotAccount")}
      </PublicAnchor>
      <Link
        href={`/auth/signin?${query}`}
        className={"text-primary text-base hover:text-[#ff7e29]"}
        replace
      >
        {t("auth.passwordLogin")}
      </Link>
    </div>
  );
}

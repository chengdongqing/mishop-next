"use client";
import { useAdminT } from "@/i18n/admin/client";

import { useSearchParams } from "next/navigation";
import SignInForm from "./form";
import Link from "next/link";

export default function SignInByPhonePage() {
  return (
    <>
      <SignInForm />
      <Links />
    </>
  );
}

function Links() {
  const t = useAdminT();
  const searchParams = useSearchParams();

  return (
    <div className={"mt-2.5 flex justify-between"}>
      <a
        target={"_blank"}
        rel={"noopener noreferrer"}
        href={"https://account.xiaomi.com/helpcenter/faq/_/01.guide/02.login/faq-3"}
        className={"text-primary text-base hover:text-[#ff7e29]"}
      >
        {t("auth.forgotAccount")}
      </a>
      <Link
        href={`/auth/signin?${searchParams.toString()}`}
        className={"text-primary text-base hover:text-[#ff7e29]"}
        replace
      >
        {t("auth.passwordLogin")}
      </Link>
    </div>
  );
}

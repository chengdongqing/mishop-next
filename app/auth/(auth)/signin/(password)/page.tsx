"use client";
import { useAdminT } from "@/i18n/admin/client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import SignInForm from "./form";

export default function SignInPage() {
  const t = useAdminT();
  const params = useSearchParams();
  return (
    <>
      <SignInForm />
      <Links />
      <Link
        className="mt-3 block text-sm text-[var(--color-text-secondary)]"
        href={`/auth/signin/legacy?${params.toString()}`}
      >
        {t("auth.legacy")}
      </Link>
    </>
  );
}

function Links() {
  const t = useAdminT();
  const searchParams = useSearchParams();

  return (
    <div className={"mt-2.5 flex justify-between"}>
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

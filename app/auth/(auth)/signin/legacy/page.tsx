"use client";
import Link from "next/link";
import { useAdminT } from "@/i18n/admin/client";
import SignInForm from "../(password)/form";
export default function LegacyLoginPage() {
  const t = useAdminT();
  return (
    <>
      <p className="mb-4 text-sm text-[var(--color-text-secondary)]">{t("auth.legacyHelp")}</p>
      <SignInForm legacy />
      <Link className="mt-4 block text-primary" href="/auth/signin">
        {t("auth.passwordLogin")}
      </Link>
    </>
  );
}

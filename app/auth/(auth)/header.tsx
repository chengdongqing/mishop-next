import { auth } from "@/auth";
import StaticAuthLogout from "./static-auth-logout";
import LanguagePicker, { AuthLanguagePicker } from "@/components/ui/language-picker";
import MiLogo from "@/components/ui/mi-logo";
import Space from "@/components/ui/space";
import { AuthAppearancePicker } from "@/components/layout/admin-appearance";
import { signOut } from "@/services/auth";
import { getTranslations } from "next-intl/server";
import { PublicAnchor } from "@/contexts/public-route-locale";
import { ReactNode, Suspense } from "react";

export default async function Header({ staticRoute = false }: { staticRoute?: boolean } = {}) {
  const hasLogin = staticRoute ? false : !!(await auth());
  const t = await getTranslations("LayoutHeader");

  return (
    <header
      className={"flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3 sm:p-5"}
    >
      <Space size={10} className="auth-header-brand min-w-0 shrink-0">
        <MiLogo size={40} />
        <h2 className={"text-xl font-medium sm:text-[26px]"}>{t("title")}</h2>
      </Space>

      <div className="auth-header-actions flex min-w-0 flex-wrap items-center justify-end gap-x-1 gap-y-2">
        <nav className="auth-header-links flex flex-wrap items-center justify-end gap-x-2.5">
          <Space size={10} wrap className="auth-header-link-list justify-end">
            <LinkItem href={"/legal/terms"}>{t("userAgreement")}</LinkItem>
            <LinkItem href={"/legal/privacy"}>{t("privacyPolicy")}</LinkItem>
            <LinkItem href={"/legal/help"}>{t("helpCenter")}</LinkItem>
          </Space>
          <span className="auth-header-divider text-[var(--color-border)]" aria-hidden="true">
            |
          </span>
        </nav>
        <div className="auth-header-settings flex shrink-0 items-center gap-x-1">
          <Suspense fallback={<LanguagePicker />}>
            <AuthLanguagePicker />
          </Suspense>
          <span className="auth-header-divider text-[var(--color-border)]" aria-hidden="true">
            |
          </span>
          <Suspense fallback={null}>
            <AuthAppearancePicker />
          </Suspense>
          {staticRoute && <StaticAuthLogout />}
          {hasLogin && (
            <button
              className={"text-primary ms-2.5 cursor-pointer font-extralight"}
              onClick={async () => {
                "use server";
                await signOut(true);
              }}
            >
              {t("logout")}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

function LinkItem({ children, href }: { children: ReactNode; href: string }) {
  return (
    <PublicAnchor
      href={href}
      target={"_blank"}
      rel="noopener noreferrer"
      className={"hover:text-primary text-[var(--color-text-secondary)] duration-200"}
    >
      {children}
    </PublicAnchor>
  );
}

import { auth } from "@/auth";
import LanguagePicker, { AuthLanguagePicker } from "@/components/ui/language-picker";
import MiLogo from "@/components/ui/mi-logo";
import Space from "@/components/ui/space";
import { AuthAppearancePicker } from "@/components/layout/admin-appearance";
import { signOut } from "@/services/auth";
import { getTranslations } from "next-intl/server";
import { HTMLProps, Suspense } from "react";

export default async function Header() {
  const hasLogin = !!(await auth());
  const t = await getTranslations("LayoutHeader");

  return (
    <header className={"flex items-center justify-between p-5"}>
      <Space size={10}>
        <MiLogo size={40} />
        <h2 className={"text-[26px]"}>{t("title")}</h2>
      </Space>

      <div className={"flex items-center"}>
        <div>
          <Space size={10}>
            <LinkItem href={"https://cn.account.xiaomi.com/about/protocol/agreement"}>
              {t("userAgreement")}
            </LinkItem>
            <LinkItem href={"https://cn.account.xiaomi.com/about/protocol/privacy"}>
              {t("privacyPolicy")}
            </LinkItem>
            <LinkItem href={"https://cn.account.xiaomi.com/helpcenter"}>{t("helpCenter")}</LinkItem>
          </Space>
          <span className={"ml-[10] text-[#ddd]"}>|</span>
        </div>
        <Suspense fallback={<LanguagePicker />}>
          <AuthLanguagePicker />
        </Suspense>
        <span className={"ml-[10] text-[#ddd]"}>|</span>
        <Suspense fallback={null}>
          <AuthAppearancePicker />
        </Suspense>
        {hasLogin && (
          <button
            className={"text-primary ml-2.5 cursor-pointer font-extralight"}
            onClick={async () => {
              "use server";
              await signOut(true);
            }}
          >
            {t("logout")}
          </button>
        )}
      </div>
    </header>
  );
}

function LinkItem({ children, ...props }: HTMLProps<HTMLAnchorElement>) {
  return (
    <a
      {...props}
      target={"_blank"}
      rel="noopener noreferrer"
      className={"hover:text-primary font-extralight text-[#737373] duration-200"}
    >
      {children}
    </a>
  );
}

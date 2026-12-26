import { getShopT } from "@/i18n/shop/server";
import { Metadata } from "next";
import { PublicLink as Link } from "@/contexts/public-route-locale";
import { getTranslations } from "next-intl/server";
import ResetForm from "./form";
import TopBar from "./top-bar";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getShopT())("shopHome.resetTitle") };
}

export default async function ResetPasswordPage() {
  const t = await getTranslations("ResetPassword");

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[956px] flex-col px-4 sm:px-6 lg:px-0">
      <a href="#reset-main" className="skip-link">
        {(await getShopT())("shopHome.skipMain")}
      </a>
      <TopBar />
      <h1 className={"mb-4 pt-3 text-center text-xl dark:text-[hsla(0,0%,100%,.95)]"}>
        {t("title")}
      </h1>
      <main
        id="reset-main"
        tabIndex={-1}
        className={"flex min-w-0 flex-1 items-center justify-center py-5 sm:py-8"}
      >
        <div
          data-reset-card
          className={
            "w-full min-w-0 max-w-[450px] rounded-sm p-5 sm:p-[40px_45px] sm:shadow-[var(--shadow-panel)] dark:bg-[var(--color-bg-secondary)]"
          }
        >
          <ResetForm />
          <div className="mt-2.5 flex justify-start">
            <Link
              href="/auth/signin"
              className="text-primary cursor-pointer text-base hover:underline"
            >
              {(await getShopT())("shopHome.backToLogin")}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

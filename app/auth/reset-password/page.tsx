import { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import ResetForm from "./form";
import TopBar from "./top-bar";

export const metadata: Metadata = {
  title: "小米账号 - 重置密码",
};

export default async function ResetPasswordPage() {
  const t = await getTranslations("ResetPassword");

  return (
    <div className={"min-h-screen min-w-screen"}>
      <div className={"mx-auto flex min-h-screen flex-col w-[956]"}>
        <a href="#reset-main" className="skip-link">
          跳到主要内容
        </a>
        <TopBar />
        <h1 className={"mb-4 pt-3 text-center text-xl dark:text-[hsla(0,0%,100%,.95)]"}>
          {t("title")}
        </h1>
        <main id="reset-main" tabIndex={-1} className={"flex flex-1 items-center justify-center"}>
          <div
            className={
              "rounded-sm p-[40_45] shadow-[0_0_50px_0_hsla(0,0%,64%,.1)] w-[450] dark:bg-[#242424]"
            }
          >
            <ResetForm />
          </div>
        </main>
      </div>
    </div>
  );
}

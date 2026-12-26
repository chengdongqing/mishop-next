import DynamicRootDocument, { rootMetadata } from "@/components/layout/dynamic-root-document";
import { getShopT } from "@/i18n/shop/server";
import Footer from "@/app/auth/(auth)/footer";
import Header from "@/app/auth/(auth)/header";
import { UserInfoProvider } from "@/contexts/user-info-context";
import { getUserInfo } from "@/services/users";
import { PropsWithChildren } from "react";
import { redirect } from "next/navigation";
import type { Viewport } from "next";
import "./responsive.css";
import SideBar from "./side-bar";

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

async function AccountLayout({ children }: PropsWithChildren) {
  const t = await getShopT();
  const userInfo = await getUserInfo();
  if (!userInfo) redirect("/auth/signin");

  return (
    <UserInfoProvider userInfo={userInfo}>
      <div data-account-layout className={"flex min-h-screen min-w-0 flex-col"}>
        <a href="#account-main" className="skip-link">
          {t("shopHome.skipMain")}
        </a>
        <Header />
        <div
          className={
            "relative mx-auto my-5 flex flex-1 w-full min-w-0 max-w-[1440px] flex-col gap-5 px-4 pb-8 sm:px-6 lg:flex-row lg:px-[80px]"
          }
        >
          <SideBar />
          <main
            id="account-main"
            tabIndex={-1}
            className={"min-w-0 flex-1 rounded-sm shadow-[0_20px_50px_6px_#a3a3a31a]"}
          >
            {children}
          </main>
        </div>
        <Footer />
      </div>
    </UserInfoProvider>
  );
}

export const metadata = rootMetadata;
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <DynamicRootDocument>
      <AccountLayout>{children}</AccountLayout>
    </DynamicRootDocument>
  );
}

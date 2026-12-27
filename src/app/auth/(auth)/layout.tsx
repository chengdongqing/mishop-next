import { getShopT } from "@/i18n/shop/server";
import { getAdminT } from "@/i18n/admin/server";
import { Metadata, Viewport } from "next";
import Image from "next/image";
import { PropsWithChildren } from "react";
import Footer from "./footer";
import Header from "./header";
import MainCard from "./main-card";
import "./responsive.css";

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export async function generateMetadata(): Promise<Metadata> {
  return {
    description: (await getShopT())("shopHome.authDescription"),
    keywords:
      "小米帐号，小米账号，小米注册，注册，Mi Account，Xiaomi Account，Sign in，小米，帐号，账号，小米账户，小米帐户，登录，登陆，安全令牌，动态口令，小米注册，找回密码",
  };
}

export default async function AuthLayout({
  children,
  staticRoute = false,
}: PropsWithChildren<{ staticRoute?: boolean }>) {
  const t = await getAdminT();
  return (
    <div data-auth-layout className="flex min-h-dvh w-full">
      <a href="#auth-main" className="skip-link">
        {t("common.skip")}
      </a>
      <SideBar />
      <div className={"relative flex min-w-0 flex-1 flex-col"}>
        <Header staticRoute={staticRoute} />
        <div
          data-auth-form-region
          className="flex min-w-0 flex-1 flex-col items-center px-4 sm:px-6"
        >
          <div className="w-full max-w-[450px]">
            <MainCard>{children}</MainCard>
          </div>
        </div>
        <Footer />
      </div>
    </div>
  );
}

function SideBar() {
  return (
    <aside className="relative hidden w-[375px] shrink-0 xl:block">
      <Image
        src={
          "https://cdn.web-global.fds.api.mi-img.com/mcfe--mi-account/static/static/media/banner.92c693b4..jpg"
        }
        alt={""}
        fill
        sizes="375px"
        unoptimized
        priority
        className="object-cover"
      />
    </aside>
  );
}

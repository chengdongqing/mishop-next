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
        <div className={"flex min-w-0 flex-1 items-center justify-center px-4 sm:px-6"}>
          <div className={"my-6 w-full max-w-[450px] sm:my-12 xl:my-16 xl:min-h-[570px]"}>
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
    <aside className="hidden shrink-0 xl:block">
      <Image
        src={
          "https://cdn.web-global.fds.api.mi-img.com/mcfe--mi-account/static/static/media/banner.92c693b4..jpg"
        }
        alt={""}
        width={750}
        height={1800}
        unoptimized
        priority
        className={"h-full min-h-dvh w-[375px] object-cover"}
      />
    </aside>
  );
}

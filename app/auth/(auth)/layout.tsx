import { getShopT } from "@/i18n/shop/server";
import { getAdminT } from "@/i18n/admin/server";
import { Metadata } from "next";
import Image from "next/image";
import { PropsWithChildren } from "react";
import Footer from "./footer";
import Header from "./header";
import MainCard from "./main-card";

export async function generateMetadata(): Promise<Metadata> {
  return {
    description: (await getShopT())("shopHome.authDescription"),
    keywords:
      "小米帐号，小米账号，小米注册，注册，Mi Account，Xiaomi Account，Sign in，小米，帐号，账号，小米账户，小米帐户，登录，登陆，安全令牌，动态口令，小米注册，找回密码",
  };
}

export default async function AuthLayout({ children }: PropsWithChildren) {
  const t = await getAdminT();
  return (
    <div className={"flex min-h-screen"}>
      <a href="#auth-main" className="skip-link">
        {t("common.skip")}
      </a>
      <SideBar />
      <div className={"relative flex min-w-0 flex-1 flex-col"}>
        <Header />
        <div className={"flex flex-1 items-center justify-center"}>
          <div className={"my-20 w-[450px] min-h-[570px]"}>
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
    <aside>
      <Image
        src={
          "https://cdn.web-global.fds.api.mi-img.com/mcfe--mi-account/static/static/media/banner.92c693b4..jpg"
        }
        alt={""}
        width={750}
        height={1800}
        unoptimized
        priority
        className={"min-h-screen w-[375] object-cover"}
      />
    </aside>
  );
}

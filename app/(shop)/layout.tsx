import { connection } from "next/server";
import { CartProvider } from "@/contexts/cart-context";
import { UserInfoProvider } from "@/contexts/user-info-context";
import { getUserInfo } from "@/services/users";
import { findHeaderNavs } from "@/services/layout";
import { findHotProductNames } from "@/modules/products/read";
import { PropsWithChildren } from "react";
import Footer from "./footer";
import Header from "./header";
import BehaviorTracker from "./behavior-tracker";

export default async function ShopLayout({ children }: PropsWithChildren) {
  await connection();
  const navsPromise = findHeaderNavs();
  const hotNamesPromise = findHotProductNames();

  return (
    <UserInfoProvider userInfo={await getUserInfo()}>
      <CartProvider>
        <BehaviorTracker />
        <div className="storefront" lang="zh-CN" dir="ltr">
          <a href="#shop-main" className="skip-link">
            跳到主要内容
          </a>
          <Header navsPromise={navsPromise} hotNamesPromise={hotNamesPromise} />
          <main id="shop-main" tabIndex={-1}>
            {children}
          </main>
          <Footer />
        </div>
      </CartProvider>
    </UserInfoProvider>
  );
}

import ShopLanguageDialog from "@/components/layout/shop-language-dialog";
import { useShopT } from "@/i18n/shop/client";
import ShopAppearanceSwitch from "@/components/layout/shop-appearance-switch";
import { NavItem, Sep } from "@/components/layout/navigation-items";
import MiniCart from "./mini-cart";
import UserNavs from "@/components/layout/user-navs";

export default function TopBar() {
  return (
    <section className={"h-[40px] bg-[#333]"}>
      <div className={"w-primary flex justify-between gap-3 text-xs text-[#b0b0b0]"}>
        <Left />
        <Right />
      </div>
    </section>
  );
}

function Left() {
  const t = useShopT();
  return (
    <nav className="min-w-0 whitespace-nowrap">
      <ul className={"flex items-center"}>
        <NavItem title={t("shop.mi")} href={"https://www.mi.com/"} />
        <Sep />
        <NavItem title={t("shop.store")} href={"https://www.mi.com/shop"} />
        <Sep />
        <NavItem title={t("shop.hyperos")} href={"https://hyperos.mi.com/"} target={"_blank"} />
        <Sep />
        <NavItem title={t("shop.ev")} href={"https://www.xiaomiev.com/"} target={"_blank"} />
        <Sep />
        <NavItem title={t("shop.cloud")} href={"https://i.mi.com/"} target={"_blank"} />
        <Sep />
        <NavItem title={"IoT"} href={"https://iot.mi.com"} target={"_blank"} />
        <Sep />
        <NavItem title={t("shop.youpin")} href={"https://youpin.mi.com/"} target={"_blank"} />
        <Sep />
        <NavItem title={t("shop.ai")} href={"https://xiaoai.mi.com/"} target={"_blank"} />
        <Sep />
        <NavItem
          title={t("shop.licenses")}
          href={"https://www.mi.com/aptitude/list/?id=88"}
          target={"_blank"}
        />
        <Sep />
        <NavItem
          title={t("shop.rules")}
          href={"https://www.mi.com/aptitude/list/"}
          target={"_blank"}
        />
        <Sep />
        <NavItem title={t("shop.app")} href={"https://www.mi.com/appdownload/"} target={"_blank"} />
        <Sep />
        <li className="shop-topbar-setting">
          <ShopLanguageDialog />
        </li>
        <li className="shop-topbar-setting">
          <ShopAppearanceSwitch />
        </li>
      </ul>
    </nav>
  );
}

function Right() {
  return (
    <ul className={"flex shrink-0 items-center whitespace-nowrap"}>
      <UserNavs />
      <MiniCart />
    </ul>
  );
}

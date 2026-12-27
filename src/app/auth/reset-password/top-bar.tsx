import { PublicAnchor } from "@/contexts/public-route-locale";
import { getShopT } from "@/i18n/shop/server";
import { PrivacyIcon } from "@/components/icons/privacy-icon";
import LanguagePicker from "@/components/ui/language-picker";
import ShopAppearanceSwitch from "@/components/layout/shop-appearance-switch";

export default async function TopBar() {
  const t = await getShopT();
  return (
    <div data-reset-header className={"flex flex-wrap items-center justify-between gap-3 py-4"}>
      <div className="flex items-center gap-2">
        <LanguagePicker />
        <ShopAppearanceSwitch />
      </div>
      <div
        className={
          "flex items-center gap-x-3 pe-2 text-[rgba(0,0,0,.5)] dark:text-[var(--color-primary)]"
        }
      >
        <PublicAnchor
          href={"/legal/privacy"}
          target={"_blank"}
          rel={"noreferrer"}
          className={"hover:not-dark:text-[rgba(0,0,0,.6)]"}
        >
          <PrivacyIcon className={"w-4.5"} />
        </PublicAnchor>
        <PublicAnchor
          href={"/legal/help"}
          target={"_blank"}
          rel={"noreferrer"}
          className={"underline hover:not-dark:text-[rgba(0,0,0,.6)]"}
        >
          {t("shopHome.help")}
        </PublicAnchor>
      </div>
    </div>
  );
}

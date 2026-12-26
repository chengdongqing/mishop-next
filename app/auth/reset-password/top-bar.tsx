import { getShopT } from "@/i18n/shop/server";
import { PrivacyIcon } from "@/components/icons";
import LanguagePicker from "@/components/ui/language-picker";

export default async function TopBar() {
  const t = await getShopT();
  return (
    <div className={"flex flex-wrap items-center justify-between gap-3 py-4"}>
      <LanguagePicker />
      <div
        className={
          "flex items-center gap-x-3 pe-2 text-[rgba(0,0,0,.5)] dark:text-[var(--color-primary)]"
        }
      >
        <a
          href={"/legal/privacy"}
          target={"_blank"}
          rel={"noreferrer"}
          className={"hover:not-dark:text-[rgba(0,0,0,.6)]"}
        >
          <PrivacyIcon className={"w-4.5"} />
        </a>
        <a
          href={"/legal/help"}
          target={"_blank"}
          rel={"noreferrer"}
          className={"underline hover:not-dark:text-[rgba(0,0,0,.6)]"}
        >
          {t("shopHome.help")}
        </a>
      </div>
    </div>
  );
}

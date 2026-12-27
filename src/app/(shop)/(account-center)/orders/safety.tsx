import { getShopT } from "@/i18n/shop/server";
export default async function Safety() {
  const t = await getShopT();
  return (
    <>
      {t("shop.fraudWarning")}
      <a
        href={"https://www.mi.com/service/buy/Avoid%20Fraud"}
        target={"_blank"}
        className={"cursor-pointer"}
      >
        {t("shop.learnMore")}
      </a>
    </>
  );
}

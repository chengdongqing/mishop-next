import { getShopT } from "@/i18n/shop/server";
import { Metadata } from "next";
import Title from "../title";
import AccountLinks from "./account-links";
import AccountSecurity from "./account-security";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getShopT())("shopHome.accountSecurityTitle") };
}

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: "password" }>;
}) {
  const t = await getShopT();
  const { action } = await searchParams;

  return (
    <>
      <Title>{t("shopHome.loginMethods")}</Title>
      <AccountLinks action={action} />
      <Title>{t("shopHome.accountSecurity")}</Title>
      <AccountSecurity />
    </>
  );
}

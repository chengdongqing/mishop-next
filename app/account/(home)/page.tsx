import { getShopT } from "@/i18n/shop/server";
import { Metadata } from "next";
import Title from "../title";
import AccountLinks from "./account-links";
import SocialLinks from "./social-links";
import { socialLinkStatus } from "@/modules/auth/social-link-repository";
import { requireUserId } from "@/modules/auth/session";
import AccountSecurity from "./account-security";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getShopT())("shopHome.accountSecurityTitle") };
}

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: "password"; social?: string }>;
}) {
  const t = await getShopT();
  const { action, social } = await searchParams;
  const links = await socialLinkStatus(await requireUserId());

  return (
    <>
      <Title>{t("shopHome.loginMethods")}</Title>
      <AccountLinks action={action} />
      <SocialLinks links={links} result={social} />
      <Title>{t("shopHome.accountSecurity")}</Title>
      <AccountSecurity />
    </>
  );
}

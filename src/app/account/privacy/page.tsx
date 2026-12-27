import { getShopT } from "@/i18n/shop/server";
import { Metadata } from "next";
import Title from "../title";
import Privacy from "./privacy";
import AnalyticsPreference from "./analytics-preference";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getShopT())("shopHome.accountPrivacyTitle") };
}

export default async function PrivacyPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: "delete" }>;
}) {
  const t = await getShopT();
  const { action } = await searchParams;

  return (
    <>
      <Title>{t("shopHome.accountPrivacy")}</Title>
      <AnalyticsPreference />
      <Privacy action={action} />
    </>
  );
}

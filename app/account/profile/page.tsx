import { getShopT } from "@/i18n/shop/server";
import { Metadata } from "next";
import Title from "../title";
import ProfileForm from "./form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getShopT())("shopHome.accountProfileTitle") };
}

export default async function ProfilePage() {
  const t = await getShopT();
  return (
    <>
      <Title>{t("shopHome.personalInfo")}</Title>
      <ProfileForm />
    </>
  );
}

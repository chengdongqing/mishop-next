import { siteTitle } from "@/modules/storefront/seo";
import { getShopT } from "@/i18n/shop/server";
import { Metadata } from "next";
import Cart from "../cart";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShopT();
  return { title: t("shop.cartTitle") + " · " + (await siteTitle(t("shop.store"))) };
}

export default async function CartPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const t = await getShopT();
  const { checkout } = await searchParams;
  return (
    <>
      {checkout === "changed" && (
        <p role="alert" className="py-3 text-center text-primary">
          {t("shop.cartChanged")}
        </p>
      )}
      <Cart />
    </>
  );
}

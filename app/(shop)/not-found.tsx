import { getShopT } from "@/i18n/shop/server";
import PageState from "@/components/layout/page-state";
import Link from "next/link";
export default async function ShopNotFound() {
  const t = await getShopT();
  return (
    <PageState title={t("shopHome.notFound")} description={t("shopHome.notFoundDescription")}>
      <Link href="/search" className="text-primary">
        {t("shopHome.allProducts")}
      </Link>
    </PageState>
  );
}

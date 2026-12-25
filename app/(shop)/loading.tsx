"use client";
import { useShopT } from "@/i18n/shop/client";
import Loading from "@/components/ui/loading";

export default function ShopLoading() {
  const t = useShopT();
  return <Loading role="status" aria-label={t("shopHome.shopLoading")} className="min-h-[45vh]" />;
}

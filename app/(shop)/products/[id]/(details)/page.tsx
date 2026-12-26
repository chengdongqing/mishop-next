import { headers } from "next/headers";
import {
  localePath,
  localizedPublicHref,
  SHOP_LOCALE_HEADER,
} from "@/modules/storefront/locale-path";
import { findProductDetails } from "@/modules/products/read";
import { isRegisteredTemplate } from "@/modules/products/presentation";
import ShopSkeleton from "@/components/ui/shop-skeleton";
import dynamic from "next/dynamic";
import { redirect } from "next/navigation";

export default async function ProductDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const item = await findProductDetails(id);
  if (!item || !isRegisteredTemplate(item.detailMode, item.detailTemplate)) {
    const lang = (await headers()).get(SHOP_LOCALE_HEADER);
    const locale = lang ? localePath("/" + lang) : undefined;
    const path = `/products/${id}/buy`;
    redirect(locale ? localizedPublicHref(path, locale) : path);
  }
  return <DetailsPage />;
}
const DetailsPage = dynamic(() => import("./xiaomi-13-ultra"), {
  loading: () => <ShopSkeleton variant="introduction" contentOnly />,
});

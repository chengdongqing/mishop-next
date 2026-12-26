import { findProductDetails } from "@/modules/products/read";
import { isRegisteredTemplate } from "@/modules/products/presentation";
import ShopSkeleton from "@/components/ui/shop-skeleton";
import dynamic from "next/dynamic";
import { redirect } from "next/navigation";

export default async function ProductSpecsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const item = await findProductDetails(id);
  if (!item || !isRegisteredTemplate(item.detailMode, item.detailTemplate))
    redirect(`/products/${id}/buy`);
  return <SpecsPage />;
}
const SpecsPage = dynamic(() => import("./xiaomi-13-ultra"), {
  loading: () => <ShopSkeleton variant="specifications" contentOnly />,
});

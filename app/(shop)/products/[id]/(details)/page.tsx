import { findProductDetails } from "@/modules/products/read";
import { isRegisteredTemplate } from "@/modules/products/presentation";
import Loading from "@/components/ui/loading";
import dynamic from "next/dynamic";
import { redirect } from "next/navigation";

export default async function ProductDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const item = await findProductDetails(id);
  if (!item || !isRegisteredTemplate(item.detailMode, item.detailTemplate))
    redirect(`/products/${id}/buy`);
  return <DetailsPage />;
}
const DetailsPage = dynamic(() => import("./xiaomi-13-ultra"), { loading: () => <Loading /> });

import Loading from "@/components/ui/loading";
import dynamic from "next/dynamic";
import { redirect } from "next/navigation";

export default async function ProductSpecsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id !== "xiaomi-15-ultra") redirect(`/products/${id}/buy`);
  return <SpecsPage />;
}
const SpecsPage = dynamic(() => import("./xiaomi-13-ultra"), { loading: () => <Loading /> });

import { redirect } from "next/navigation";
export default async function RetiredNativeCustomize({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sku?: string }>;
}) {
  const { id } = await params,
    { sku } = await searchParams;
  if (!/^\d+$/.test(id)) redirect("/");
  redirect("/products/" + id + "/customize" + (sku && /^\d+$/.test(sku) ? "?sku=" + sku : ""));
}

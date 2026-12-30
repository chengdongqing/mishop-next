import { forbidden, notFound } from "next/navigation";
import { requireCatalogReader } from "@/modules/admin/catalog";
import DynamicEditorRoute from "../editor-route";
import { dynamicEditorParams } from "../route-params";
import { parseDynamicPageId } from "@/modules/products/presentation";
export default async function ExistingDynamicPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ product?: string | string[]; copy?: string | string[] }>;
}) {
  const id = parseDynamicPageId((await params).id);
  if (!id) notFound();
  const reader = await requireCatalogReader("/admin/products/dynamic-details/" + id);
  if (!reader.canReadCatalog || !reader.canEditCatalog || !reader.canPublish) forbidden();
  return (
    <DynamicEditorRoute
      adminUserId={reader.id}
      id={id}
      {...dynamicEditorParams(await searchParams)}
    />
  );
}

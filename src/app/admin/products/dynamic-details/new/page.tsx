import { forbidden } from "next/navigation";
import { requireCatalogReader } from "@/modules/admin/catalog";
import DynamicEditorRoute from "../editor-route";
import { dynamicEditorParams } from "../route-params";
export default async function NewDynamicPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string | string[]; copy?: string | string[] }>;
}) {
  const reader = await requireCatalogReader("/admin/products/dynamic-details/new");
  if (!reader.canReadCatalog || !reader.canEditCatalog || !reader.canPublish) forbidden();
  return (
    <DynamicEditorRoute adminUserId={reader.id} {...dynamicEditorParams(await searchParams)} />
  );
}

import { getAdminT } from "@/i18n/admin/server";
import { requireCatalogReader } from "@/modules/admin/catalog";
import { forbidden } from "next/navigation";
import DynamicPageLibrary from "./library";
export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("nav.dynamicPages"), robots: { index: false, follow: false } };
}
export default async function DynamicPages() {
  const reader = await requireCatalogReader("/admin/products/dynamic-details");
  if (!reader.canReadCatalog || !reader.canEditCatalog) forbidden();
  return <DynamicPageLibrary canPublish={reader.canPublish === true} />;
}

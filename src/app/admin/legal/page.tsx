import { Suspense } from "react";
import { requireCatalogReader } from "@/modules/admin/catalog";
import { readLegalDocuments } from "@/modules/legal/repository";
import { forbidden } from "next/navigation";
import { getAdminT } from "@/i18n/admin/server";
import LegalEditor from "./editor";
import AdminPageHeader from "@/components/admin/page-header";
import "../../legal/legal.css";
export const metadata = { robots: { index: false, follow: false } };
export default async function AdminLegalPage() {
  if (!(await requireCatalogReader("/admin/legal")).canManageLegal) forbidden();
  const t = await getAdminT();
  return (
    <section className="min-w-0 space-y-4">
      <AdminPageHeader variant="workspace" title={t("legal.title")} />
      <Suspense fallback={<LegalEditor initial={[]} available={false} loading />}>
        <Documents />
      </Suspense>
    </section>
  );
}
async function Documents() {
  const data = await readLegalDocuments();
  return <LegalEditor initial={data.records} available={data.available} />;
}

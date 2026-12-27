import { Suspense } from "react";
import { requireCatalogReader } from "@/modules/admin/catalog";
import { readLegalDocuments } from "@/modules/legal/repository";
import { forbidden } from "next/navigation";
import { getAdminT } from "@/i18n/admin/server";
import LegalEditor from "./editor";
import "../../legal/legal.css";
export const metadata = { robots: { index: false, follow: false } };
export default async function AdminLegalPage() {
  if (!(await requireCatalogReader("/admin/legal")).canManageContent) forbidden();
  const t = await getAdminT();
  return (
    <section className="min-w-0 space-y-4">
      <header className="rounded-2xl border admin-page-hero p-6">
        <h1 className="text-2xl font-semibold">{t("legal.title")}</h1>
        <p className="mt-1 text-sm text-[var(--admin-muted)]">{t("legal.description")}</p>
      </header>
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

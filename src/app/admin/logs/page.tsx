import AdminPageHeader from "@/components/admin/page-header";
import { getAdminT } from "@/i18n/admin/server";
import { requireAdminPermission } from "@/modules/admin/catalog";
import { readDiagnostics, readDiagnosticAudits } from "@/modules/diagnostics/read";
import DiagnosticsPanel from "./panel";

export const metadata = { title: "日志诊断 · 商城管理", robots: { index: false, follow: false } };
export default async function DiagnosticsPage() {
  await requireAdminPermission("canReadDiagnostics", "/admin/logs");
  const t = await getAdminT();
  const [initial, audits] = await Promise.all([
    readDiagnostics({}),
    readDiagnosticAudits().catch(() => null),
  ]);
  return (
    <section className="min-w-0 space-y-5">
      <AdminPageHeader title={t("nav.diagnostics")} description={t("logs.intro")} />
      <DiagnosticsPanel initial={initial} audits={audits} />
    </section>
  );
}

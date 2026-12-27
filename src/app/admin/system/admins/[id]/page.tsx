import { DetailReturnLink } from "@/components/ui/list-detail-flow";
import { Suspense } from "react";
import { Bar } from "@/components/admin/admin-skeleton";
import { getAdminT } from "@/i18n/admin/server";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import { readAdministratorEditor } from "@/modules/admin/administrators";
import PermissionEditor from "./permission-editor";
export const metadata = { title: "管理员权限 · 商城管理", robots: { index: false, follow: false } };
export default async function PermissionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const t = await getAdminT();
  const { id } = await params;
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) < 1) notFound();
  const { mode } = await searchParams;
  const result = readAdministratorEditor(Number(id));
  return (
    <section className="space-y-5">
      <DetailReturnLink
        href="/admin/system/admins"
        className="inline-flex gap-2 items-center text-sm text-neutral-600 hover:text-primary"
      >
        <ArrowLeftIcon className="size-4 rtl:rotate-180" />
        {t("system.backAdmins")}
      </DetailReturnLink>
      <header className="rounded-2xl border admin-page-hero p-6">
        <Suspense
          fallback={
            <div className="grid gap-2">
              {mode === "remove" ? (
                <h1 className="text-3xl font-semibold">{t("system.removeAdmin")}</h1>
              ) : (
                <Bar width="180px" height={36} />
              )}
              <Bar width="260px" height={20} />
            </div>
          }
        >
          <Identity result={result} mode={mode} />
        </Suspense>
      </header>
      <Suspense
        key={id + mode}
        fallback={
          <div
            aria-busy="true"
            className="grid gap-4 rounded-xl border border-neutral-200 bg-white p-6"
          >
            <Bar width="30%" height={28} />
            <Bar width="75%" height={36} />
          </div>
        }
      >
        <Editor result={result} mode={mode} />
      </Suspense>
    </section>
  );
}
type Props = { result: ReturnType<typeof readAdministratorEditor>; mode?: string };
async function Identity({ result, mode }: Props) {
  const [target, t] = await Promise.all([result, getAdminT()]);
  return (
    <>
      <h1 className="text-3xl font-semibold">
        {mode === "remove"
          ? t("system.removeAdmin")
          : target.previous
            ? t("system.editAdmin")
            : t("system.grantAdmin")}
      </h1>
      <p className="wrap-anywhere text-sm text-neutral-600 mt-2">
        {target.name} · <span dir="ltr">{target.email ?? t("catalog.notLinked")}</span> · #
        {target.id}
      </p>
    </>
  );
}
async function Editor({ result, mode }: Props) {
  const [target, t] = await Promise.all([result, getAdminT()]);
  return (
    <>
      {target.protected ? (
        <div className="rounded-xl border border-neutral-200 p-5 bg-white text-neutral-600">
          {t("system.ownerProtect")}
        </div>
      ) : !target.enabled && mode !== "remove" ? (
        <div className="rounded-xl border border-neutral-200 p-5 bg-white text-neutral-600">
          {t("system.disabledProtect")}
        </div>
      ) : (
        <PermissionEditor target={target} remove={mode === "remove"} />
      )}
    </>
  );
}

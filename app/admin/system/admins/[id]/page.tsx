import { getAdminT } from "@/i18n/admin/server";
import Link from "next/link";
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
  const { mode } = await searchParams,
    target = await readAdministratorEditor(Number(id));
  return (
    <section className="space-y-5">
      <Link
        href="/admin/system/admins"
        className="inline-flex gap-2 items-center text-sm text-neutral-600 hover:text-primary"
      >
        <ArrowLeftIcon className="size-4" />
        {t("system.backAdmins")}
      </Link>
      <header className="rounded-2xl border admin-page-hero p-6">
        <p className="mb-2 text-xs font-semibold text-[var(--action-text)]">
          {t("system.permissionCrumb")}
        </p>
        <h1 className="text-3xl font-semibold">
          {mode === "remove"
            ? t("system.removeAdmin")
            : target.previous
              ? t("system.editAdmin")
              : t("system.grantAdmin")}
        </h1>
        <p className="text-sm text-neutral-600 mt-2">
          {target.name} · <span dir="ltr">{target.email ?? t("catalog.notLinked")}</span> · #
          {target.id}
        </p>
      </header>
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
    </section>
  );
}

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
        返回管理员与权限
      </Link>
      <header className="rounded-2xl border border-orange-100 bg-gradient-to-br from-white to-orange-50 p-6">
        <p className="mb-2 text-xs font-semibold text-[var(--action-text)]">
          系统管理 / 管理员权限
        </p>
        <h1 className="text-3xl font-semibold">
          {mode === "remove" ? "移除管理员" : target.previous ? "编辑管理员权限" : "授予管理员权限"}
        </h1>
        <p className="text-sm text-neutral-600 mt-2">
          {target.name} · {target.phone} · #{target.id}
        </p>
      </header>
      {target.protected ? (
        <div className="rounded-xl border border-neutral-200 p-5 bg-white text-neutral-600">
          系统所有者受保护，不允许修改自身或其他系统所有者的权限。
        </div>
      ) : !target.enabled && mode !== "remove" ? (
        <div className="rounded-xl border border-neutral-200 p-5 bg-white text-neutral-600">
          该账号已禁用，不能授予或编辑后台权限。
        </div>
      ) : (
        <PermissionEditor target={target} remove={mode === "remove"} />
      )}
    </section>
  );
}

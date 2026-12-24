import { readAdministrators } from "@/modules/admin/administrators";
import type { Query } from "@/lib/query";
import { parseAdministratorView } from "./query";
import { permissions } from "@/modules/admin/admin-permissions";
import AdministratorManager from "./manager";
export const metadata = {
  title: "管理员与权限 · 商城管理",
  robots: { index: false, follow: false },
};
export default async function AdministratorsPage({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const { page, view } = parseAdministratorView(await searchParams);
  const { roles, rows, actorId, events, total, current, size } = await readAdministrators(
    page,
    view,
  );
  const labels = (data: Record<string, boolean> | null) =>
    data
      ? permissions
          .filter((p) => data[p.key])
          .map((p) => p.label)
          .join("、") || "无业务权限"
      : "无后台权限";
  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-orange-100 bg-gradient-to-br from-white to-orange-50 p-6">
        <p className="mb-2 text-xs font-semibold tracking-wider text-[var(--action-text)]">
          系统管理
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">管理员与权限</h1>
        <p className="mt-2 text-sm text-neutral-600">
          按岗位分配后台操作能力，保留授权变更记录；系统所有者受保护。
        </p>
      </header>
      <AdministratorManager
        roles={roles}
        rows={rows.map((r) => ({ ...r, name: r.name || "未设置昵称" }))}
        actorId={actorId}
        total={total}
        current={current}
        size={size}
        view={view}
      />
      <section className="rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold">最近权限变更</h2>
        {!events.length ? (
          <p className="py-5 text-sm text-neutral-500">暂无权限变更记录。</p>
        ) : (
          <div className="divide-y divide-neutral-100">
            {events.map((e) => (
              <div key={e.id} className="py-4 text-sm">
                <p className="font-medium">
                  管理员 #{e.actorId} → 账号 #{e.targetId}
                </p>
                <p className="mt-1 text-neutral-600">
                  {labels(e.beforeData)} → {labels(e.afterData)}
                </p>
                <p className="mt-1 text-neutral-500">
                  {e.reason} · {e.createdAt.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

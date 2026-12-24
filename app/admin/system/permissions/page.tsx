import { requireOwner } from "@/modules/admin/administrators";
import { permissions } from "@/modules/admin/admin-permissions";
export default async function PermissionList() {
  await requireOwner("/admin/system/permissions");
  return (
    <section>
      <h1 className="text-3xl font-semibold">权限清单</h1>
      <p className="my-5 text-neutral-600">
        仅展示已接入的业务权限。系统所有者专属的管理员、角色与授权管理能力不可分配。
      </p>
      <dl className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white px-6">
        {permissions.map((p) => (
          <div className="grid grid-cols-[160px_1fr_210px] py-4" key={p.key}>
            <dt className="font-semibold">
              <span className="block text-xs font-normal text-neutral-500">{p.group}</span>
              {p.label}
            </dt>
            <dd>
              {p.description}
              {p.requires && (
                <small className="block text-neutral-500">
                  需同时授权「{permissions.find((item) => item.key === p.requires)?.label}」
                </small>
              )}
            </dd>
            <dd className="text-sm text-neutral-500">{p.key}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import {
  permissions,
  combineRoles,
  togglePermission,
  validGrant,
} from "@/modules/admin/admin-permissions";
import type { readRole } from "@/modules/admin/role-queries";
import Checkbox from "@/components/ui/checkbox";
import Button, { ButtonLink } from "@/components/ui/button";
import { mutateRole } from "./actions";
const path = "/admin/system/roles";
const groups = Object.groupBy(permissions, (p) => p.group);
export default function RoleForm({ role }: { role?: Awaited<ReturnType<typeof readRole>> }) {
  const router = useRouter(),
    [name, setName] = useState(role?.name ?? ""),
    [grants, setGrants] = useState(combineRoles(role ? [role] : [])),
    [pending, start] = useTransition(),
    [error, show] = useState("");
  const count = permissions.filter((p) => grants[p.key]).length;
  const changed =
    !role ||
    role.name !== name.trim() ||
    permissions.some((p) => grants[p.key] !== role.grants[p.key]);
  const disabled = !changed || !name.trim() || !validGrant(grants);
  function save() {
    if (disabled || pending) return;
    if (
      role?.members &&
      !window.confirm("保存后将立即更新 " + role.members + " 名关联管理员的岗位权限，确认保存？")
    )
      return;
    show("");
    start(async () => {
      try {
        const result = await mutateRole({
          action: "save",
          name,
          grants,
          id: role?.id,
          revision: role?.revision,
          expectedMembers: role?.members,
        });
        if (!result.ok) {
          show(result.error);
          return;
        }
        router.push(path);
      } catch {
        show("保存结果未确认，请刷新核对。");
      }
    });
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="space-y-5"
    >
      <Link
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-primary"
        href={path}
      >
        <ArrowLeftIcon className="size-4" />
        返回角色列表
      </Link>
      <header className="rounded-2xl border border-orange-100 bg-gradient-to-br from-white to-orange-50 p-6">
        <p className="mb-2 text-xs font-semibold text-[var(--action-text)]">系统管理 / 角色管理</p>
        <h1 className="text-3xl font-semibold">{role ? "编辑角色" : "新增角色"}</h1>
        {role && (
          <p className="mt-2 text-sm text-neutral-600">
            当前关联 {role.members} 名管理员，保存后权限立即生效。
          </p>
        )}
      </header>
      <section className="rounded-xl border border-neutral-200 bg-white p-5">
        <label className="flex items-center gap-5 font-medium">
          角色名称
          <input
            required
            maxLength={64}
            className="w-96 rounded-lg border border-neutral-300 px-3 py-2.5 text-sm font-normal focus:border-primary"
            placeholder="请输入角色名称"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
      </section>
      <section className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white px-5">
        <div className="py-5">
          <h2 className="text-lg font-semibold">业务权限</h2>
          <p className="mt-1 text-sm text-neutral-500">
            选择操作权限时自动勾选所需的查看权限。取消查看权限时，会同时移除依赖它的操作权限。
          </p>
        </div>
        {Object.entries(groups).map(([group, items]) => (
          <fieldset className="py-5" key={group}>
            <legend className="float-left w-32 text-sm font-semibold">{group}</legend>
            <div className="ml-32 grid grid-cols-2 gap-x-5 gap-y-4">
              {items.map((p) => (
                <Checkbox
                  key={p.key}
                  aria-label={p.label}
                  checked={grants[p.key]}
                  onChange={(checked) => setGrants((old) => togglePermission(old, p.key, checked))}
                >
                  <span className="block text-sm font-medium">{p.label}</span>
                  <span className="mt-0.5 block text-xs text-neutral-500">{p.description}</span>
                </Checkbox>
              ))}
            </div>
          </fieldset>
        ))}
      </section>
      <div className="sticky bottom-0 z-10 flex items-center gap-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
        <span aria-live="polite" className="mr-auto text-sm text-neutral-600">
          已选 <strong className="text-[var(--action-text)]">{count}</strong> / {permissions.length}{" "}
          项权限
        </span>
        {error && (
          <span role="alert" className="text-sm text-red-700">
            {error}
          </span>
        )}
        <ButtonLink href={path} outlined gray className="w-auto px-5">
          取消
        </ButtonLink>
        <Button type="submit" disabled={disabled} loading={pending} className="w-auto px-5">
          保存角色
        </Button>
      </div>
    </form>
  );
}

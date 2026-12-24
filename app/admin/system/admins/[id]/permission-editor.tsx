"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Checkbox from "@/components/ui/checkbox";
import Button, { ButtonLink } from "@/components/ui/button";
import {
  togglePermission,
  combineRoles,
  emptyPermissions,
  permissions,
  type Permissions,
} from "@/modules/admin/admin-permissions";
import { updateAdministrator } from "../actions";
export default function PermissionEditor({
  target,
  remove,
}: {
  target: {
    id: number;
    previous: Permissions | null;
    roles?: { id: number; name: string; grants: Record<string, boolean> }[];
    roleIds?: number[];
  };
  remove: boolean;
}) {
  const router = useRouter(),
    [next, setNext] = useState<Permissions>(target.previous ?? { ...emptyPermissions }),
    [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [pending, start] = useTransition();
  const [selected, select] = useState(target.roleIds ?? []);
  const [byRole, mode] = useState(!!target.roleIds?.length);
  const roles = target.roles ?? [];
  const effective = byRole ? combineRoles(roles.filter((r) => selected.includes(r.id))) : next;
  function save() {
    if (remove && reason.trim().length < 2) return;
    setError("");
    start(async () => {
      try {
        const r = await updateAdministrator({
          targetId: target.id,
          previous: target.previous,
          next: remove ? null : effective,
          previousRoleIds: target.roleIds ?? [],
          roleIds: remove || !byRole ? [] : selected,
          reason,
        });
        if (!r.ok) {
          setError(r.error);
          return;
        }
        router.replace("/admin/system/admins");
        router.refresh();
      } catch {
        setError("未能确认保存，请刷新核对");
      }
    });
  }

  const changed =
    (byRole ? selected.toSorted((a, b) => a - b) : []).join() !== (target.roleIds ?? []).join() ||
    permissions.some((p) => effective[p.key] !== !!target.previous?.[p.key]);
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <section className="p-6 border border-neutral-200 rounded-xl bg-white shadow-sm">
        {!remove ? (
          <>
            <h2 className="text-lg font-semibold">业务权限</h2>
            <div className="my-4 flex gap-6">
              {["自定义授权", "按角色授权"].map((label, i) => (
                <label key={label}>
                  <input
                    className="mr-2"
                    type="radio"
                    name="mode"
                    checked={byRole === !!i}
                    onChange={() => mode(!!i)}
                  />
                  {label}
                </label>
              ))}
            </div>
            {byRole ? (
              <>
                <div className="grid grid-cols-2 gap-4">
                  {roles.map((r) => (
                    <Checkbox
                      key={r.id}
                      checked={selected.includes(r.id)}
                      onChange={(value) =>
                        select(value ? [...selected, r.id] : selected.filter((id) => id !== r.id))
                      }
                    >
                      {r.name}
                    </Checkbox>
                  ))}
                </div>
                <p className="mt-4">
                  {!roles.length
                    ? "请先到角色管理创建角色"
                    : selected.length
                      ? "生效权限：" +
                        permissions
                          .filter((p) => effective[p.key])
                          .map((p) => p.label)
                          .join("、")
                      : "请选择角色"}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm text-neutral-500 mt-2 mb-4">
                  自定义授权独立生效，保存后不再跟随角色变更。系统所有者权限不可转授。
                </p>
                <div className="grid md:grid-cols-2 gap-3">
                  {permissions.map((p) => (
                    <div
                      key={p.key}
                      className={
                        "flex items-start gap-3 p-4 rounded-lg border cursor-pointer " +
                        (next[p.key]
                          ? "border-orange-200 bg-orange-50/40"
                          : "border-neutral-200 hover:bg-neutral-50")
                      }
                    >
                      <Checkbox
                        aria-label={p.label}
                        checked={next[p.key]}
                        onChange={(checked) =>
                          setNext((old) => togglePermission(old, p.key, checked))
                        }
                      >
                        <span className="block font-medium">{p.label}</span>
                        <span className="block text-xs text-neutral-500">{p.description}</span>
                      </Checkbox>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <h2 className="text-lg font-semibold">确认撤销后台权限</h2>
            <p className="mt-3 text-sm text-neutral-600">
              此操作将移除该账号全部后台权限；商城账号与历史业务记录保留。
            </p>
          </>
        )}
        <label className="block my-5 text-sm">
          {remove ? "移除原因（必填）" : "授权备注（选填）"}
          <textarea
            className="mt-2 block w-full border rounded-lg border-neutral-300 p-3"
            rows={3}
            maxLength={240}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={remove ? "填写撤权原因" : "可选填写授权说明"}
          />
        </label>
        {error && (
          <p role="alert" className="text-red-700 text-sm">
            {error}
          </p>
        )}
      </section>
      <div className="sticky bottom-0 flex justify-end gap-3 border border-neutral-200 bg-white p-4 rounded-xl">
        <ButtonLink outlined gray className="w-auto px-5" href="/admin/system/admins">
          取消
        </ButtonLink>
        <Button
          type="submit"
          loading={pending}
          disabled={
            remove
              ? !target.previous || reason.trim().length < 2
              : !changed || !permissions.some((p) => effective[p.key])
          }
          className="w-auto px-5"
        >
          {remove ? "确认移除" : "保存权限"}
        </Button>
      </div>
    </form>
  );
}

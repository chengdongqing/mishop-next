"use client";
import { useAdminT } from "@/i18n/admin/client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Checkbox from "@/components/ui/checkbox";
import Radio from "@/components/ui/radio";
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
  const t = useAdminT();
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
        setError(t("system.unconfirmed"));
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
            <h2 className="text-lg font-semibold">{t("system.business")}</h2>
            <div className="my-4 flex gap-6">
              {[t("system.custom"), t("system.byRole")].map((label, i) => (
                <Radio
                  key={label}
                  name="mode"
                  value={i === 0 ? "custom" : "role"}
                  checked={byRole === !!i}
                  onClick={() => mode(!!i)}
                  disabled={pending}
                >
                  {label}
                </Radio>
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
                    ? t("system.createRoleFirst")
                    : selected.length
                      ? t("system.effective") +
                        permissions
                          .filter((p) => effective[p.key])
                          .map((p) => t(`permission.${p.key}`))
                          .join("、")
                      : t("system.chooseRole")}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm text-neutral-500 mt-2 mb-4">{t("system.customInfo")}</p>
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
                        alignToFirstLine
                        aria-label={t(`permission.${p.key}`)}
                        checked={next[p.key]}
                        onChange={(checked) =>
                          setNext((old) => togglePermission(old, p.key, checked))
                        }
                      >
                        <span className="block font-medium">{t(`permission.${p.key}`)}</span>
                        <span className="block text-xs text-neutral-500">
                          {t(`permissionDescription.${p.key}`)}
                        </span>
                      </Checkbox>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <h2 className="text-lg font-semibold">{t("system.removeConfirm")}</h2>
            <p className="mt-3 text-sm text-neutral-600">{t("system.removeInfo")}</p>
          </>
        )}
        <label className="block my-5 text-sm">
          {remove ? t("system.removeReason") : t("system.grantNote")}
          <textarea
            className="mt-2 block w-full border rounded-lg border-neutral-300 p-3"
            rows={3}
            maxLength={240}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={remove ? t("system.removePlaceholder") : t("system.grantPlaceholder")}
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
          {t("common.cancel")}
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
          {remove ? t("system.confirmRemove") : t("system.savePermission")}
        </Button>
      </div>
    </form>
  );
}

"use client";
import { FormInput } from "@/components/ui/form-fields";
import { useAdminT } from "@/i18n/admin/client";
import { useState, useTransition } from "react";
import { useReturnToList, DetailReturnLink } from "@/components/ui/list-detail-flow";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import {
  permissions,
  combineRoles,
  togglePermission,
  validGrant,
} from "@/modules/admin/admin-permissions";
import type { readRole } from "@/modules/admin/role-queries";
import Checkbox from "@/components/ui/checkbox";
import Button from "@/components/ui/button";
import AdminModal from "@/components/admin/admin-modal";
import { mutateRole } from "./actions";
const path = "/admin/system/roles";
const groups = Object.groupBy(permissions, (p) => p.group);
export default function RoleForm({
  role,
  loading = false,
  editing = !!role,
}: {
  loading?: boolean;
  editing?: boolean;
  role?: Awaited<ReturnType<typeof readRole>>;
}) {
  const t = useAdminT();
  const returnToList = useReturnToList(path),
    [name, setName] = useState(role?.name ?? ""),
    [grants, setGrants] = useState(combineRoles(role ? [role] : [])),
    [pending, start] = useTransition(),
    [error, show] = useState(""),
    [confirmOpen, setConfirmOpen] = useState(false);
  const count = permissions.filter((p) => grants[p.key]).length;
  const changed =
    !role ||
    role.name !== name.trim() ||
    permissions.some((p) => grants[p.key] !== role.grants[p.key]);
  const disabled = loading || !changed || !name.trim() || !validGrant(grants);
  function save() {
    if (disabled || pending) return;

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
        returnToList();
      } catch {
        show(t("system.roleUnconfirmed"));
      }
    });
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (loading) return;
        if (role?.members) setConfirmOpen(true);
        else save();
      }}
      aria-busy={loading || undefined}
      className="min-w-0 space-y-5"
    >
      <DetailReturnLink
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-primary"
        href={path}
      >
        <ArrowLeftIcon className="size-4 rtl:rotate-180" />
        {t("system.roleBack")}
      </DetailReturnLink>
      <header className="rounded-2xl border admin-page-hero p-6">
        <h1 className="text-3xl font-semibold">
          {editing ? t("system.editRole") : t("system.addRole")}
        </h1>
        {loading && editing && (
          <div className="mt-2 h-5 w-48 max-w-full rounded bg-neutral-200 motion-safe:animate-pulse" />
        )}
        {role && (
          <p className="mt-2 text-sm text-neutral-600">
            {t("system.roleLinked", { n: role.members })}
          </p>
        )}
      </header>
      <section className="rounded-xl border border-neutral-200 bg-white p-5">
        <label className="flex flex-wrap items-center gap-3 font-medium">
          {t("system.roleName")}
          <FormInput
            disabled={loading}
            required
            maxLength={64}
            className="w-96 max-w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm font-normal focus:border-primary"
            placeholder={loading ? "" : t("system.rolePlaceholder")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
      </section>
      <section className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white px-5">
        <div className="py-5">
          <h2 className="text-lg font-semibold">{t("system.business")}</h2>
          <p className="mt-1 text-sm text-neutral-500">{t("system.dependencyInfo")}</p>
        </div>
        {Object.entries(groups).map(([group, items]) => (
          <fieldset className="min-w-0 py-5" key={group}>
            <legend className="mb-3 sm:float-start sm:w-32 text-sm font-semibold">
              {t(
                (
                  {
                    运营总览: "nav.overview",
                    商品管理: "nav.products",
                    订单管理: "nav.orders",
                    客户管理: "nav.customers",
                    运营配置: "nav.operations",
                    系统管理: "nav.system",
                  } as const
                )[
                  group as
                    | "运营总览"
                    | "商品管理"
                    | "订单管理"
                    | "客户管理"
                    | "运营配置"
                    | "系统管理"
                ],
              )}
            </legend>
            <div className="grid sm:ms-32 lg:grid-cols-2 gap-x-5 gap-y-4">
              {items.map((p) => (
                <Checkbox
                  key={p.key}
                  disabled={loading}
                  alignToFirstLine
                  aria-label={t(`permission.${p.key}`)}
                  checked={grants[p.key]}
                  onChange={(checked) => setGrants((old) => togglePermission(old, p.key, checked))}
                >
                  <span className="block text-sm font-medium">{t(`permission.${p.key}`)}</span>
                  <span className="mt-0.5 block text-xs text-neutral-500">
                    {t(`permissionDescription.${p.key}`)}
                  </span>
                </Checkbox>
              ))}
            </div>
          </fieldset>
        ))}
      </section>
      <div className="sticky bottom-0 z-10 flex items-center gap-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
        <span aria-live="polite" className="me-auto text-sm text-neutral-600">
          {t("system.selected", { n: count, total: permissions.length })}
        </span>
        {error && (
          <span role="alert" className="text-sm text-red-700">
            {error}
          </span>
        )}
        <Button type="button" onClick={returnToList} outlined gray className="w-auto px-5">
          {t("common.cancel")}
        </Button>
        <Button type="submit" disabled={disabled} loading={pending} className="w-auto px-5">
          {t("system.saveRole")}
        </Button>
      </div>
      <AdminModal
        open={confirmOpen}
        title={t("system.saveRole")}
        okText={t("system.saveRole")}
        maskClosable={false}
        width={420}
        onCancel={() => setConfirmOpen(false)}
        onOk={() => {
          setConfirmOpen(false);
          save();
        }}
      >
        {t("system.roleConfirm", { n: role?.members ?? 0 })}
      </AdminModal>
    </form>
  );
}

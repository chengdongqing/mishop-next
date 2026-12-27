"use client";
import { AdminNativeSearchField } from "@/components/admin/search-icon";
import AdminSelect from "@/components/admin/admin-select";
import AdminModal from "@/components/admin/admin-modal";
import { Button as AntdButton } from "antd";
import { useAdminT } from "@/i18n/admin/client";
import { useState, useTransition } from "react";
import Button, { ButtonLink } from "@/components/ui/button";
import { MagnifyingGlassIcon, UserPlusIcon, UsersIcon } from "@heroicons/react/24/outline";
import { useRouter } from "next/navigation";
import { combineRoles } from "@/modules/admin/admin-permissions";
import { addAdministratorAccount, findAdminCandidates } from "./actions";
export default function CreateAdminForm({
  roles,
}: {
  roles: { id: number; name: string; grants: Record<string, boolean> }[];
}) {
  const t = useAdminT();
  const router = useRouter(),
    [open, setOpen] = useState(false),
    [mode, setMode] = useState<"choice" | "create" | "existing">("choice"),
    [query, setQuery] = useState(""),
    [searched, setSearched] = useState(false),
    [results, setResults] = useState<Awaited<ReturnType<typeof findAdminCandidates>>>([]),
    [name, setName] = useState(""),
    [phone, setPhone] = useState(""),
    [password, setPassword] = useState(""),
    [role, setRole] = useState(""),
    [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [pending, start] = useTransition();
  function close() {
    setOpen(false);
    setMode("choice");
    setQuery("");
    setSearched(false);
    setResults([]);
    setName("");
    setPhone("");
    setPassword("");
    setRole("");
    setReason("");
    setError("");
  }
  function search() {
    setError("");
    start(async () => {
      try {
        setResults(await findAdminCandidates(query));
        setSearched(true);
      } catch {
        setError(t("system.createAdmin.searchFailed"));
      }
    });
  }
  function save() {
    const selected = roles.find((r) => r.id === Number(role));
    if (!selected) return;
    start(async () => {
      try {
        const r = await addAdministratorAccount({
          name,
          phone,
          password,
          reason,
          roleId: selected.id,
          permissions: combineRoles([selected]),
        });
        if (!r.ok) {
          setError(r.error);
          return;
        }
        close();
        router.refresh();
      } catch {
        setError(t("system.createAdmin.createUnknown"));
      }
    });
  }
  const input = "block w-full mt-1 rounded-lg border border-neutral-300 p-2.5 text-sm";
  return (
    <div>
      <Button type="button" className="w-auto px-4" onClick={() => setOpen(true)}>
        ＋ {t("system.createAdmin.title")}
      </Button>
      <AdminModal
        open={open}
        title={
          mode === "choice"
            ? t("system.createAdmin.title")
            : mode === "create"
              ? t("system.createAdmin.newAccount")
              : t("system.createAdmin.existing")
        }
        footer={null}
        width={500}
        confirmLoading={pending}
        maskClosable={false}
        onCancel={close}
      >
        {mode === "choice" ? (
          <div className="space-y-3 mt-5">
            <button
              type="button"
              onClick={() => {
                setMode("create");
                setError("");
              }}
              className="cursor-pointer flex w-full gap-4 items-center rounded-xl border border-neutral-200 p-4 text-left hover:border-orange-400 hover:bg-orange-50/30"
            >
              <UserPlusIcon className="size-7 text-orange-600 shrink-0" />
              <span>
                <span className="font-semibold block">{t("system.createAdmin.create")}</span>
                <span className="text-sm text-neutral-500 block mt-1">
                  {t("system.createAdmin.createNote")}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("existing");
                setError("");
              }}
              className="cursor-pointer flex w-full gap-4 items-center rounded-xl border border-neutral-200 p-4 text-left hover:border-orange-400 hover:bg-orange-50/30"
            >
              <UsersIcon className="size-7 text-orange-600 shrink-0" />
              <span>
                <span className="font-semibold block">{t("system.createAdmin.existing")}</span>
                <span className="text-sm text-neutral-500 block mt-1">
                  {t("system.createAdmin.existingNote")}
                </span>
              </span>
            </button>
          </div>
        ) : mode === "existing" ? (
          <div className="space-y-4 mt-4">
            <p className="text-sm text-neutral-500">{t("system.createAdmin.searchNote")}</p>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                search();
              }}
            >
              <AdminNativeSearchField
                submitLabel={t("common.search")}
                disabled={!query.trim()}
                pending={pending}
                className="flex min-w-0 flex-1 items-stretch"
              >
                <MagnifyingGlassIcon
                  aria-hidden="true"
                  className="admin-search-glass-icon hidden size-5 shrink-0"
                />
                <input
                  className="flex-1 min-w-0 rounded-lg border border-neutral-300 p-2.5"
                  aria-label={t("system.createAdmin.searchExisting")}
                  placeholder={t("system.createAdmin.searchPlaceholder")}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </AdminNativeSearchField>
              <AntdButton
                htmlType="submit"
                type="primary"
                loading={pending}
                disabled={!query.trim()}
                className="admin-search-external-submit w-auto px-4"
              >
                {t("common.search")}
              </AntdButton>
            </form>
            {searched && (
              <div className="divide-y divide-neutral-100 border rounded-lg border-neutral-200">
                {!results.length && (
                  <p className="text-sm text-neutral-500 p-3">
                    {t("system.createAdmin.noAccounts")}
                  </p>
                )}
                {results.map((r) => (
                  <div className="flex justify-between items-center gap-3 p-3" key={r.id}>
                    <div>
                      <p className="font-medium">{r.name}</p>
                      <p className="text-xs text-neutral-500">
                        <span dir="ltr">{r.email ?? t("catalog.notLinked")}</span> · #{r.id}
                      </p>
                    </div>
                    <ButtonLink
                      href={`/admin/system/admins/${r.id}`}
                      outlined
                      size="small"
                      className="w-auto px-3"
                    >
                      {t("system.createAdmin.setPermission")}
                    </ButtonLink>
                  </div>
                ))}
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <AntdButton
              htmlType="button"
              className="w-auto px-4"
              disabled={pending}
              onClick={() => {
                setMode("choice");
                setError("");
              }}
            >
              {t("system.createAdmin.backChoice")}
            </AntdButton>
          </div>
        ) : (
          <>
            <p className="text-sm text-neutral-500 my-3">{t("system.createAdmin.loginNote")}</p>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                save();
              }}
            >
              <label className="block text-sm">
                {t("system.createAdmin.name")}
                <input
                  className={input}
                  value={name}
                  required
                  maxLength={80}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label className="block text-sm">
                {t("system.createAdmin.phone")}
                <input
                  className={input}
                  value={phone}
                  required
                  inputMode="numeric"
                  maxLength={11}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </label>
              <label className="block text-sm">
                {t("system.createAdmin.password")}
                <input
                  className={input}
                  type="password"
                  value={password}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  maxLength={20}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <label className="block text-sm">
                {t("system.createAdmin.role")}
                <AdminSelect
                  className="mt-1 w-full"
                  label={t("system.createAdmin.role")}
                  value={role}
                  required
                  disabled={pending}
                  onChange={setRole}
                  placeholder={
                    roles.length
                      ? t("system.createAdmin.chooseRole")
                      : t("system.createAdmin.createRoleFirst")
                  }
                  options={roles.map((p) => ({ value: String(p.id), label: p.name }))}
                />
              </label>
              <label className="block text-sm">
                {t("system.createAdmin.note")}
                <textarea
                  className={input}
                  value={reason}
                  maxLength={240}
                  rows={2}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              {error && (
                <p role="alert" className="text-sm text-red-700">
                  {error}
                </p>
              )}
              <div className="flex justify-end gap-3 mt-4">
                <AntdButton
                  htmlType="button"
                  className="w-auto px-5"
                  disabled={pending}
                  onClick={() => {
                    setMode("choice");
                    setError("");
                  }}
                >
                  {t("system.createAdmin.backChoice")}
                </AntdButton>
                <AntdButton
                  htmlType="submit"
                  type="primary"
                  className="w-auto px-5"
                  loading={pending}
                >
                  {t("system.createAdmin.confirmCreate")}
                </AntdButton>
              </div>
            </form>
          </>
        )}
      </AdminModal>
    </div>
  );
}

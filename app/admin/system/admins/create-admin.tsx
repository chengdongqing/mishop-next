"use client";
import { useState, useTransition } from "react";
import Button, { ButtonLink } from "@/components/ui/button";
import { UserPlusIcon, UsersIcon } from "@heroicons/react/24/outline";
import { useRouter } from "next/navigation";
import { combineRoles } from "@/modules/admin/admin-permissions";
import { addAdministratorAccount, findAdminCandidates } from "./actions";
export default function CreateAdminForm({
  roles,
}: {
  roles: { id: number; name: string; grants: Record<string, boolean> }[];
}) {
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
        setError("搜索失败，请稍后重试");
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
        setError("新增结果未确认，请刷新核对");
      }
    });
  }
  const input = "block w-full mt-1 rounded-lg border border-neutral-300 p-2.5 text-sm";
  return (
    <div>
      <Button type="button" className="w-auto px-4" onClick={() => setOpen(true)}>
        ＋ 新增管理员
      </Button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          role="presentation"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="新增管理员"
            className="w-[500px] max-h-[85vh] overflow-auto rounded-xl bg-white p-6 shadow-xl"
          >
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-semibold">
                {mode === "choice"
                  ? "新增管理员"
                  : mode === "create"
                    ? "创建新管理员账号"
                    : "从已有用户授权"}
              </h2>
              <button
                type="button"
                className="cursor-pointer text-neutral-500"
                disabled={pending}
                onClick={close}
              >
                关闭
              </button>
            </div>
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
                    <span className="font-semibold block">创建新账号</span>
                    <span className="text-sm text-neutral-500 block mt-1">
                      设置手机号、初始密码和岗位，直接创建管理员。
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
                    <span className="font-semibold block">从已有用户授权</span>
                    <span className="text-sm text-neutral-500 block mt-1">
                      搜索已注册账号，选择并配置后台权限。
                    </span>
                  </span>
                </button>
              </div>
            ) : mode === "existing" ? (
              <div className="space-y-4 mt-4">
                <p className="text-sm text-neutral-500">
                  搜索启用的商城普通账号，选择后进入权限配置。
                </p>
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    search();
                  }}
                >
                  <input
                    className="flex-1 min-w-0 rounded-lg border border-neutral-300 p-2.5"
                    aria-label="搜索已有用户"
                    placeholder="客户昵称或手机号"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <Button
                    type="submit"
                    loading={pending}
                    disabled={!query.trim()}
                    className="w-auto px-4"
                  >
                    搜索
                  </Button>
                </form>
                {searched && (
                  <div className="divide-y divide-neutral-100 border rounded-lg border-neutral-200">
                    {!results.length && (
                      <p className="text-sm text-neutral-500 p-3">没有符合条件的普通账号。</p>
                    )}
                    {results.map((r) => (
                      <div className="flex justify-between items-center gap-3 p-3" key={r.id}>
                        <div>
                          <p className="font-medium">{r.name}</p>
                          <p className="text-xs text-neutral-500">
                            {r.phone} · #{r.id}
                          </p>
                        </div>
                        <ButtonLink
                          href={`/admin/system/admins/${r.id}`}
                          outlined
                          size="small"
                          className="w-auto px-3"
                        >
                          设置权限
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
                <Button
                  type="button"
                  outlined
                  gray
                  className="w-auto px-4"
                  disabled={pending}
                  onClick={() => {
                    setMode("choice");
                    setError("");
                  }}
                >
                  返回选择
                </Button>
              </div>
            ) : (
              <>
                <p className="text-sm text-neutral-500 my-3">
                  新账号使用手机号和密码登录，再根据岗位进入相应后台模块。后续可调整权限。
                </p>
                <form
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    save();
                  }}
                >
                  <label className="block text-sm">
                    管理员名称
                    <input
                      className={input}
                      value={name}
                      required
                      maxLength={80}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  <label className="block text-sm">
                    登录手机号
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
                    初始密码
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
                    初始角色
                    <select
                      className={input}
                      value={role}
                      required
                      onChange={(e) => setRole(e.target.value)}
                    >
                      <option value="">
                        {roles.length ? "选择角色" : "请先到角色管理创建角色"}
                      </option>
                      {roles.map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm">
                    授权备注（选填）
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
                    <Button
                      type="button"
                      outlined
                      gray
                      className="w-auto px-5"
                      disabled={pending}
                      onClick={() => {
                        setMode("choice");
                        setError("");
                      }}
                    >
                      返回选择
                    </Button>
                    <Button type="submit" className="w-auto px-5" loading={pending}>
                      确认新增
                    </Button>
                  </div>
                </form>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

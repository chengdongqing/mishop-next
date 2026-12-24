"use client";
import Form from "next/form";
import { useRef } from "react";
import { useRouter } from "next/navigation";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import Button from "@/components/ui/button";
import Pagination from "@/components/ui/pagination";
import { permissions } from "@/modules/admin/admin-permissions";
import type { AdministratorSearch } from "@/modules/admin/administrators";
import { administratorUrl } from "./query";
export function AdministratorFilters({ view }: { view: AdministratorSearch }) {
  const input = useRef<HTMLInputElement>(null),
    router = useRouter();
  return (
    <Form
      action="/admin/system/admins"
      scroll={false}
      className="flex flex-wrap items-center gap-3"
    >
      <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-neutral-300 px-3 py-2.5 focus-within:border-[var(--color-focus)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-focus)]">
        <MagnifyingGlassIcon className="size-5 shrink-0 text-neutral-500" aria-hidden="true" />
        <input
          ref={input}
          key={view.keyword}
          name="q"
          aria-label="搜索已授权管理员"
          defaultValue={view.keyword}
          placeholder="搜索管理员昵称、手机号或编号"
          maxLength={100}
          className="min-w-0 flex-1 bg-transparent outline-none"
        />
      </label>
      <select
        aria-label="权限筛选"
        className="h-11 rounded-lg border border-neutral-300 px-3 text-sm"
        key={view.permission ?? ""}
        value={view.permission ?? ""}
        onChange={(e) =>
          router.push(
            administratorUrl(1, {
              keyword: input.current?.value.trim() ?? view.keyword,
              permission: (e.target.value as AdministratorSearch["permission"]) || undefined,
            }),
            { scroll: false },
          )
        }
        name="permission"
      >
        <option value="">全部权限</option>
        <option value="owner">系统所有者</option>
        {permissions.map((p) => (
          <option key={p.key} value={p.key}>
            {p.label}
          </option>
        ))}
      </select>
      <Button type="submit" className="w-auto rounded-lg px-5">
        搜索
      </Button>
      <Button
        type="button"
        outlined
        gray
        className="w-auto rounded-lg px-4"
        onClick={() => {
          if (input.current) {
            input.current.value = "";
            input.current.focus();
          }
          router.push("/admin/system/admins", { scroll: false });
        }}
      >
        重置
      </Button>
    </Form>
  );
}
export function AdministratorPagination({
  current,
  total,
  size,
  view,
}: {
  current: number;
  total: number;
  size: number;
  view: AdministratorSearch;
}) {
  const router = useRouter();
  return (
    <Pagination
      current={current}
      totalSize={total}
      pageSize={size}
      compact
      showTotal
      onChange={(page) => router.push(administratorUrl(page, view), { scroll: false })}
    />
  );
}

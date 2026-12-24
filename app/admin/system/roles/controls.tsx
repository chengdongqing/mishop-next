"use client";
import Form from "next/form";
import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import Button from "@/components/ui/button";
import Pagination from "@/components/ui/pagination";
import { mutateRole } from "./actions";
const path = "/admin/system/roles";
export function RoleFilters({ q }: { q: string }) {
  const router = useRouter(),
    input = useRef<HTMLInputElement>(null);
  return (
    <Form action={path} scroll={false} className="flex items-center gap-3">
      <label className="flex flex-1 items-center gap-2 rounded-lg border border-neutral-300 px-3 py-2.5 focus-within:border-primary">
        <MagnifyingGlassIcon aria-hidden className="size-5 text-neutral-500" />
        <input
          key={q}
          ref={input}
          name="q"
          maxLength={64}
          defaultValue={q}
          placeholder="搜索角色名称"
          aria-label="搜索角色名称"
          className="flex-1 outline-none"
        />
      </label>
      <Button type="submit" className="w-auto px-5">
        搜索
      </Button>
      <Button
        type="button"
        outlined
        gray
        className="w-auto px-5"
        onClick={() => {
          if (input.current) {
            input.current.value = "";
            input.current.focus();
          }
          router.push(path, { scroll: false });
        }}
      >
        重置
      </Button>
    </Form>
  );
}
export function RolePagination({
  q,
  total,
  current,
  size,
}: {
  q: string;
  total: number;
  current: number;
  size: number;
}) {
  const router = useRouter();
  return (
    <Pagination
      compact
      showTotal
      current={current}
      totalSize={total}
      pageSize={size}
      onChange={(page) =>
        router.push(path + "?" + new URLSearchParams({ q, page: String(page) }), { scroll: false })
      }
    />
  );
}
export function DeleteRole({
  id,
  name,
  revision,
  assigned,
}: {
  id: number;
  name: string;
  revision: number;
  assigned: boolean;
}) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="small"
      outlined
      gray
      className="w-auto rounded-md px-3 enabled:!text-red-700"
      disabled={assigned || pending}
      title={assigned ? "请先解除所有成员的角色关联" : "删除角色"}
      onClick={() => {
        if (!window.confirm("确认删除角色「" + name + "」？删除后无法恢复。")) return;
        start(async () => {
          try {
            const r = await mutateRole({ action: "delete", id, revision });
            if (!r.ok) window.alert(r.error);
          } catch {
            window.alert("删除结果未确认，请刷新核对。");
          }
        });
      }}
    >
      删除
    </Button>
  );
}

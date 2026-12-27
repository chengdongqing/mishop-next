import { Suspense } from "react";
import { notFound } from "next/navigation";
import { readRole } from "@/modules/admin/role-queries";
import RoleForm from "../role-form";
export const metadata = { title: "编辑角色 · 小米商城" };
export default async function EditRole({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  return (
    <Suspense key={id} fallback={<RoleForm editing loading />}>
      <Editor id={Number(id)} />
    </Suspense>
  );
}
async function Editor({ id }: { id: number }) {
  const role = await readRole(id);
  return <RoleForm key={role.id} role={role} />;
}

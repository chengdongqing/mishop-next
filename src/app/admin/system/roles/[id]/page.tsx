import { notFound } from "next/navigation";
import { readRole } from "@/modules/admin/role-queries";
import RoleForm from "../role-form";
export const metadata = { title: "编辑角色 · 小米商城" };
export default async function EditRole({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  const role = await readRole(Number(id));
  return <RoleForm key={role.id} role={role} />;
}

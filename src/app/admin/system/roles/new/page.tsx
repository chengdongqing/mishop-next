import { requireOwner } from "@/modules/admin/administrators";
import RoleForm from "../role-form";
export const metadata = { title: "新增角色 · 小米商城" };
export default async function NewRole() {
  await requireOwner("/admin/system/roles/new");
  return <RoleForm />;
}

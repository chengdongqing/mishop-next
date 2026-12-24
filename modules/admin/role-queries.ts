import { getDatabase } from "@/infrastructure/database";
import { adminRoles, roleMembers } from "@/lib/schema";
import { count, eq, sql, desc } from "drizzle-orm";
import { requireOwner } from "./administrators";
import { notFound } from "next/navigation";
function roles() {
  return getDatabase()
    .select({
      id: adminRoles.id,
      name: adminRoles.name,
      revision: adminRoles.revision,
      grants: adminRoles.grants,
      members: count(roleMembers.id),
    })
    .from(adminRoles)
    .leftJoin(roleMembers, eq(roleMembers.roleId, adminRoles.id))
    .groupBy(adminRoles.id);
}
export async function readRoles(q: string, page: number) {
  await requireOwner("/admin/system/roles");
  const where = q ? sql`locate(${q},${adminRoles.name})>0` : undefined;
  const [{ total }] = await getDatabase().select({ total: count() }).from(adminRoles).where(where);
  const size = 10,
    current = Math.min(page, Math.max(1, Math.ceil(total / size)));
  const rows = await roles()
    .where(where)
    .orderBy(desc(adminRoles.id))
    .limit(size)
    .offset((current - 1) * size);
  return { rows, size, total, current };
}
export async function readRole(id: number) {
  await requireOwner("/admin/system/roles/" + id);
  const [role] = await roles().where(eq(adminRoles.id, id));
  if (!role) notFound();
  return role;
}

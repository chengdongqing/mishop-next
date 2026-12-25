import type { Transaction } from "@/infrastructure/database";
import { adminReaders, roleEvents, adminRoles, users } from "@/lib/schema";
import {
  emptyPermissions,
  permissionTemplates,
  permissions,
} from "@/modules/admin/admin-permissions";

export async function seedOwner(db: Transaction, email: string, passwordHash: string) {
  // The operator explicitly supplies this local development identity. No shared
  // demo password, public placeholder identity, or externally verified mailbox.
  await db.insert(users).values({
    id: 1,
    name: "MiShop Admin",
    email,
    emailVerifiedAt: new Date(),
    password: passwordHash,
  });
  const grant = { ...emptyPermissions };
  for (const { key } of permissions) grant[key] = true;
  await db.insert(adminReaders).values({ userId: 1, ...grant, canManageAdministrators: true });
  for (const { name, grant } of Object.values(permissionTemplates)) {
    const grantsData = { ...emptyPermissions, ...grant };
    const [{ id }] = await db
      .insert(adminRoles)
      .values({ name, grants: grantsData })
      .$returningId();
    await db.insert(roleEvents).values({
      actorId: 1,
      roleId: id,
      afterData: { source: "local-initialization", name, grants: grantsData },
    });
  }
}

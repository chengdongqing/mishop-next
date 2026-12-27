import { adminReaders } from "@/lib/schema";
import { permissions, type PermissionKey } from "./admin-permissions";
export const permissionFields = Object.fromEntries(
  permissions.map((p) => [p.key, adminReaders[p.key]]),
) as Pick<typeof adminReaders, PermissionKey>;

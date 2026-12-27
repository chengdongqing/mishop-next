import { it, expect, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import bcrypt from "bcryptjs";
import {
  changeAdministrator,
  changeRole,
  createAdministrator,
  readAdministrators,
  readAdministratorEditor,
} from "./administrators";
import { emptyPermissions } from "./admin-permissions";
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 42 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "管理员权限必须由所有者授予，保护自身、权限冲突及审计",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(
        client,
        schema.users,
        schema.adminReaders,
        schema.adminPermissionEvents,
        schema.adminRoles,
        schema.roleMembers,
        schema.roleEvents,
      );
      await client.query("ALTER TABLE admin_readers ADD PRIMARY KEY(user_id)");
      await client.query("ALTER TABLE users MODIFY id INT NOT NULL AUTO_INCREMENT PRIMARY KEY");
      await client.query(
        "INSERT INTO users(id,name,phone,enabled,password) VALUES (42,'Owner','13800000042',1,'x'),(2,'Test','13800000002',1,'x'),(3,'Other owner','13800000003',1,'x')",
      );
      await client.query(
        "INSERT INTO admin_readers (user_id,can_manage_administrators,can_edit_catalog,can_read_customers,can_read_catalog) VALUES (42,0,1,1,1),(3,1,1,1,1)",
      );
      const next = { ...emptyPermissions, canReadCatalog: true, canEditCatalog: true };
      const request = { targetId: 2, previous: null, next, reason: "" };
      expect((await changeAdministrator(request)).ok).toBe(false);
      await client.query("UPDATE admin_readers SET can_manage_administrators=1 WHERE user_id=42");
      expect((await changeAdministrator({ ...request, targetId: 42 })).ok).toBe(false);
      expect((await changeAdministrator({ ...request, targetId: 3 })).ok).toBe(false);
      expect(
        (await changeAdministrator({ ...request, next: { ...next, canPublish: true } })).ok,
      ).toBe(false);
      expect(
        (await changeAdministrator({ ...request, next: { ...next, canManageCustomers: true } })).ok,
      ).toBe(false);
      expect((await changeAdministrator(request)).ok).toBe(true);
      expect((await changeAdministrator(request)).ok).toBe(false);
      expect(
        (await changeAdministrator({ ...request, previous: next, next: null, reason: "移除测试" }))
          .ok,
      ).toBe(true);
      const events = await db.select().from(schema.adminPermissionEvents);
      expect(events.length).toBe(2);
      expect(events[0].afterData).toMatchObject(next);
      expect(events[1].afterData).toBeNull();
      const input = {
        name: "测试管理员",
        phone: "19900000999",
        password: "TestPass123",
        reason: "",
        permissions: next,
      };
      expect(
        (await createAdministrator({ ...input, permissions: { ...next, canPublish: true } })).ok,
      ).toBe(false);
      const created = await createAdministrator(input);
      expect(created.ok).toBe(true);
      expect((await createAdministrator(input)).ok).toBe(false);
      const [accounts] = await client.query<mysql.RowDataPacket[]>(
        "SELECT password FROM users WHERE phone=?",
        [input.phone],
      );
      expect(await bcrypt.compare(input.password, accounts[0].password)).toBe(true);
      expect((await db.select().from(schema.adminPermissionEvents)).length).toBe(3);
      const matched = await readAdministrators(999, {
        keyword: "测试管理员",
        permission: "canReadCatalog",
      });
      expect(matched.total).toBe(1);
      expect(matched.current).toBe(1);
      expect(matched.rows[0].phone).toBe("199****0999");
      const view = await readAdministratorEditor(matched.rows[0].id);
      expect(view.previous?.canEditCatalog).toBe(true);
      expect((await readAdministratorEditor(42)).protected).toBe(true);

      const read = { ...emptyPermissions, canReadCatalog: true };
      const customers = { ...emptyPermissions, canReadCustomers: true };
      const save = (name: string, grants: typeof read) =>
        changeRole({ action: "save", name, grants });
      expect((await save("商品", read)).ok).toBe(true);
      expect((await save("客户", customers)).ok).toBe(true);
      expect(
        (await save("非法", { ...read, canManageAdministrators: true } as typeof read)).ok,
      ).toBe(false);
      const roles = await db.select().from(schema.adminRoles);
      const roleIds = roles.map((r) => r.id);
      const both = { ...read, canReadCustomers: true };
      expect((await changeAdministrator({ ...request, next: both, roleIds })).ok).toBe(true);
      const edit = {
        action: "save",
        expectedMembers: 1,
        id: roleIds[0],
        revision: 1,
        name: "商品维护",
        grants: next,
      };
      expect((await changeRole({ ...edit, expectedMembers: 0 })).ok).toBe(false);
      expect((await changeRole(edit)).ok).toBe(true);
      expect((await changeRole(edit)).ok).toBe(false);
      const target = await readAdministratorEditor(2);
      expect(target.previous).toEqual({ ...both, canEditCatalog: true });
      const deletion = { action: "delete", id: roleIds[0], revision: 2 };
      expect((await changeRole(deletion)).ok).toBe(false);
      expect(
        (
          await changeAdministrator({
            ...request,
            previous: target.previous,
            previousRoleIds: roleIds,
            next: read,
          })
        ).ok,
      ).toBe(true);
      expect((await changeRole(deletion)).ok).toBe(true);
      expect((await readAdministratorEditor(2)).previous).toEqual(read);
      expect(await db.select().from(schema.roleEvents)).toHaveLength(6);
    } finally {
      await client.end();
    }
  },
);

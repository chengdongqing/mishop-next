import mysql from "mysql2/promise";
import type { RowDataPacket } from "mysql2";
import {
  emptyPermissions,
  permissionTemplates,
  permissions,
  validGrant,
} from "../src/modules/admin/admin-permissions";
import { adminReaders } from "../src/lib/schema";
import { isDeepStrictEqual } from "node:util";

async function initialize() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.pathname !== "/mishop")
    throw Error("仅用于本地 mishop 测试库");
  const db = await mysql.createConnection(url.href);
  try {
    await db.beginTransaction();
    const [accounts] = await db.query<RowDataPacket[]>(
      "SELECT * FROM admin_readers WHERE user_id IN (1,57,58,59) ORDER BY user_id FOR UPDATE",
    );
    if (!accounts.find((a) => a.user_id === 1)?.can_manage_administrators)
      throw Error("未找到系统所有者");
    const demo: Record<string, number> = { catalog: 57, orders: 58, content: 59 };
    for (const [key, { name, grant }] of Object.entries(permissionTemplates)) {
      const expected = { ...emptyPermissions, ...grant };
      if (!validGrant(expected)) throw Error(name);
      const [existing] = await db.execute<RowDataPacket[]>(
        "SELECT id, grants_data FROM admin_roles WHERE name=? FOR UPDATE",
        [name],
      );
      let id = existing[0]?.id;
      if (id) {
        if (!isDeepStrictEqual(existing[0].grants_data, expected))
          throw Error(name + "已有不同权限");
      } else {
        const [created] = await db.execute<mysql.ResultSetHeader>(
          "INSERT INTO admin_roles(name,grants_data) VALUES (?,?)",
          [name, JSON.stringify(expected)],
        );
        id = created.insertId;
        await db.execute(
          "INSERT INTO admin_role_events(actor_id,role_id,after_data) VALUES (1,?,?)",
          [id, JSON.stringify({ source: "initialize-admin-roles", name, grants: expected })],
        );
      }
      const target = demo[key];
      if (!target) continue;
      const account = accounts.find((a) => a.user_id === target);
      if (
        !account ||
        account.can_manage_administrators ||
        permissions.some((p) => Boolean(account[adminReaders[p.key].name]) !== expected[p.key])
      )
        throw Error(name + "成员权限不一致");
      const [links] = await db.execute<RowDataPacket[]>(
        "SELECT role_id FROM admin_role_members WHERE user_id=? FOR UPDATE",
        [target],
      );
      if (links.length) {
        if (links.length !== 1 || links[0].role_id !== id) throw Error(name + "已有其他角色");
        continue;
      }
      await db.execute("INSERT INTO admin_role_members(user_id,role_id) VALUES (?,?)", [
        target,
        id,
      ]);
      await db.execute(
        "INSERT INTO admin_role_events(actor_id,role_id,target_id,before_data,after_data) VALUES (1,?,?,?,?)",
        [
          id,
          target,
          JSON.stringify({ grants: expected, roleIds: [] }),
          JSON.stringify({ source: "initialize-admin-roles", grants: expected, roleIds: [id] }),
        ],
      );
    }
    await db.commit();
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    await db.end();
  }
}
void initialize();

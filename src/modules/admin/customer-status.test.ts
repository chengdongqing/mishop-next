import { closeAuthCache } from "@/modules/auth/session-cache";
import { expect, it, vi } from "vite-plus/test";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import { changeCustomerStatus, revokeCustomerSessions } from "./customer-status";
import { findPasswordAccount, sessionIsCurrent } from "@/modules/auth/repository";
import { loginMetadata } from "@/modules/auth/login-events";

vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 42 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it("登录元数据校验与缺失值", () => {
  expect(
    loginMetadata(
      new Request("http://localhost", {
        headers: {
          "x-forwarded-for": "203.0.113.1, 127.0.0.1",
          "user-agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0 Safari/537.36",
        },
      }),
      "Asia/Shanghai",
    ),
  ).toEqual({
    sourceIp: "203.0.113.1",
    ipSource: "unverified_proxy",
    timezone: "Asia/Shanghai",
    userAgent: "Chrome · macOS",
  });
  expect(
    loginMetadata(new Request("http://localhost", { headers: { "x-real-ip": "junk" } }), "invalid")
      .sourceIp,
  ).toBeNull();
});
it.skipIf(!process.env.TEST_DATABASE_URL || !process.env.TEST_REDIS_URL)(
  "封禁撤销会话、拒绝封禁账号登录、保护后台账号、记录原因",
  async () => {
    const redis = new URL(process.env.TEST_REDIS_URL!);
    if (redis.hostname !== "127.0.0.1" || redis.port === "6379") throw Error("only isolated Redis");
    vi.stubEnv("REDIS_URL", redis.toString());
    vi.stubEnv("DATABASE_URL", process.env.TEST_DATABASE_URL);
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(client, schema.adminReaders, schema.users, schema.customerStatusEvents);
      await client.query(
        "INSERT INTO admin_readers(user_id,can_manage_customers) VALUES(42,1),(2,0)",
      );
      await client.query(
        "INSERT INTO users(id,phone,email,email_verified_at,enabled,password,session_version) VALUES(1,'13800000001','test@example.invalid',CURRENT_TIMESTAMP,1,'test',1),(2,'13800000002','other@example.invalid',CURRENT_TIMESTAMP,1,'test',1)",
      );
      expect((await changeCustomerStatus({ id: 42, expected: true, reason: "测试" })).ok).toBe(
        false,
      );
      expect((await changeCustomerStatus({ id: 2, expected: true, reason: "测试" })).ok).toBe(
        false,
      );
      expect(await sessionIsCurrent(1, 1)).toBe(true);
      expect((await changeCustomerStatus({ id: 1, expected: true, reason: "违规测试" })).ok).toBe(
        true,
      );
      expect(await sessionIsCurrent(1, 1)).toBe(false);
      expect(await sessionIsCurrent(1, 2)).toBe(false);
      expect(await findPasswordAccount("13800000001")).toBeUndefined();
      expect((await findPasswordAccount("test@example.invalid"))?.enabled).toBe(false);
      expect((await changeCustomerStatus({ id: 1, expected: true, reason: "重复" })).ok).toBe(
        false,
      );
      expect((await changeCustomerStatus({ id: 1, expected: false, reason: "解除" })).ok).toBe(
        true,
      );
      expect(await sessionIsCurrent(1, 1)).toBe(false);
      expect(await sessionIsCurrent(1, 3)).toBe(true);
      expect(await findPasswordAccount("test@example.invalid")).toBeDefined();
      expect(
        (await db.select().from(schema.customerStatusEvents)).map((row) => row.enabled),
      ).toEqual([false, true]);
      expect((await revokeCustomerSessions({ id: 1, reason: "异常登录" })).ok).toBe(false);
      await client.query("UPDATE admin_readers SET can_revoke_sessions=1 WHERE user_id=42");
      expect((await revokeCustomerSessions({ id: 42, reason: "测试" })).ok).toBe(false);
      expect((await revokeCustomerSessions({ id: 2, reason: "测试" })).ok).toBe(false);
      expect((await revokeCustomerSessions({ id: 1, reason: "异常登录" })).ok).toBe(true);
      expect(await sessionIsCurrent(1, 3)).toBe(false);
      expect(await sessionIsCurrent(1, 4)).toBe(true);
      expect(await findPasswordAccount("test@example.invalid")).toBeDefined();
      expect(
        (await db.select().from(schema.customerStatusEvents)).map((row) => row.action),
      ).toEqual(["status_change", "status_change", "force_logout"]);
    } finally {
      await closeAuthCache();
      await client.end();
      vi.unstubAllEnvs();
    }
  },
);

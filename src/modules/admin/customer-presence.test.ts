import { expect, it, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import { classifyPresence, readCustomerPresence } from "./customer-presence";
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 42 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it("在线、离线、未同意和封禁口径", () => {
  expect(classifyPresence(true, true, true)).toBe("online");
  expect(classifyPresence(true, true, false)).toBe("offline");
  expect(classifyPresence(true, false, true)).toBe("unknown");
  expect(classifyPresence(false, true, true)).toBe("offline");
});
it.skipIf(!process.env.TEST_DATABASE_URL)("批量查询最近五分钟活动并保护客户权限", async () => {
  const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
  try {
    const db = drizzle({ client, schema, mode: "default" });
    vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
    await temporaryTables(
      client,
      schema.users,
      schema.adminReaders,
      schema.customerBehaviorEvents,
      schema.customerStatusEvents,
    );
    await client.query(
      "INSERT INTO admin_readers(user_id,can_read_customers,can_manage_customers) VALUES(42,1,1)",
    );
    await client.query(
      "INSERT INTO users(id,enabled,analytics_opt_in) VALUES(1,1,1),(2,1,1),(3,1,0),(4,0,1),(5,1,1)",
    );
    await client.query(
      "INSERT INTO customer_behavior_events(user_id,event_key,event_type,created_at) VALUES(1,'a','page_view',date_sub(now(),interval 1 minute)),(2,'b','dwell',date_sub(now(),interval 6 minute)),(3,'c','page_view',now()),(4,'d','page_view',now())",
    );
    const result = await readCustomerPresence([1, 2, 3, 4, 5]);
    expect(Object.fromEntries(result.map((r) => [r.id, r.state]))).toEqual({
      1: "online",
      2: "offline",
      3: "unknown",
      4: "offline",
      5: "offline",
    });
    expect(result.find((r) => r.id === 3)?.lastSeen).toBeNull();
    await client.query(
      "INSERT INTO customer_status_events(user_id,actor_id,enabled,action,reason,created_at) VALUES(1,42,1,'force_logout','测试',now())",
    );
    expect((await readCustomerPresence([1]))[0].state).toBe("offline");
    await client.query("UPDATE admin_readers SET can_manage_customers=0");
    await expect(readCustomerPresence([1])).rejects.toThrow();
  } finally {
    await client.end();
  }
});

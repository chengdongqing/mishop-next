import { it, expect, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { getDatabase } from "@/infrastructure/database";
import { requireUserId } from "@/modules/auth/session";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import {
  submitShippingAddress,
  deleteShippingAddress,
  findShippingAddresses,
} from "./shipping-address";
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
vi.mock("@/modules/auth/session", () => ({ requireUserId: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "地址增改删按会话隔离，保留原手机号，错误输入不落库",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(client, schema.shippingAddresses);
      vi.mocked(requireUserId).mockResolvedValue(7);
      const data = new FormData();
      const save = () => submitShippingAddress({}, data);
      data.set("id", "");
      data.set("recipientName", "测试");
      data.set("recipientPhone", "13900000000");
      data.set("address", "一号");
      data.set("city", "{");
      expect((await save()).errors?.city).toBeDefined();
      data.set("city", JSON.stringify([{ name: "北京", code: "110000" }]));
      expect(await save()).toEqual({ success: true });
      const [row] = await findShippingAddresses();
      expect(row.recipientPhone).toBe("139****0000");
      data.set("id", String(row.id));
      data.set("address", "二号");
      data.set("recipientPhone", "123");
      expect((await save()).errors?.recipientPhone).toBeDefined();
      expect((await findShippingAddresses())[0].address).toBe("一号");
      data.set("recipientPhone", row.recipientPhone);
      expect(await save()).toEqual({ success: true });
      vi.mocked(requireUserId).mockResolvedValue(8);
      data.set("address", "三号");
      expect((await save()).errors?.address).toBeDefined();
      await deleteShippingAddress(row.id);
      expect(await findShippingAddresses()).toEqual([]);
      vi.mocked(requireUserId).mockResolvedValue(7);
      expect(await findShippingAddresses()).toMatchObject([
        { address: "二号", recipientPhone: "139****0000" },
      ]);
      await deleteShippingAddress(row.id);
      expect(await findShippingAddresses()).toEqual([]);
    } finally {
      await client.end();
    }
  },
);

import { expect, it, vi } from "vite-plus/test";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import { OrderStatus } from "@/enums/order";
import { readAdminOrder, readAdminOrders } from "./orders";

vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 42 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));

it.skipIf(!process.env.TEST_DATABASE_URL)("后台订单筛选、排序、分页、明细及权限检查", async () => {
  const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
  try {
    const db = drizzle({ client, schema, mode: "default" });
    vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
    await temporaryTables(
      client,
      schema.adminReaders,
      schema.users,
      schema.orders,
      schema.orderItems,
      schema.orderEvents,
      schema.orderFulfillmentEvents,
    );
    await client.query(
      "INSERT INTO admin_readers(user_id,can_publish,can_read_orders) VALUES (42,1,1)",
    );
    await client.query("INSERT INTO users(id,name) VALUES (1,'演示用户')");
    await client.query(
      "INSERT INTO orders(id,order_number,user_id,products_count,payable_amount,status,recipient_phone,recipient_name,recipient_address,created_at) VALUES (1,'DEMO-A',1,2,20,'completed','13800000001','示例收件人','示例地址',current_date),(2,'DEMO-B',1,1,10,'pending_payment','13800000001','示例收件人','示例地址',current_date),(3,'DEMO-C',1,4,40,'completed','13800000001','示例收件人','示例地址',current_date)",
    );
    await client.query(
      "INSERT INTO order_items(order_id,product_id,product_name,sku_name,quantity,subtotal) VALUES (1,9,'手机','黑色',1,10),(1,10,'手机','白色',1,10),(2,9,'耳机','蓝色',1,10),(3,9,'手机','黑色',4,40)",
    );
    const result = await readAdminOrders(1, {
      keyword: "手机",
      status: OrderStatus.COMPLETED,
      sort: "amount",
      direction: "desc",
    });
    expect(result.total).toBe(2);
    expect(result.rows.map((row) => row.number)).toEqual(["DEMO-C", "DEMO-A"]);
    expect(result.rows[1].items).toHaveLength(2);
    const result2 = await readAdminOrders(99, { keyword: "", sort: "quantity", direction: "asc" });
    expect(result2.current).toBe(1);
    expect(result2.rows.map((row) => row.id)).toEqual([2, 1, 3]);
    const detail = await readAdminOrder(1);
    expect(detail?.recipientPhone).toBe("138****0001");
    expect(detail?.items).toHaveLength(2);
    expect(detail?.recipient).toBeNull();
    expect(JSON.stringify(detail)).not.toContain("示例收件人");
    expect(JSON.stringify(detail)).not.toContain("示例地址");
    expect(JSON.stringify(detail)).not.toContain("13800000001");
    await client.query("UPDATE admin_readers SET can_ship_orders=1 WHERE user_id=42");
    expect((await readAdminOrder(1))?.recipient).toEqual({
      name: "示例收件人",
      phone: "13800000001",
      address: "示例地址",
      complete: true,
    });
    expect(await readAdminOrder(99)).toBeNull();
    await client.query("DELETE FROM admin_readers");
    await expect(
      readAdminOrders(1, { keyword: "", sort: "created", direction: "desc" }),
    ).rejects.toThrow();
    await expect(readAdminOrder(1)).rejects.toThrow();
  } finally {
    await client.end();
  }
});

import { baselineStatements } from "@/tests/schema-fixture";
import { confirmPaidTransaction } from "./confirm-payment";
import { finalizeOrderCancellation } from "@/modules/payments/repository";
import { PaymentMethod, OrderStatus } from "@/enums/order";
import { it, expect } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { getTableConfig } from "drizzle-orm/mysql-core";
import * as schema from "@/lib/schema";
import { placeOrder } from "./create";
import { writeCart, patchCart } from "../cart/write";
import { snapshotIdentity } from "../cart/customization";
import type { CustomizationSnapshot } from "@/types/customization";

// 多连接竞争需要共享表，仅在 CI 专用的空库中创建，随 MySQL 服务销毁。
it.skipIf(!process.env.EMPTY_CHECKOUT_DATABASE_URL)(
  "并发加购、重复下单和最后一件库存竞争",
  async () => {
    const url = new URL(process.env.EMPTY_CHECKOUT_DATABASE_URL!);
    if (url.pathname !== "/mishop_test") throw new Error("需要空的 mishop_test 测试库");
    const pool = mysql.createPool({ uri: url.href, multipleStatements: true });
    try {
      const db = drizzle({ client: pool, schema, mode: "default" });
      for (const table of [
        schema.users,
        schema.shippingAddresses,
        schema.cartItems,
        schema.products,
        schema.productSkus,
        schema.orders,
        schema.orderItems,
        schema.orderEvents,
      ]) {
        const { name, columns } = getTableConfig(table);
        const definitions = columns.map((c) =>
          c.name === "id"
            ? "id INT PRIMARY KEY AUTO_INCREMENT"
            : c.name === "line_key"
              ? "line_key VARCHAR(64) NOT NULL DEFAULT ''"
              : c.name === "attribute_revision"
                ? "attribute_revision INT UNSIGNED NOT NULL DEFAULT 1"
                : `\`${c.name}\` ${c.getSQLType()} NULL`,
        );
        if (name === "cart_items") definitions.push("UNIQUE(user_id,sku_id,line_key)");
        if (name === "order_items") definitions.push("UNIQUE(order_id,sku_id,line_key)");
        await pool.query(`CREATE TABLE ${name} (${definitions.join(",")}) ENGINE=InnoDB`);
      }
      await pool.query(
        baselineStatements(
          "flash_sale_sessions",
          "flash_sale_items",
          "flash_sale_allocations",
        ).join(";\n"),
      );
      await pool.query("INSERT INTO users(id) VALUES (1),(2)");
      await pool.query(
        "INSERT INTO shipping_addresses(id,user_id,recipient_name,recipient_phone,city,address) VALUES (1,1,'A','1','[]','a'),(2,2,'B','2','[]','b')",
      );
      await pool.query("INSERT INTO products(id,name,enabled) VALUES (1,'phone',1)");
      await pool.query(
        "INSERT INTO product_skus(id,product_id,name,price,picture_url,stocks,attributes) VALUES (1,1,'red',10,'a',3,JSON_ARRAY(JSON_OBJECT('name','color','value','red'))),(2,1,'blue',10,'b',1,JSON_ARRAY())",
      );
      const add = () => writeCart(db, 1, [{ skuId: 1, quantity: 1 }], "add");
      await Promise.all([add(), add()]);
      const [cart] = await db.select().from(schema.cartItems);
      expect(cart.quantity).toBe(2);
      await pool.query("UPDATE cart_items SET checked=1");
      await pool.query(
        "INSERT INTO cart_items(id,user_id,product_id,sku_id,quantity,checked) VALUES (10,1,1,2,1,0),(11,2,1,1,1,1)",
      );
      const line = { id: cart.id, skuId: 1, quantity: 2, price: "10.00" };
      await pool.query("UPDATE products SET enabled=0 WHERE id=1");
      await expect(placeOrder(db, 1, 2, [line])).rejects.toThrow("收货地址");
      await expect(placeOrder(db, 1, 1, [line])).rejects.toThrow("已下架");
      expect(await db.select().from(schema.orders)).toHaveLength(0);
      await pool.query("UPDATE products SET enabled=1 WHERE id=1");
      await expect(placeOrder(db, 1, 1, [{ ...line, price: "1.00" }])).rejects.toThrow("价格");
      const submit = () => placeOrder(db, 1, 1, [line]);
      const repeated = await Promise.allSettled([submit(), submit()]);
      expect(repeated.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(
        (await db.select().from(schema.cartItems)).map((c) => c.id).sort((a, b) => a - b),
      ).toEqual([10, 11]);
      await pool.query(
        "INSERT INTO cart_items(id,user_id,product_id,sku_id,quantity,checked) VALUES (12,1,1,1,1,1)",
      );
      const race = await Promise.allSettled([
        placeOrder(db, 1, 1, [{ ...line, id: 12, quantity: 1 }]),
        placeOrder(db, 2, 2, [{ ...line, id: 11, quantity: 1 }]),
      ]);
      expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect((await pool.query("SELECT stocks FROM product_skus WHERE id=1"))[0]).toEqual([
        { stocks: 0 },
      ]);
      expect(await db.select().from(schema.orders)).toHaveLength(2);
      expect(await db.select().from(schema.orderEvents)).toHaveLength(2);
      expect(await db.select().from(schema.cartItems)).toHaveLength(2);

      const [order] = await db.select().from(schema.orders).orderBy(schema.orders.id);
      // 测试表只保留列类型，显式设置生产表的默认状态。
      await pool.query(
        "UPDATE orders SET status='pending_payment',created_at='2000-01-01 00:00:00' WHERE id=?",
        [order.id],
      );
      const savedOrderItems = await db.select().from(schema.orderItems);
      await pool.query("UPDATE product_skus SET deleted_at=UTC_TIMESTAMP(3) WHERE id=1");
      await expect(add()).rejects.toThrow("规格已失效");
      const [paid, canceled] = await Promise.all([
        confirmPaidTransaction(db, order.id, PaymentMethod.ALIPAY),
        finalizeOrderCancellation(db, order.id, { timeout: true }),
      ]);
      expect(Number(paid) + Number(canceled)).toBe(1);
      expect(await confirmPaidTransaction(db, order.id, PaymentMethod.ALIPAY)).toBe(false);
      const [final] = await db.select().from(schema.orders).orderBy(schema.orders.id);
      expect(final.status).toBe(paid ? OrderStatus.PENDING_PACKING : OrderStatus.CANCELED);
      expect((await pool.query("SELECT stocks FROM product_skus WHERE id=1"))[0]).toEqual([
        { stocks: canceled ? 2 : 0 },
      ]);
      expect(await db.select().from(schema.orderItems)).toEqual(savedOrderItems);
      // A second pending order must cancel deterministically even with the SKU
      // archived. This checks stock restoration independently of the race above.
      const [, secondOrder] = await db.select().from(schema.orders).orderBy(schema.orders.id);
      await pool.query(
        "UPDATE orders SET status='pending_payment',created_at='2000-01-01 00:00:00' WHERE id=?",
        [secondOrder.id],
      );
      expect(await finalizeOrderCancellation(db, secondOrder.id, { timeout: true })).toBe(true);
      expect((await pool.query("SELECT stocks FROM product_skus WHERE id=1"))[0]).toEqual([
        { stocks: canceled ? 3 : 1 },
      ]);
      expect(await db.select().from(schema.orderItems)).toEqual(savedOrderItems);
      await pool.query("UPDATE product_skus SET deleted_at=NULL WHERE id=1");
      {
        // Mixed ordinary + two distinct personalized rows at the same SKU;
        // each host price/quantity checked, snapshot survives cancellation.
        await pool.query("INSERT INTO users(id) VALUES(3)");
        await pool.query(
          "INSERT INTO shipping_addresses(id,user_id,recipient_name,recipient_phone,city,address) VALUES(3,3,'C','3','[]','c')",
        );
        await pool.query("UPDATE product_skus SET stocks=6,limits=5 WHERE id=1");
        const make = (name: string): CustomizationSnapshot => ({
          version: 1,
          campaignId: 8,
          podProductId: 9,
          designRevision: "test",
          selections: { name },
          display: [{ label: "Name", value: name }],
          production: { layers: [{ text: name }] },
        });
        const a = { lineKey: "a".repeat(64), snapshot: make("A") },
          b = { lineKey: "b".repeat(64), snapshot: make("B") };
        const custom = (trustedCustomization: typeof a, quantity = 1) => ({
          skuId: 1,
          quantity,
          trustedProductId: 1,
          trustedCustomization,
        });
        await writeCart(db, 3, [{ skuId: 1, quantity: 1 }, custom(a), custom(b)], "add");
        await writeCart(db, 3, [custom(a)], "add");
        await expect(writeCart(db, 3, [custom(b, 2)], "add")).rejects.toThrow("限购");
        await pool.query("UPDATE cart_items SET checked=1 WHERE user_id=3");
        const rows = (await db.select().from(schema.cartItems)).filter((r) => r.userId === 3);
        expect(rows).toHaveLength(3);
        expect(rows.find((r) => r.lineKey === a.lineKey)?.quantity).toBe(2);
        const aRow = rows.find((r) => r.lineKey === a.lineKey)!;
        expect((await patchCart(db, 3, { id: aRow.id, quantity: 5 })).ok).toBe(false);
        expect((await patchCart(db, 2, { id: aRow.id, quantity: 1 })).ok).toBe(false);
        const expected = rows.map((r) => ({
          id: r.id,
          skuId: r.skuId,
          quantity: r.quantity,
          price: "10.00",
          lineKey: r.lineKey,
        }));
        const approved = new Map(
          rows
            .filter((r) => r.lineKey)
            .map((r) => [
              r.id,
              { lineKey: r.lineKey, snapshotIdentity: snapshotIdentity(r.customization) },
            ]),
        );
        await expect(placeOrder(db, 3, 3, expected)).rejects.toThrow("未通过");
        await expect(
          placeOrder(
            db,
            3,
            3,
            expected.map((r) => ({ ...r, price: "0.01" })),
            approved,
          ),
        ).rejects.toThrow("价格");
        const mixed = await placeOrder(db, 3, 3, expected, approved);
        const saved = (await db.select().from(schema.orderItems)).filter(
          (r) => r.orderId === mixed,
        );
        expect(saved).toHaveLength(3);
        expect(saved.find((r) => r.lineKey === a.lineKey)?.customization).toEqual(a.snapshot);
        expect(saved.find((r) => r.lineKey === b.lineKey)?.customization).toEqual(b.snapshot);
        expect((await pool.query("SELECT stocks FROM product_skus WHERE id=1"))[0]).toEqual([
          { stocks: 2 },
        ]);
        await pool.query("UPDATE orders SET status=? WHERE id=?", [
          OrderStatus.PENDING_PAYMENT,
          mixed,
        ]);
        expect(await finalizeOrderCancellation(db, mixed, { userId: 3 })).toBe(true);
        expect(await finalizeOrderCancellation(db, mixed, { userId: 3 })).toBe(false);
        expect((await pool.query("SELECT stocks FROM product_skus WHERE id=1"))[0]).toEqual([
          { stocks: 6 },
        ]);
        expect(
          (await db.select().from(schema.orderItems)).filter((r) => r.orderId === mixed),
        ).toEqual(saved);
        expect(
          saved.every(
            (row) =>
              JSON.stringify(row.skuAttributes) ===
              JSON.stringify([{ name: "color", value: "red" }]),
          ),
        ).toBe(true);
        await writeCart(db, 3, [{ skuId: 1, quantity: 1, attributeRevision: 1 }], "add");
        const pending = (await db.select().from(schema.cartItems)).find((row) => row.userId === 3)!;
        await pool.query("UPDATE cart_items SET checked=1 WHERE id=?", [pending.id]);
        await pool.query(
          "UPDATE product_skus SET attribute_revision=2,attributes=JSON_ARRAY(JSON_OBJECT('name','color','value','green')) WHERE id=1",
        );
        await expect(
          writeCart(db, 3, [{ skuId: 1, quantity: 1, attributeRevision: 1 }], "add"),
        ).rejects.toThrow("规格已变化");
        await expect(
          placeOrder(db, 3, 3, [
            { id: pending.id, skuId: 1, quantity: 1, price: "10.00", attributeRevision: 1 },
          ]),
        ).rejects.toThrow("规格已变化");
        expect(
          (await db.select().from(schema.orderItems)).filter((row) => row.orderId === mixed),
        ).toEqual(saved);
        await pool.query("UPDATE product_skus SET deleted_at=UTC_TIMESTAMP(3) WHERE id=1");
        await expect(
          placeOrder(db, 3, 3, [
            { id: pending.id, skuId: 1, quantity: 1, price: "10.00", attributeRevision: 1 },
          ]),
        ).rejects.toThrow("规格已失效");
      }
    } finally {
      await pool.end();
    }
  },
  15000,
);

import { it, expect } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { readFlashOffers } from "./read";
import { sessionInput } from "./policy";
it("validates flash title translation fields and limits", () => {
  const source = {
    title: "活动",
    startsAt: "2026-01-01T00:00:00Z",
    endsAt: "2026-01-02T00:00:00Z",
    enabled: false,
    items: [{ skuId: 1, price: "1.00", capacity: 1, perUserLimit: null }],
  };
  expect(
    sessionInput.safeParse({ ...source, translations: { en: { title: "Offer" } } }).success,
  ).toBe(true);
  expect(
    sessionInput.safeParse({ ...source, translations: { en: { title: "x".repeat(121) } } }).success,
  ).toBe(false);
  expect(
    sessionInput.safeParse({ ...source, translations: { en: { name: "Invalid field" } } }).success,
  ).toBe(false);
});
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "localizes live flash display without changing prices, stock or nullable description",
  async () => {
    const url = new URL(process.env.TEST_DATABASE_URL!);
    if (
      url.hostname !== "127.0.0.1" ||
      url.port === "3306" ||
      url.pathname !== "/mishop_multilingual_content_fixture"
    )
      throw Error("isolated fixture required");
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      await temporaryTables(client, schema.products, schema.productSkus);
      await client.query(
        "CREATE TEMPORARY TABLE flash_sale_sessions(id INT PRIMARY KEY,title VARCHAR(120),translations JSON,starts_at DATETIME(3),ends_at DATETIME(3),enabled BOOLEAN)",
      );
      await client.query(
        "CREATE TEMPORARY TABLE flash_sale_items(id INT PRIMARY KEY,session_id INT,sku_id INT,price DECIMAL(10,2),capacity INT,reserved INT,per_user_limit INT)",
      );
      await client.query(
        "CREATE TEMPORARY TABLE product_customization_configs(product_id INT,published_revision INT)",
      );
      await client.query(
        "INSERT INTO products(id,name,enabled,description,translations) VALUES(1,'手机',1,NULL,JSON_OBJECT('en',JSON_OBJECT('name','Phone')))",
      );
      await client.query(
        "INSERT INTO product_skus(id,product_id,name,price,picture_url,stocks,attribute_revision,translations) VALUES(1,1,'蓝色',100,'/fixture.png',10,1,JSON_OBJECT('en',JSON_OBJECT('name','Blue')))",
      );
      await client.query(
        "INSERT INTO flash_sale_sessions VALUES(1,'闪购',JSON_OBJECT('en',JSON_OBJECT('title','Flash sale')),UTC_TIMESTAMP(3)-INTERVAL 1 MINUTE,UTC_TIMESTAMP(3)+INTERVAL 10 MINUTE,1)",
      );
      await client.query("INSERT INTO flash_sale_items VALUES(1,1,1,80,8,1,2)");
      const [english] = await readFlashOffers(db as never, { skuId: 1 }, "en");
      expect(english).toMatchObject({
        title: "Flash sale",
        name: "Phone",
        skuName: "Blue",
        description: null,
        price: "80.00",
        ordinaryPrice: "100.00",
        remaining: 7,
        perUserLimit: 2,
      });
      const [chinese] = await readFlashOffers(db as never, { skuId: 1 }, "zh-CN");
      expect(chinese).toMatchObject({
        title: "闪购",
        name: "手机",
        skuName: "蓝色",
        description: null,
      });
      const [fallback] = await readFlashOffers(db as never, { skuId: 1 }, "ar");
      expect(fallback.title).toBe("闪购");
    } finally {
      await client.end();
    }
  },
);

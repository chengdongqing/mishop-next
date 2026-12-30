import { baselineStatements } from "@/tests/schema-fixture";
/** Only creates synthetic products in the disposable mishop_test fixture. */
import mysql from "mysql2/promise";
const raw = process.env.EMPTY_CHECKOUT_DATABASE_URL;
if (process.env.MISHOP_PRODUCT_SEARCH_FIXTURE !== "1" || !raw)
  throw Error("Requires isolated search fixture");
const url = new URL(raw);
if (
  url.protocol !== "mysql:" ||
  url.hostname !== "127.0.0.1" ||
  url.pathname !== "/mishop_test" ||
  !url.port ||
  url.port === "3306"
)
  throw Error("Refuse real DB");
const db = await mysql.createConnection(raw);
try {
  for (const statement of baselineStatements(
    "catalog_edit_events",
    "catalog_publication_events",
    "content_edit_events",
  )) {
    await db.query(statement.replace(/^CREATE TABLE /, "CREATE TABLE IF NOT EXISTS "));
  }
  await db.beginTransaction();
  await db.query(
    "INSERT INTO product_categories (id,name,parent_id,sort_no) VALUES(200,'手机数码',0,1),(201,'智能手机',200,1),(210,'影音设备',0,2),(211,'耳机',210,1),(220,'厨房电器',0,3),(221,'电饭煲',220,1)",
  );
  await db.query(
    "INSERT INTO product_labels (id,name,category_id) VALUES(2001,'旗舰',201),(2002,'5G',201)",
  );
  const list = [
    [200, "小米智能手机", "test-xiaomi-phone", 201, 1999, 30, 5, 1, "徕卡影像 5G", 5],
    [201, "红米 Note 13 手機", "test-redmi-note-13", 201, 999, 80, 4, 1, "日常照片", 0],
    [202, "小米蓝牙耳机", "test-xiaomi-headphones", 211, 149, 50, 5, 1, "可连接手机", 5],
    [203, "小米手机 隐藏合成商品", "test-hidden-phone", 201, 99, 100, 5, 0, "仅测试下架", 10],
    [204, "合成电饭煲", "test-rice-cooker", 221, 99, 20, 5, 1, "厨房电器", 5],
    [205, "小米 15 Ultra", "test-xiaomi-15-ultra", 201, 2999, 70, 5, 1, "合成影像旗舰", 2],
    ...Array.from(
      { length: 24 },
      (_, i) =>
        [
          210 + i,
          "红米 手机 合成型号 " + (i + 1),
          "test-phone-" + i,
          201,
          1100 + i,
          10 + i,
          4,
          1,
          "合成商品",
          i % 2 ? 0 : 1,
        ] as const,
    ),
  ] as const;
  for (const [
    id,
    name,
    slug,
    category,
    price,
    sales,
    rating,
    enabled,
    description,
    stocks,
  ] of list) {
    await db.execute(
      "INSERT INTO products(id,name,slug,picture_url,description,price,has_multiple_skus,sales,rating,category_id,static_details,detail_mode,enabled,sort_no) VALUES(?,?,?,'/pod-demo/mug.svg',?,?,0,?,?,?,JSON_ARRAY(),'static',?,0)",
      [id, name, slug, description, price, sales, rating, category, enabled],
    );
    await db.execute(
      "INSERT INTO product_skus(id,product_id,name,price,picture_url,gallery,attributes,stocks,sales) VALUES(?,?,?,?,'/pod-demo/mug.svg',JSON_ARRAY('/pod-demo/mug.svg'),JSON_ARRAY(JSON_OBJECT('name','颜色','value',?)),?,0)",
      [
        id + 5000,
        id,
        id === 205 ? "16GB 512GB 夜幕蓝" : "标准版",
        price,
        id === 205 ? "夜幕蓝" : "黑色",
        stocks,
      ],
    );
  }
  await db.query(
    "INSERT INTO product_skus(id,product_id,name,price,picture_url,gallery,attributes,stocks,sales) VALUES(9901,200,'第二规格',1999,'/pod-demo/mug.svg',JSON_ARRAY('/pod-demo/mug.svg'),JSON_ARRAY(),0,0)",
  );
  await db.query(
    "INSERT INTO product_label_relations(product_id,label_id) VALUES(200,2001),(200,2002),(205,2001)",
  );
  await db.commit();
  console.log("Seeded 30 synthetic search records, including disabled and out-of-stock.");
} catch (e) {
  await db.rollback();
  throw e;
} finally {
  await db.end();
}

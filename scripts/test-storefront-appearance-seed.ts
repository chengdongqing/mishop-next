/** Extra read-only storefront fixture schemas only on the guarded temporary DB. */
import mysql from "mysql2/promise";
import { getTableConfig } from "drizzle-orm/mysql-core";
import * as schema from "@/lib/schema";
const value = process.env.EMPTY_CHECKOUT_DATABASE_URL;
if (process.env.MISHOP_STOREFRONT_THEME_TEST !== "1" || !value)
  throw Error("Requires isolated storefront fixture");
const url = new URL(value);
if (url.hostname !== "127.0.0.1" || url.port === "3306" || url.pathname !== "/mishop_test")
  throw Error("Refuse non-test DB");
const pool = mysql.createPool({ uri: value, multipleStatements: true, connectionLimit: 1 });
try {
  for (const table of [
    schema.banners,
    schema.layoutHeroCategories,
    schema.layoutHeroCategoryItems,
    schema.layoutBricks,
    schema.layoutBrickTabs,
    schema.layoutBrickTabItems,
    schema.layoutQuickLinks,
    schema.videos,
    schema.productCategories,
    schema.productLabels,
    schema.productLabelRelations,
    schema.productReviews,
    schema.favoriteProducts,
  ]) {
    const { name, columns } = getTableConfig(table);
    const fields = columns.map((c) =>
      c.name === "id"
        ? "id INT PRIMARY KEY AUTO_INCREMENT"
        : "\x60" + c.name + "\x60 " + c.getSQLType() + " NULL",
    );
    await pool.query(
      "CREATE TABLE IF NOT EXISTS " + name + " (" + fields.join(",") + ") ENGINE=InnoDB",
    );
  }
  if (process.env.MISHOP_STOREFRONT_POLISH_TEST === "1") {
    await pool.query("INSERT INTO layout_bricks(id,name) VALUES(901,'合成首页板块')");
    await pool.query(
      "INSERT INTO layout_brick_tabs(id,parent_id,name,keyword) VALUES(901,901,'合成热门','合成'),(902,901,'合成新品','合成')",
    );
    await pool.query(
      "INSERT INTO layout_brick_tab_items(parent_id,product_id) VALUES(901,101),(902,100)",
    );
    await pool.query(
      "INSERT INTO banners(type,src,href,target,associated_id,sort_no,enabled) VALUES('home_hero_sub','/pod-demo/mug.svg','/search','_self',NULL,0,1),('home_brick','/pod-demo/mug.svg','/search','_self',901,0,1)",
    );
    await pool.query(
      "INSERT INTO layout_quick_links(title,icon,href,target,sort_no,enabled) VALUES('合成快捷入口','/pod-demo/mug.svg','/search','_self',0,1)",
    );
    await pool.query(
      "UPDATE product_skus SET gallery=JSON_ARRAY('/pod-demo/mug.svg','/pod-demo/mug.svg?view=2') WHERE id=1001",
    );
    await pool.query(
      "INSERT INTO favorite_products(user_id,product_id,product_name,product_slug,sku_id,sku_name,picture_url,price) VALUES(1,101,'合成普通商品','ordinary-fixture',1001,'普通规格','/pod-demo/mug.svg',7.25)",
    );
  }
  await pool.query(
    "INSERT INTO cart_items(user_id,product_id,sku_id,line_key,quantity,checked) VALUES(1,101,1001,'',1,1)",
  );
} finally {
  await pool.end();
}

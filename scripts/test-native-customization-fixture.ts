/** Synthetic admin/cat/ordinary product fixture. Requires a fresh disposable loopback mishop_test. */
import mysql, { type RowDataPacket } from "mysql2/promise";
import { readFile } from "node:fs/promises";
import { getTableConfig } from "drizzle-orm/mysql-core";
import * as schema from "@/lib/schema";
import fixture from "@/docs/examples/pod-campaign-text.json";
const value = process.env.EMPTY_CHECKOUT_DATABASE_URL;
if (process.env.MISHOP_NATIVE_TEST !== "1" || !value)
  throw Error("Require guarded isolated fixture");
const url = new URL(value);
if (
  url.protocol !== "mysql:" ||
  url.hostname !== "127.0.0.1" ||
  url.pathname !== "/mishop_test" ||
  !url.port ||
  url.port === "3306"
)
  throw Error("Invalid isolated test DB");
const pool = mysql.createPool({ uri: value, multipleStatements: true, connectionLimit: 2 });
try {
  const [existing] = await pool.query<RowDataPacket[]>("SHOW TABLES");
  if (existing.length) throw Error("Refusing nonempty fixture");
  await pool.query(`
 CREATE TABLE users(id INT PRIMARY KEY,name VARCHAR(255),avatar_url VARCHAR(255),phone VARCHAR(11) NOT NULL,email VARCHAR(50),email_verified_at TIMESTAMP NULL,password VARCHAR(255) NOT NULL,enabled BOOLEAN NOT NULL,session_version INT NOT NULL,analytics_opt_in BOOLEAN DEFAULT FALSE,gender VARCHAR(20),created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE admin_readers(user_id INT PRIMARY KEY,can_read_overview BOOLEAN,can_read_catalog BOOLEAN,can_read_orders BOOLEAN,can_manage_administrators BOOLEAN,can_manage_reviews BOOLEAN,can_create_product BOOLEAN,can_manage_taxonomy BOOLEAN,can_ship_orders BOOLEAN,can_close_orders BOOLEAN,can_review_returns BOOLEAN,can_receive_returns BOOLEAN,can_revoke_sessions BOOLEAN,can_read_behavior BOOLEAN,can_manage_videos BOOLEAN,can_manage_content BOOLEAN,can_manage_customers BOOLEAN,can_read_customers BOOLEAN,can_fulfill_orders BOOLEAN,can_edit_catalog BOOLEAN,can_publish BOOLEAN);
 INSERT INTO users(id,name,avatar_url,phone,password,enabled,session_version) VALUES(1,'合成管理员',NULL,'19900000001','unused-fixture',1,1);
 INSERT INTO admin_readers VALUES(1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1);
 CREATE TABLE products(id INT PRIMARY KEY,import_source VARCHAR(256),name VARCHAR(100) NOT NULL,slug VARCHAR(100),picture_url VARCHAR(200) NOT NULL,description TEXT,price DECIMAL(10,2),original_price DECIMAL(10,2),has_multiple_skus BOOLEAN,sales INT,rating INT,category_id INT,static_details JSON,detail_mode VARCHAR(20),detail_template VARCHAR(80),enabled BOOLEAN,launch_status VARCHAR(20) NULL,launch_starts_at DATETIME(3) NULL,sort_no INT,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
 INSERT INTO products(id,name,slug,picture_url,description,price,has_multiple_skus,sales,rating,category_id,static_details,detail_mode,enabled,sort_no) VALUES(100,'合成定制商品（非销售）','native-fixture','/pod-demo/mug.svg','仅隔离测试',9.90,0,0,5,1,JSON_ARRAY(),'static',1,0),(101,'合成普通商品','ordinary-fixture','/pod-demo/mug.svg','仅隔离测试',7.25,0,0,5,1,JSON_ARRAY(),'static',1,0);
 CREATE TABLE product_skus(id BIGINT UNSIGNED PRIMARY KEY,product_id INT NOT NULL,name VARCHAR(32),price DECIMAL(10,2),original_price DECIMAL(10,2),picture_url VARCHAR(200),gallery JSON,attributes JSON,attribute_revision INT UNSIGNED NOT NULL DEFAULT 1,stocks INT,limits INT,sales INT,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
 INSERT INTO product_skus(id,product_id,name,price,picture_url,gallery,attributes,stocks,sales) VALUES(1000,100,'仅预览',9.90,'/pod-demo/mug.svg',JSON_ARRAY('/pod-demo/mug.svg'),JSON_ARRAY(),0,0),(1001,101,'普通规格',7.25,'/pod-demo/mug.svg',JSON_ARRAY('/pod-demo/mug.svg'),JSON_ARRAY(),4,0);
 CREATE TABLE layout_header_navs(id BIGINT UNSIGNED PRIMARY KEY,name VARCHAR(100),href VARCHAR(200),created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
 `);
  await pool.query(
    await readFile(new URL("../migrations/027-customization-store.sql", import.meta.url), "utf8"),
  );
  await pool.query(
    await readFile(
      new URL("../migrations/028-product-customization-drafts.sql", import.meta.url),
      "utf8",
    ),
  );
  await pool.query(
    await readFile(
      new URL("../migrations/030-native-product-presentation.sql", import.meta.url),
      "utf8",
    ),
  );
  if (process.env.MISHOP_NATIVE_CHECKOUT_TEST === "1") {
    for (const table of [
      schema.shippingAddresses,
      schema.cartItems,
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
      await readFile(new URL("../migrations/037-flash-sales.sql", import.meta.url), "utf8"),
    );
    await pool.query(
      await readFile(
        new URL("../migrations/043-customization-effect-previews.sql", import.meta.url),
        "utf8",
      ),
    );
    await pool.query("UPDATE product_skus SET stocks=8 WHERE id=1000");
    await pool.query(
      "INSERT INTO shipping_addresses(id,user_id,recipient_name,recipient_phone,city,address) VALUES(1,1,'合成收件人','19900000001','[]','隔离测试地址')",
    );
    await pool.query(
      await readFile(new URL("../migrations/029-native-print-proof.sql", import.meta.url), "utf8"),
    );
  }
  const epoch = Math.floor(Date.now() / 1000);
  await pool.execute(
    "INSERT INTO customization_records(collection,id,payload) VALUES('custom_category',1,?)",
    [JSON.stringify({ id: 1, name: "原生测试分类", pid: 0, createtime: epoch, updatetime: epoch })],
  );
  const template = structuredClone(fixture.products[0].printAreas[0].artwork.document.templates[0]);
  template.layers = template.layers.filter((layer) => ["text", "color"].includes(layer.type));
  for (const layer of template.layers)
    if (
      layer.type === "text" &&
      "individuation_text" in layer.property &&
      layer.property.individuation_text
    )
      Object.assign(layer.property.individuation_text, { placeholder: "您的名字" });

  for (const id of [7, 8])
    await pool.execute(
      "INSERT INTO customization_records(collection,id,payload) VALUES('custom_template',?,?)",
      [
        id,
        JSON.stringify({
          id,
          name: "合成姓名设计 " + id,
          category_id: 1,
          width: 500,
          high: 300,
          style: "PNG-RGB",
          type: "image",
          status: "0",
          publish: false,
          createtime: epoch,
          updatetime: epoch,
          templates: [template],
          clipart_categories: [],
        }),
      ],
    );
  await pool.execute("UPDATE customization_meta SET next_id=9 WHERE id=1");
  console.log(
    "Synthetic host user 1, products 100/101, designs 7/8, category 1 seeded (isolated only).",
  );
} finally {
  await pool.end();
}

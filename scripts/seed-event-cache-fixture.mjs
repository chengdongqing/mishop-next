import mysql from "mysql2/promise";
import assert from "node:assert/strict";
const url = new URL(process.env.DATABASE_URL || "");
if (
  process.env.MISHOP_EVENT_CACHE_FIXTURE !== "1" ||
  url.hostname !== "127.0.0.1" ||
  url.port === "3306" ||
  url.pathname !== "/mishop_test"
)
  throw Error("Isolated disposable DB fixture only");
const db = await mysql.createConnection(url.toString());
try {
  const [owner] = await db.query(
    "SELECT id FROM users WHERE id=1 AND email='owner@example.invalid'",
  );
  assert.equal(owner.length, 1, "Seed fixture with owner@example.invalid first");
  const [category] = await db.query("SELECT id FROM product_categories WHERE id=1");
  assert.equal(category.length, 1, "Expected standard seeded fixture catalog");
  const [existing] = await db.query(
    "SELECT id FROM products WHERE slug IN ('ssg-fixture-template','ssg-fixture-ordinary','ssg-fixture-disabled')",
  );
  assert.equal(
    existing.length,
    0,
    "Use a fresh disposable initialized DB; don't overwrite existing fixtures",
  );
  await db.beginTransaction();
  const [template] = await db.query(
    "INSERT INTO products(name,slug,picture_url,price,category_id,enabled,sales,detail_mode,detail_template,description) VALUES('SSG_FIXTURE_TEMPLATE','ssg-fixture-template','/logo.png',100,1,1,999999,'dynamic','legacy-ultra','SSG_FIXTURE_ORIGINAL_DESCRIPTION')",
  );
  await db.query(
    "INSERT INTO products(name,slug,picture_url,price,category_id,enabled,sales,detail_mode,detail_template) VALUES('SSG_FIXTURE_ORDINARY','ssg-fixture-ordinary','/logo.png',100,1,1,999998,'static',NULL),('SSG_FIXTURE_DISABLED','ssg-fixture-disabled','/logo.png',100,1,0,999997,'dynamic','legacy-ultra')",
  );
  await db.query(
    "INSERT INTO product_skus(product_id,name,price,picture_url,gallery,attributes,stocks) VALUES (?,'Fixture SKU',100,'/logo.png',JSON_ARRAY(),JSON_ARRAY(JSON_OBJECT('name','Color','value','Black')),5)",
    [template.insertId],
  );
  await db.query(
    "INSERT INTO product_reviews(product_id,order_id,user_id,rating,content,photo_urls,is_anonymous,visible) VALUES(?,99001,1,5,'SSG_PUBLIC_REVIEW_FIXTURE',NULL,1,1),(?,99002,1,1,'SSG_HIDDEN_REVIEW_FIXTURE',NULL,1,0)",
    [template.insertId, template.insertId],
  );
  await db.commit();
  console.log(template.insertId);
} catch (error) {
  await db.rollback();
  throw error;
} finally {
  await db.end();
}

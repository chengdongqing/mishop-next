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
const db = await mysql.createConnection({ uri: url.toString(), multipleStatements: true });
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
  const [dynamicTables] = await db.query("SHOW TABLES LIKE 'dynamic_product_pages'");
  assert.equal(dynamicTables.length, 1, "Use the canonical fresh schema before seeding");
  const [slotColumn] = await db.query(
    "SHOW COLUMNS FROM dynamic_product_page_bindings LIKE 'slot'",
  );
  assert.equal(slotColumn.length, 1, "Use the canonical fresh schema including dynamic tabs");
  const pageIds = [];
  await db.beginTransaction();
  for (const [name, text] of [
    ["Fixture overview", "SSG_FIXTURE_STORY"],
    ["Fixture specs", "SSG_FIXTURE_SPECS"],
  ]) {
    const html = "<section><p>" + text + "</p></section>";
    const data = JSON.stringify({
      name,
      format: "html",
      source: html,
      customCss: "",
      tailwind: false,
      artifact: { html, js: "", css: "" },
    });
    const [result] = await db.query(
      "INSERT INTO dynamic_product_pages(draft_name,draft_format,draft_data,published_data,published_at,published_by,updated_by) VALUES(?,'html',?,?,NOW(),1,1)",
      [name, data, data],
    );
    pageIds.push(result.insertId);
  }

  const [overview, specs] = pageIds;
  const [template] = await db.query(
    "INSERT INTO products(name,slug,picture_url,price,category_id,enabled,sales,detail_mode,detail_template,description) VALUES('SSG_FIXTURE_TEMPLATE','ssg-fixture-template','/logo.png',100,1,1,999999,'dynamic',?,'SSG_FIXTURE_ORIGINAL_DESCRIPTION')",
    ["dynamic:" + overview],
  );
  await db.query(
    "INSERT INTO products(name,slug,picture_url,price,category_id,enabled,sales,detail_mode,detail_template) VALUES('SSG_FIXTURE_ORDINARY','ssg-fixture-ordinary','/logo.png',100,1,1,999998,'static',NULL),('SSG_FIXTURE_DISABLED','ssg-fixture-disabled','/logo.png',100,1,0,999997,'dynamic',?)",
    ["dynamic:" + overview],
  );
  const [dynamicProducts] = await db.query(
    "SELECT id FROM products WHERE slug IN ('ssg-fixture-template','ssg-fixture-disabled')",
  );
  for (const product of dynamicProducts)
    await db.query(
      "INSERT INTO dynamic_product_page_bindings(product_id,slot,label,sort_no,page_id,updated_by) VALUES(?,'overview','Overview',0,?,1),(?,'specs','Specs',1,?,1)",
      [product.id, overview, product.id, specs],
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

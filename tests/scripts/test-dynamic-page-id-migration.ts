import assert from "node:assert/strict";
import mysql, { type RowDataPacket, type ResultSetHeader } from "mysql2/promise";
import {
  readPlan,
  migrateIds,
  verifyMigrated,
  rollbackIds,
  finalizeIds,
} from "../../scripts/migrate-dynamic-page-ids-core";
const url = new URL(process.env.TEST_DATABASE_URL ?? "");
if (
  process.env.MISHOP_DYNAMIC_ID_FIXTURE !== "1" ||
  url.protocol !== "mysql:" ||
  url.hostname !== "127.0.0.1" ||
  url.pathname !== "/mishop_test" ||
  !url.port ||
  url.port === "3306"
)
  throw Error("Requires a disposable test DB");
const db = await mysql.createConnection({ uri: url.toString(), multipleStatements: true });
const a = "68f9b9ce-1f74-4a60-a44e-0d8b2cd76d54",
  b = "2ff9b9ce-1f74-4a60-a44e-0d8b2cd76d55";
try {
  const [empty] = await db.query<RowDataPacket[]>("SHOW TABLES");
  assert.equal(empty.length, 0);
  await db.query(`
 CREATE TABLE products(id int PRIMARY KEY,slug varchar(100),detail_template varchar(80),price decimal(10,2),updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP);
 CREATE TABLE dynamic_product_pages(id varchar(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,draft_name varchar(80) NOT NULL,draft_format enum('tsx','jsx','html') NOT NULL,draft_data JSON NOT NULL,draft_revision int unsigned NOT NULL DEFAULT 1,published_data JSON,published_at timestamp NULL,published_by int,updated_by int NOT NULL,created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,KEY dynamic_product_pages_updated_idx(updated_at),KEY dynamic_product_pages_name_idx(draft_name));
 CREATE TABLE dynamic_product_page_bindings(product_id int NOT NULL,slot varchar(64) NOT NULL,label varchar(50) NOT NULL,translations JSON,sort_no int NOT NULL,page_id varchar(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,updated_by int NOT NULL,updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,PRIMARY KEY(product_id,slot),KEY dynamic_product_page_bindings_page_idx(page_id),CONSTRAINT dynamic_product_page_bindings_product_fk FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE,CONSTRAINT dynamic_product_page_bindings_page_fk FOREIGN KEY(page_id) REFERENCES dynamic_product_pages(id) ON DELETE RESTRICT);
 INSERT INTO products VALUES(1,'phone','dynamic:${a}',19.90,'2025-01-01 00:00:00'),(2,'phone-two','dynamic:${b}',29.90,'2025-01-02 00:00:00'),(3,'ordinary','legacy-ultra',9.90,'2025-01-03 00:00:00');
 INSERT INTO dynamic_product_pages(id,draft_name,draft_format,draft_data,draft_revision,published_data,published_at,published_by,updated_by,created_at,updated_at) VALUES
 ('${a}','Alpha','tsx',JSON_OBJECT('source','alpha','translation',JSON_OBJECT('en','English')),3,JSON_OBJECT('artifact',JSON_OBJECT('js','const x=42','html','<b>hi</b>')),'2025-01-01 03:00:00',1,8,'2025-01-01 01:00:00','2025-01-01 04:00:00'),
 ('${b}','Beta','html',JSON_OBJECT('source','<div>draft</div>'),1,NULL,NULL,NULL,3,'2025-01-01 02:00:00','2025-01-02 04:00:00');
 INSERT INTO dynamic_product_page_bindings VALUES(1,'overview','概述',JSON_OBJECT('en',JSON_OBJECT('label','Overview')),0,'${a}',1,'2025-01-01 01:00:00'),(1,'specs','参数',JSON_OBJECT('zh-TW',JSON_OBJECT('label','參數')),1,'${b}',2,'2025-01-02 03:00:00'),(2,'__draft','',NULL,0,'${b}',1,'2025-01-01 02:00:00');
 `);
  await db.query("UPDATE products SET detail_template='dynamic:unmapped' WHERE id=3");
  await assert.rejects(readPlan(db), /Unmapped/);
  await db.query(
    "UPDATE products SET detail_template='legacy-ultra',updated_at='2025-01-03 00:00:00' WHERE id=3",
  );
  const plan = await readPlan(db);
  assert.deepEqual(plan.mapping, [
    { oldId: b, newId: 1 },
    { oldId: a, newId: 2 },
  ]);
  assert.equal(plan.bindings.length, 3);
  assert.equal(plan.refs.length, 2);
  // A concurrent edit since review must abort before the actual table swap.
  await db.query("UPDATE dynamic_product_pages SET draft_revision=4 WHERE id=?", [a]);
  await assert.rejects(migrateIds(db, plan), /changed|fingerprint/);
  const [left] = await db.query<RowDataPacket[]>("SHOW TABLES");
  assert.equal(left.length, 3);
  await db.query(
    "UPDATE dynamic_product_pages SET draft_revision=3,updated_at='2025-01-01 04:00:00' WHERE id=?",
    [a],
  );
  const again = await readPlan(db);
  assert.equal(again.digest, plan.digest);
  await migrateIds(db, again);
  const verified = await verifyMigrated(db);
  assert.equal(verified.pages, 2);
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT id,slug,detail_template,price,DATE_FORMAT(updated_at,'%Y-%m-%d %H:%i:%s') AS updated FROM products ORDER BY id",
  );
  assert.deepEqual(
    rows.map((r) => [r.id, r.slug, r.detail_template, r.price, r.updated]),
    [
      [1, "phone", "dynamic:2", "19.90", "2025-01-01 00:00:00"],
      [2, "phone-two", "dynamic:1", "29.90", "2025-01-02 00:00:00"],
      [3, "ordinary", "legacy-ultra", "9.90", "2025-01-03 00:00:00"],
    ],
  );
  await rollbackIds(db);
  const restored = await readPlan(db);
  assert.equal(restored.digest, plan.digest);
  await migrateIds(db, restored);
  await verifyMigrated(db);
  await finalizeIds(db);
  const [clean] = await db.query<RowDataPacket[]>("SHOW TABLES");
  assert.equal(clean.length, 3);
  const [created] = await db.execute<ResultSetHeader>(
    "INSERT INTO dynamic_product_pages(draft_name,draft_format,draft_data,updated_by) VALUES('New page','html',JSON_OBJECT('source','test'),1)",
  );
  assert.equal(created.insertId, 3);
  await assert.rejects(
    db.query("DELETE FROM dynamic_product_pages WHERE id=1"),
    /foreign key constraint/i,
  );
  await db.query("DELETE FROM products WHERE id=2");
  const [cascaded] = await db.query<RowDataPacket[]>(
    "SELECT COUNT(*) n FROM dynamic_product_page_bindings WHERE product_id=2",
  );
  assert.equal(Number(cascaded[0].n), 0);
  console.log(
    "PASS: strict source validation; stale plan abort; stage fingerprints; atomic swap; references/JSON/metadata; rollback; finalize; next autoincrement 3; foreign keys",
  );
} finally {
  await db.end();
}

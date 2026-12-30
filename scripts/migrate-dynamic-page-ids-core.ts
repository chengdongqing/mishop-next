import type { Connection, RowDataPacket, ResultSetHeader } from "mysql2/promise";
import { createHash } from "node:crypto";

const PAGES = "dynamic_product_pages",
  BINDINGS = "dynamic_product_page_bindings";
const PS = "dynamic_product_pages_int_stage",
  BS = "dynamic_product_page_bindings_int_stage";
const PB = "dynamic_product_pages_uuid_backup",
  BB = "dynamic_product_page_bindings_uuid_backup";
const MAP = "dynamic_page_uuid_migration_map",
  REFS = "dynamic_page_uuid_migration_product_refs";
const names = [PS, BS, PB, BB, MAP, REFS];
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const maxInt = 2147483647;
type Page = { id: string; fingerprint: string };
type Binding = { productId: number; slot: string; pageId: string; fingerprint: string };
type Ref = { id: number; slug: string | null; template: string };
type MapRow = { oldId: string; newId: number };
export type DynamicIdPlan = {
  pageColumns: string[];
  bindingColumns: string[];
  pages: Page[];
  bindings: Binding[];
  refs: Ref[];
  mapping: MapRow[];
  digest: string;
};
function fail(message: string): never {
  throw Error(message);
}
const quote = (id: string) => {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(id)) fail("Unexpected database identifier");
  return "`" + id + "`";
};
function stable(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "undefined";
  if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
  const o = v as Record<string, unknown>;
  return (
    "{" +
    Object.keys(o)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + stable(o[k]))
      .join(",") +
    "}"
  );
}
const same = (a: unknown, b: unknown) => stable(a) === stable(b);
function int(raw: unknown, label: string) {
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n < 1 || n > maxInt) fail("Invalid numeric ID: " + label);
  return n;
}
async function columns(db: Connection, table: string) {
  const [rows] = await db.execute<RowDataPacket[]>(
    "SELECT COLUMN_NAME,DATA_TYPE,COLUMN_TYPE,EXTRA,IS_NULLABLE,COLUMN_KEY FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? ORDER BY ORDINAL_POSITION",
    [table],
  );
  if (!rows.length) fail("Required table unavailable: " + table);
  return rows.map((r) => ({
    name: String(r.COLUMN_NAME),
    type: String(r.DATA_TYPE),
    columnType: String(r.COLUMN_TYPE),
    extra: String(r.EXTRA),
    nullable: String(r.IS_NULLABLE),
    key: String(r.COLUMN_KEY),
  }));
}
async function artifacts(db: Connection) {
  const [rows] = await db.execute<RowDataPacket[]>(
    "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (?,?,?,?,?,?)",
    names,
  );
  return rows.map((r) => String(r.TABLE_NAME)).sort();
}
async function assertNoArtifacts(db: Connection) {
  if ((await artifacts(db)).length)
    fail("Previous migration artifacts exist; inspect them before retrying.");
}
function fingerprint(columns: string[], exclude: string) {
  const fields = columns
    .filter((c) => c !== exclude)
    .map(quote)
    .join(",");
  return "SHA2(CAST(JSON_ARRAY(" + fields + ") AS CHAR CHARACTER SET utf8mb4),256)";
}
async function pageRows(db: Connection, table: string, cols: string[]): Promise<Page[]> {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT id," +
      fingerprint(cols, "id") +
      " AS fingerprint FROM " +
      quote(table) +
      " ORDER BY id",
  );
  return rows.map((r) => ({ id: String(r.id), fingerprint: String(r.fingerprint) }));
}
async function bindingRows(db: Connection, table: string, cols: string[]): Promise<Binding[]> {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT product_id,slot,page_id," +
      fingerprint(cols, "page_id") +
      " AS fingerprint FROM " +
      quote(table) +
      " ORDER BY product_id,slot",
  );
  return rows.map((r) => ({
    productId: int(r.product_id, "product"),
    slot: String(r.slot),
    pageId: String(r.page_id),
    fingerprint: String(r.fingerprint),
  }));
}
async function refs(db: Connection): Promise<Ref[]> {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT id,slug,detail_template FROM products WHERE LEFT(detail_template,8)='dynamic:' ORDER BY id",
  );
  return rows.map((r) => ({
    id: int(r.id, "product"),
    slug: r.slug === null ? null : String(r.slug),
    template: String(r.detail_template),
  }));
}
async function assertLegacyConstraints(db: Connection) {
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT k.TABLE_NAME,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.DELETE_RULE
 FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r
 ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME
 WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL AND
 (k.TABLE_NAME IN (?,?) OR k.REFERENCED_TABLE_NAME IN (?,?))`,
    [PAGES, BINDINGS, PAGES, BINDINGS],
  );
  const actual = rows
    .map((r) => [
      r.TABLE_NAME,
      r.COLUMN_NAME,
      r.REFERENCED_TABLE_NAME,
      r.REFERENCED_COLUMN_NAME,
      r.DELETE_RULE === "NO ACTION" ? "RESTRICT" : r.DELETE_RULE,
    ])
    .sort();
  const expected = [
    [BINDINGS, "page_id", PAGES, "id", "RESTRICT"],
    [BINDINGS, "product_id", "products", "id", "CASCADE"],
  ].sort();
  if (!same(actual, expected))
    fail("Unexpected dynamic-page foreign key topology; manual review required.");
}
async function oldColumnNames(db: Connection, pTable = PAGES, bTable = BINDINGS) {
  const pc = await columns(db, pTable),
    bc = await columns(db, bTable);
  const p = pc.find((c) => c.name === "id"),
    b = bc.find((c) => c.name === "page_id");
  if (
    p?.type !== "varchar" ||
    p.columnType !== "varchar(36)" ||
    b?.type !== "varchar" ||
    b.columnType !== "varchar(36)"
  )
    fail("Expected legacy UUID schema.");
  const mustP = [
    "id",
    "draft_name",
    "draft_format",
    "draft_data",
    "draft_revision",
    "published_data",
    "published_at",
    "published_by",
    "updated_by",
    "created_at",
    "updated_at",
  ];
  const mustB = [
    "product_id",
    "slot",
    "label",
    "sort_no",
    "translations",
    "page_id",
    "updated_by",
    "updated_at",
  ];
  if (
    mustP.some((n) => !pc.some((c) => c.name === n)) ||
    mustB.some((n) => !bc.some((c) => c.name === n))
  )
    fail("Legacy page/tab/translation schema incomplete.");
  return { pageColumns: pc.map((c) => c.name), bindingColumns: bc.map((c) => c.name) };
}
export async function readPlan(db: Connection): Promise<DynamicIdPlan> {
  await assertNoArtifacts(db);
  await assertLegacyConstraints(db);
  const { pageColumns, bindingColumns } = await oldColumnNames(db);
  const pages = await pageRows(db, PAGES, pageColumns),
    bindings = await bindingRows(db, BINDINGS, bindingColumns),
    references = await refs(db);
  if (pages.length >= maxInt || pages.some((p) => !uuid.test(p.id)))
    fail("Non-UUID legacy ID or numeric range exhausted.");
  const mapping = pages.map((page, i) => ({ oldId: page.id, newId: i + 1 }));
  const ids = new Set(mapping.map((m) => m.oldId));
  if (bindings.some((b) => !ids.has(b.pageId))) fail("Orphaned legacy binding; no changes made.");
  if (references.some((r) => !r.template.startsWith("dynamic:") || !ids.has(r.template.slice(8))))
    fail("Unmapped dynamic product detail_template; no changes made.");
  const data = { pageColumns, bindingColumns, pages, bindings, refs: references, mapping };
  return { ...data, digest: createHash("sha256").update(stable(data)).digest("hex") };
}
function convertedPages(old: Page[], map: MapRow[]): Page[] {
  const ids = new Map(map.map((m) => [m.oldId, String(m.newId)]));
  return old.map((p) => ({ ...p, id: ids.get(p.id)! })).sort((a, b) => Number(a.id) - Number(b.id));
}
function convertedBindings(old: Binding[], map: MapRow[]): Binding[] {
  const ids = new Map(map.map((m) => [m.oldId, String(m.newId)]));
  return old.map((b) => ({ ...b, pageId: ids.get(b.pageId)! }));
}
function convertedRefs(old: Ref[], map: MapRow[]): Ref[] {
  const ids = new Map(map.map((m) => [m.oldId, String(m.newId)]));
  return old.map((r) => ({ ...r, template: "dynamic:" + ids.get(r.template.slice(8)) }));
}
async function validateNumericSchema(db: Connection, pTable = PAGES, bTable = BINDINGS) {
  const pc = (await columns(db, pTable)).find((c) => c.name === "id"),
    bc = (await columns(db, bTable)).find((c) => c.name === "page_id");
  if (
    pc?.columnType !== "int" ||
    !pc.extra.includes("auto_increment") ||
    pc.key !== "PRI" ||
    bc?.columnType !== "int" ||
    bc.nullable !== "NO"
  )
    fail("Numeric primary/foreign key schema invalid.");
}
async function validateStage(db: Connection, plan: DynamicIdPlan) {
  await validateNumericSchema(db, PS, BS);
  if (
    !same(await pageRows(db, PS, plan.pageColumns), convertedPages(plan.pages, plan.mapping)) ||
    !same(
      await bindingRows(db, BS, plan.bindingColumns),
      convertedBindings(plan.bindings, plan.mapping),
    )
  )
    fail("Stage content fingerprint mismatch.");
  if (
    !same(await pageRows(db, PAGES, plan.pageColumns), plan.pages) ||
    !same(await bindingRows(db, BINDINGS, plan.bindingColumns), plan.bindings) ||
    !same(await refs(db), plan.refs)
  )
    fail("Legacy data changed while preparing; no cutover.");
}
async function dropStage(db: Connection) {
  await db.query("DROP TABLE IF EXISTS " + quote(BS));
  await db.query("DROP TABLE IF EXISTS " + quote(PS));
  await db.query("DROP TABLE IF EXISTS " + quote(REFS));
  await db.query("DROP TABLE IF EXISTS " + quote(MAP));
}
export async function migrateIds(db: Connection, plan: DynamicIdPlan) {
  let swapped = false,
    created = false,
    tableLocked = false;
  try {
    await assertNoArtifacts(db);
    created = true;
    await db.query(
      "CREATE TABLE " +
        quote(MAP) +
        " (old_id VARCHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,new_id INT NOT NULL UNIQUE) ENGINE=InnoDB",
    );
    await db.query(
      "CREATE TABLE " +
        quote(REFS) +
        " (product_id INT PRIMARY KEY,slug VARCHAR(100) NULL,old_template VARCHAR(80) NOT NULL,new_template VARCHAR(80) NOT NULL) ENGINE=InnoDB",
    );
    await db.query("CREATE TABLE " + quote(PS) + " LIKE " + quote(PAGES));
    await db.query("ALTER TABLE " + quote(PS) + " MODIFY COLUMN id INT NOT NULL AUTO_INCREMENT");
    await db.query("CREATE TABLE " + quote(BS) + " LIKE " + quote(BINDINGS));
    await db.query(
      "ALTER TABLE " +
        quote(BS) +
        " MODIFY COLUMN page_id INT NOT NULL, ADD CONSTRAINT dynamic_page_int_product_fk FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE, ADD CONSTRAINT dynamic_page_int_page_fk FOREIGN KEY(page_id) REFERENCES " +
        quote(PS) +
        "(id) ON DELETE RESTRICT",
    );
    await db.beginTransaction();
    for (const m of plan.mapping)
      await db.execute("INSERT INTO " + quote(MAP) + "(old_id,new_id) VALUES(?,?)", [
        m.oldId,
        m.newId,
      ]);
    const targetRefs = convertedRefs(plan.refs, plan.mapping);
    for (let i = 0; i < plan.refs.length; i++)
      await db.execute(
        "INSERT INTO " +
          quote(REFS) +
          "(product_id,slug,old_template,new_template) VALUES(?,?,?,?)",
        [plan.refs[i].id, plan.refs[i].slug, plan.refs[i].template, targetRefs[i].template],
      );
    const pageOther = plan.pageColumns.filter((c) => c !== "id").map(quote);
    await db.query(
      "INSERT INTO " +
        quote(PS) +
        " (id," +
        pageOther.join(",") +
        ") SELECT m.new_id," +
        pageOther.map((c) => "p." + c).join(",") +
        " FROM " +
        quote(PAGES) +
        " p JOIN " +
        quote(MAP) +
        " m ON m.old_id=p.id ORDER BY m.new_id",
    );
    const bindingOther = plan.bindingColumns.filter((c) => c !== "page_id").map(quote);
    await db.query(
      "INSERT INTO " +
        quote(BS) +
        " (page_id," +
        bindingOther.join(",") +
        ") SELECT m.new_id," +
        bindingOther.map((c) => "b." + c).join(",") +
        " FROM " +
        quote(BINDINGS) +
        " b JOIN " +
        quote(MAP) +
        " m ON m.old_id=b.page_id",
    );
    await db.commit();
    // Restrict the live catalog only during final comparison and cutover.
    await db.query("SET autocommit=0");
    await db.query(
      "LOCK TABLES " +
        [PAGES, BINDINGS, PS, BS, "products"]
          .map((t) => quote(t) + " WRITE")
          .concat([MAP, REFS].map((t) => quote(t) + " READ"))
          .join(","),
    );
    tableLocked = true;
    await validateStage(db, plan);
    // Atomic metadata swap; retain source UUID tables for exact rollback.
    await db.query(
      "RENAME TABLE " +
        quote(BINDINGS) +
        " TO " +
        quote(BB) +
        "," +
        quote(PAGES) +
        " TO " +
        quote(PB) +
        "," +
        quote(PS) +
        " TO " +
        quote(PAGES) +
        "," +
        quote(BS) +
        " TO " +
        quote(BINDINGS),
    );
    swapped = true;
    const [written] = await db.query<ResultSetHeader>(
      "UPDATE products JOIN " +
        quote(REFS) +
        " ON products.id=" +
        quote(REFS) +
        ".product_id AND BINARY products.detail_template=BINARY " +
        quote(REFS) +
        ".old_template SET products.detail_template=" +
        quote(REFS) +
        ".new_template,products.updated_at=products.updated_at",
    );
    if (written.affectedRows !== plan.refs.length)
      fail("Product template reference count mismatch.");
    await verifyMigrated(db);
    await db.commit();
    await db.query("UNLOCK TABLES");
    tableLocked = false;
    await db.query("SET autocommit=1");
  } catch (error) {
    await db.rollback().catch(() => {});
    if (tableLocked) await db.query("UNLOCK TABLES").catch(() => {});
    await db.query("SET autocommit=1").catch(() => {});
    if (created && !swapped) await dropStage(db).catch(() => {});
    if (swapped)
      fail(
        "Table cutover occurred; UUID backups retained. Keep maintenance active and run inspected rollback or restore external backup.",
      );
    throw error;
  }
}
async function readMappings(db: Connection): Promise<MapRow[]> {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT old_id,new_id FROM " + quote(MAP) + " ORDER BY new_id",
  );
  return rows.map((r) => ({ oldId: String(r.old_id), newId: int(r.new_id, "dynamic page") }));
}
async function referenceBackup(db: Connection) {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT product_id,slug,old_template,new_template FROM " + quote(REFS) + " ORDER BY product_id",
  );
  return {
    old: rows.map((r) => ({
      id: int(r.product_id, "product"),
      slug: r.slug === null ? null : String(r.slug),
      template: String(r.old_template),
    })),
    next: rows.map((r) => ({
      id: int(r.product_id, "product"),
      slug: r.slug === null ? null : String(r.slug),
      template: String(r.new_template),
    })),
  };
}
export async function verifyMigrated(db: Connection, allowOldRefs = false) {
  const present = await artifacts(db);
  if (!same(present, [PB, BB, MAP, REFS].sort()))
    fail("Expected exactly the completed migration backups.");
  await validateNumericSchema(db);
  const { pageColumns, bindingColumns } = await oldColumnNames(db, PB, BB);
  const pages = await pageRows(db, PB, pageColumns),
    bindings = await bindingRows(db, BB, bindingColumns),
    mapping = await readMappings(db);
  const referenceRows = await referenceBackup(db),
    currentRefs = await refs(db);
  if (
    mapping.length !== pages.length ||
    !same(mapping.map((m) => m.oldId).sort(), pages.map((p) => p.id).sort()) ||
    !same(referenceRows.next, convertedRefs(referenceRows.old, mapping))
  )
    fail("Migration backup mapping mismatch.");
  if (
    !same(await pageRows(db, PAGES, pageColumns), convertedPages(pages, mapping)) ||
    !same(await bindingRows(db, BINDINGS, bindingColumns), convertedBindings(bindings, mapping))
  )
    fail("Numeric data diverged from UUID backup; do not rollback/finalize automatically.");
  if (
    !same(currentRefs, referenceRows.next) &&
    !(allowOldRefs && same(currentRefs, referenceRows.old))
  )
    fail("Product references diverged from migration backup.");
  // Validate actual foreign-key targets after atomic rename, including cascades.
  const [fk] = await db.execute<RowDataPacket[]>(
    `SELECT k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.DELETE_RULE
 FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r
 ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME
 WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME=? AND k.REFERENCED_TABLE_NAME IS NOT NULL`,
    [BINDINGS],
  );
  const actual = fk
    .map((r) => [
      r.COLUMN_NAME,
      r.REFERENCED_TABLE_NAME,
      r.REFERENCED_COLUMN_NAME,
      r.DELETE_RULE === "NO ACTION" ? "RESTRICT" : r.DELETE_RULE,
    ])
    .sort();
  if (
    !same(
      actual,
      [
        ["page_id", PAGES, "id", "RESTRICT"],
        ["product_id", "products", "id", "CASCADE"],
      ].sort(),
    )
  )
    fail("Numeric foreign key mismatch.");
  return {
    mapping,
    pages: pages.length,
    bindings: bindings.length,
    products: referenceRows.old.length,
  };
}
export async function rollbackIds(db: Connection) {
  await verifyMigrated(db, true);
  await db.beginTransaction();
  try {
    await db.query(
      "UPDATE products p JOIN " +
        quote(REFS) +
        " r ON p.id=r.product_id AND BINARY p.detail_template=BINARY r.new_template SET p.detail_template=r.old_template,p.updated_at=p.updated_at",
    );
    if (!same(await refs(db), (await referenceBackup(db)).old)) fail("Product rollback mismatch.");
    await db.commit();
  } catch (error) {
    await db.rollback();
    throw error;
  }
  // If interrupted between product restore and table swap, the same rollback
  // can resume: verifyMigrated accepts the complete source reference set.
  await db.query(
    "RENAME TABLE " +
      quote(BINDINGS) +
      " TO " +
      quote(BS) +
      "," +
      quote(PAGES) +
      " TO " +
      quote(PS) +
      "," +
      quote(PB) +
      " TO " +
      quote(PAGES) +
      "," +
      quote(BB) +
      " TO " +
      quote(BINDINGS),
  );
  await assertLegacyConstraints(db);
  await dropStage(db);
}
export async function finalizeIds(db: Connection) {
  await verifyMigrated(db);
  // Only after external backup and explicit operator verification. Drop the
  // child before the parent; no live table is dropped.
  await db.query("DROP TABLE " + quote(BB));
  await db.query("DROP TABLE " + quote(PB));
  await db.query("DROP TABLE " + quote(REFS));
  await db.query("DROP TABLE " + quote(MAP));
}

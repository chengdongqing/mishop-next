import { expect, it, vi } from "vite-plus/test";
import mysql, { type ResultSetHeader } from "mysql2/promise";
import { createHash } from "node:crypto";
import { drizzle } from "drizzle-orm/mysql2";
import { baselineStatements } from "@/tests/schema-fixture";
import * as schema from "@/lib/schema";
import { currentUserId } from "@/modules/auth/session";
import {
  readStoredDynamicLibrary,
  readStoredDynamicCatalogPages,
  readStoredDynamicPageSummary,
  readStoredDynamicPage,
  saveStoredDynamicPage,
  bindStoredDynamicPage,
  deleteStoredDynamicPage,
} from "./persistence";
vi.mock("@/modules/storefront/product-revalidation", () => ({
  revalidateProductPresentation: vi.fn(),
}));
import { revalidateProductPresentation } from "@/modules/storefront/product-revalidation";
import { compileDynamicSource } from "../../../../scripts/dynamic-page-editor/compile-source";
import { readDynamicAssets } from "./publication";
import { readProductDynamicTabs } from "@/modules/products/dynamic-tabs-read";
import { readPublicDynamicStory, readPublicStoryModule } from "./public-story";
vi.mock("@/modules/auth/session", () => ({ currentUserId: vi.fn() }));
const url = process.env.TEST_DYNAMIC_PAGE_DATABASE_URL;
it.skipIf(!url)("隔离 MySQL：保存即生效、严格产物校验、权限、共享引用、旧稿迁移", async () => {
  const parsed = new URL(url!);
  if (
    parsed.hostname !== "127.0.0.1" ||
    !parsed.port ||
    parsed.port === "3306" ||
    parsed.pathname !== "/mishop_dynamic_page_fixture"
  )
    throw Error("Disposable dynamic page fixture database required");
  const pool = mysql.createPool({ uri: url!, connectionLimit: 2, multipleStatements: true });
  const previous = globalThis.mishopDatabase;
  globalThis.mishopDatabase = drizzle({ client: pool, schema, mode: "default" });
  const payload = {
    name: "共享页面",
    format: "html" as const,
    source: "<h1>Shared story</h1>",
    customCss: "h1{color:red}",
    tailwind: true,
  };
  const { theme } = await readDynamicAssets();
  const artifact = await compileDynamicSource({ ...payload, theme });
  const data = { ...payload, artifact };
  try {
    await pool.query(
      "CREATE TABLE products(id INT PRIMARY KEY,detail_template VARCHAR(80) NULL,enabled BOOLEAN DEFAULT TRUE, detail_mode VARCHAR(8) DEFAULT 'dynamic') ENGINE=InnoDB",
    );
    await pool.query(
      "CREATE TABLE admin_readers(user_id INT PRIMARY KEY,can_read_catalog BOOLEAN NOT NULL,can_edit_catalog BOOLEAN NOT NULL,can_publish BOOLEAN NOT NULL) ENGINE=InnoDB",
    );
    await pool.query("INSERT INTO products(id) VALUES(42),(43)");
    await pool.query("INSERT INTO admin_readers VALUES(1,1,1,1),(2,1,0,0),(3,1,1,0)");
    vi.mocked(currentUserId).mockResolvedValue(2);
    expect(await saveStoredDynamicPage(undefined, data)).toEqual({ ok: false, error: "forbidden" });
    vi.mocked(currentUserId).mockResolvedValue(3);
    expect(await saveStoredDynamicPage(undefined, data)).toEqual({ ok: false, error: "forbidden" });
    vi.mocked(currentUserId).mockResolvedValue(1);
    expect(await saveStoredDynamicPage(undefined, data)).toEqual({
      ok: false,
      error: "not_configured",
    });
    for (const ddl of baselineStatements("dynamic_product_pages", "dynamic_product_page_bindings"))
      await pool.query(ddl);
    expect(
      await saveStoredDynamicPage(undefined, {
        ...data,
        artifact: { ...artifact, js: "tampered" },
      }),
    ).toEqual({ ok: false, error: "invalid" });
    expect(await readStoredDynamicLibrary()).toMatchObject({ ok: true, data: { items: [] } });
    expect(await saveStoredDynamicPage(42, { ...data, id: 999 })).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(await saveStoredDynamicPage(42, { ...data, id: 999, revision: 1 })).toEqual({
      ok: false,
      error: "conflict",
    });
    const created = await saveStoredDynamicPage(42, data);
    expect(created).toMatchObject({
      ok: true,
      data: { revision: 1, published: true, references: 1 },
    });
    if (!created.ok) throw Error("first insert failed");
    const id = created.data.id;
    expect(id).toBeGreaterThan(0);
    expect((await readPublicDynamicStory(id))?.html).toContain("Shared story");
    expect(await bindStoredDynamicPage(43, id)).toEqual({ ok: true, data: id });
    expect(await deleteStoredDynamicPage(id, 1)).toEqual({ ok: false, error: "referenced" });
    const createdSecond = await saveStoredDynamicPage(undefined, data);
    expect(createdSecond).toMatchObject({ ok: true, data: { published: true } });
    if (!createdSecond.ok) throw Error("second insert failed");
    const second = createdSecond.data.id;
    expect(second).toBeGreaterThan(id);
    // Simulate the existing pre-upgrade saved-only draft without modifying any actual catalog.
    const [oldResult] = await pool.query<ResultSetHeader>(
      "INSERT INTO dynamic_product_pages(draft_name,draft_format,draft_data,updated_by) VALUES(?,?,?,1)",
      [payload.name, payload.format, JSON.stringify({ ...payload, artifact })],
    );
    const old = oldResult.insertId;
    expect(await readStoredDynamicPage(old)).toMatchObject({
      ok: true,
      data: { published: false, revision: 1 },
    });
    expect(await saveStoredDynamicPage(undefined, { ...data, id: old, revision: 1 })).toMatchObject(
      { ok: true, data: { published: true, revision: 2 } },
    );
    await pool.query("UPDATE products SET detail_template=? WHERE id=42", ["dynamic:" + id]);
    await pool.query(
      "INSERT INTO dynamic_product_page_bindings(product_id,slot,label,sort_no,page_id,updated_by) VALUES(42,'overview','Overview',0,?,1),(42,'specs','Specs',1,?,1)",
      [id, second],
    );
    expect(await readProductDynamicTabs(globalThis.mishopDatabase!, 42, "dynamic:" + id)).toEqual([
      { slug: "overview", label: "Overview", pageId: id },
      { slug: "specs", label: "Specs", pageId: second },
    ]);
    expect(await deleteStoredDynamicPage(second, 1)).toEqual({ ok: false, error: "referenced" });
    expect(
      await saveStoredDynamicPage(undefined, { ...data, id: second, name: "Updated", revision: 1 }),
    ).toMatchObject({ ok: true, data: { revision: 2, published: true } });
    expect(revalidateProductPresentation).toHaveBeenCalledTimes(1);
    expect(
      await saveStoredDynamicPage(undefined, { ...data, id: second, name: "Updated", revision: 2 }),
    ).toMatchObject({ ok: true, data: { revision: 3 } });
    expect(revalidateProductPresentation).toHaveBeenCalledTimes(1);
    expect(
      await saveStoredDynamicPage(undefined, {
        ...data,
        id: second,
        name: "Corrupt",
        revision: 3,
        artifact: { ...artifact, css: "invalid" },
      }),
    ).toEqual({ ok: false, error: "invalid" });
    expect(await readStoredDynamicPage(second)).toMatchObject({
      ok: true,
      data: { name: "Updated", revision: 3, published: true },
    });
    expect((await readPublicDynamicStory(second))?.html).toContain("Shared story");
    vi.mocked(currentUserId).mockResolvedValue(3);
    expect(await saveStoredDynamicPage(undefined, { ...data, id: second, revision: 3 })).toEqual({
      ok: false,
      error: "forbidden",
    });
    vi.mocked(currentUserId).mockResolvedValue(1);
    const tsxPayload = {
      ...payload,
      name: "Module fixture",
      format: "tsx" as const,
      source: "export default function Story(){return <h1>Module fixture</h1>}",
    };
    const tsxArtifact = {
      ...(await compileDynamicSource({ ...tsxPayload, theme })),
      html: "<h1>Module fixture</h1>",
    };
    const executable = await saveStoredDynamicPage(undefined, {
      ...tsxPayload,
      artifact: tsxArtifact,
    });
    if (!executable.ok) throw Error("module resource insert failed");
    const execId = executable.data.id;
    const digest = createHash("sha256").update(tsxArtifact.js).digest("hex");
    expect(await readPublicStoryModule(execId, digest)).toBeNull();
    await bindStoredDynamicPage(43, execId);
    expect(await readPublicStoryModule(execId, digest)).toBeNull(); // draft binding is not public
    await pool.query(
      "INSERT INTO dynamic_product_page_bindings(product_id,slot,label,sort_no,page_id,updated_by) VALUES(42,'imaging','Imaging',2,?,1)",
      [execId],
    );
    expect(await readPublicStoryModule(execId, digest)).toContain(
      "export default function createStory",
    );
    expect(await readPublicStoryModule(execId, "a".repeat(64))).toBeNull();
    expect((await readPublicDynamicStory(execId))?.moduleUrl).toBe(
      "/api/public/dynamic-story/" + execId + "/" + digest,
    );
    await pool.query("DELETE FROM products WHERE id=42 OR id=43");
    expect(await deleteStoredDynamicPage(second, 3)).toEqual({ ok: true, data: second });
    const synthetic: [number, string, string | null][] = [];
    for (let i = 0; i < 60; i++) {
      const name = "Fixture Page " + String(i).padStart(2, "0"),
        published = i === 59 ? null : "{}";
      const [result] = await pool.query<ResultSetHeader>(
        "INSERT INTO dynamic_product_pages(draft_name,draft_format,draft_data,published_data,updated_by) VALUES (?,'html','{}',?,1)",
        [name, published],
      );
      synthetic.push([result.insertId, name, published]);
    }
    const first = await readStoredDynamicCatalogPages({
      page: 1,
      pageSize: 12,
      search: "Fixture Page",
    });
    const secondPage = await readStoredDynamicCatalogPages({
      page: 2,
      pageSize: 12,
      search: "Fixture Page",
    });
    expect(first).toMatchObject({ ok: true, data: { page: 1, total: 60, pageSize: 12 } });
    expect(secondPage).toMatchObject({ ok: true, data: { page: 2, total: 60, pageSize: 12 } });
    if (!first.ok || !secondPage.ok) throw Error("page reads failed");
    expect(first.data.items).toHaveLength(12);
    const selector = await readStoredDynamicCatalogPages(
      { page: 1, pageSize: 10, search: "Fixture Page" },
      true,
    );
    expect(selector).toMatchObject({ ok: true, data: { total: 59, page: 1, pageSize: 10 } });
    if (!selector.ok) throw Error("selector query failed");
    expect(selector.data.items).toHaveLength(10);
    const fuzzySelector = await readStoredDynamicCatalogPages(
      { page: 1, pageSize: 10, search: "Fixture Page 5" },
      true,
    );
    expect(fuzzySelector).toMatchObject({ ok: true, data: { total: 9, page: 1, pageSize: 10 } });
    if (!fuzzySelector.ok) throw Error("selector query failed");
    expect(fuzzySelector.data.items).toHaveLength(9);
    const outside = synthetic.find(
      ([id, , published]) => published && !selector.data.items.some((item) => item.id === id),
    )!;
    expect(await readStoredDynamicPageSummary(outside[0]!)).toMatchObject({
      ok: true,
      data: { id: outside[0] },
    });
    expect(
      await readStoredDynamicCatalogPages({ page: 1, pageSize: 10, search: outside[1] }, true),
    ).toMatchObject({ ok: true, data: { total: 1, items: [{ id: outside[0] }] } });
    const initial = await readStoredDynamicLibrary();
    expect(initial.ok && initial.data.items.length).toBe(10);

    expect(secondPage.data.items).toHaveLength(12);
    expect(new Set([...first.data.items, ...secondPage.data.items].map((row) => row.id)).size).toBe(
      24,
    );
    expect(
      await readStoredDynamicCatalogPages({ page: 99, pageSize: 12, search: "Fixture Page" }, true),
    ).toMatchObject({ ok: true, data: { page: 5, total: 59 } });
    expect(
      await readStoredDynamicCatalogPages(
        { page: 1, pageSize: 12, search: "Fixture Page 59" },
        true,
      ),
    ).toMatchObject({ ok: true, data: { total: 0, items: [] } });
    expect(await readStoredDynamicPageSummary(synthetic[59][0]!)).toMatchObject({
      ok: true,
      data: { name: "Fixture Page 59", published: false },
    });
    vi.mocked(currentUserId).mockResolvedValue(2);
    expect(await readStoredDynamicCatalogPages()).toEqual({ ok: false, error: "forbidden" });
  } finally {
    globalThis.mishopDatabase = previous;
    await pool.end();
  }
});

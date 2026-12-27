import { expect, it, vi } from "vite-plus/test";
import type { Pool } from "mysql2/promise";
import { writeCustomizationDeletion } from "./product-binding-delete";

vi.mock("server-only", () => ({}));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
vi.mock("@/modules/auth/session", () => ({ currentUserId: vi.fn() }));

type Guard =
  | "permission"
  | "published"
  | "stale"
  | "active-order"
  | "native-production"
  | "legacy-production"
  | "legacy-missing"
  | "legacy-error"
  | "native-missing";
function fixture(block?: Guard) {
  const beginTransaction = vi.fn(),
    commit = vi.fn(),
    rollback = vi.fn(),
    release = vi.fn();
  const execute = vi.fn(async (sql: string) => {
    if (sql.includes("FROM customization_meta")) return [[{ next_id: 1 }]];
    if (sql.includes("FROM admin_readers"))
      return [block === "permission" ? [] : [{ user_id: 42 }]];
    if (sql.startsWith("SELECT id FROM products")) return [[{ id: 15 }]];
    if (sql.startsWith("SELECT revision,published_revision"))
      return [
        [
          {
            revision: block === "stale" ? 2 : 3,
            published_revision: block === "published" ? 3 : null,
          },
        ],
      ];
    if (sql.includes("FROM order_items i LEFT JOIN orders"))
      return [block === "active-order" ? [{ id: 90 }] : []];
    if (sql.includes("FROM native_print_jobs")) {
      if (block === "native-missing")
        throw Object.assign(Error("missing native table"), { code: "ER_NO_SUCH_TABLE" });
      return [block === "native-production" ? [{ event_id: "job" }] : []];
    }
    if (sql.includes("FROM pod_order_outbox")) {
      if (block === "legacy-missing")
        throw Object.assign(Error("missing optional legacy table"), { code: "ER_NO_SUCH_TABLE" });
      if (block === "legacy-error")
        throw Object.assign(Error("access denied"), { code: "ER_TABLEACCESS_DENIED_ERROR" });
      return [block === "legacy-production" ? [{ event_id: "job" }] : []];
    }
    if (sql.startsWith("DELETE FROM product_customization_configs")) return [{ affectedRows: 1 }];
    throw Error("Unexpected query " + sql);
  });
  const pool = {
    getConnection: async () => ({ beginTransaction, commit, rollback, release, execute }),
  } as unknown as Pool;
  return { pool, execute, commit, rollback, release };
}
it("deletes only the explicitly confirmed unpublished configuration, checks unfinished order/production and leaves completed snapshots and product/design records untouched", async () => {
  const f = fixture();
  await writeCustomizationDeletion(f.pool, 42, 15, 3);
  const queries = f.execute.mock.calls.map(([sql]) => sql);
  expect(queries[0]).toContain("customization_meta WHERE id=1 FOR UPDATE");
  expect(queries[2]).toContain("products WHERE id=? FOR UPDATE");
  expect(queries[3]).toContain("product_customization_configs WHERE product_id=? FOR UPDATE");
  expect(queries[4]).toContain("o.status NOT IN ('completed','canceled','refunded')");
  expect(queries.slice(5, 7).join(" ")).toContain("outputs_reported");
  expect(queries.filter((sql) => /^(DELETE|UPDATE|INSERT)/.test(sql))).toEqual([
    "DELETE FROM product_customization_configs WHERE product_id=? AND revision=? AND published_revision IS NULL",
  ]);
  expect(f.commit).toHaveBeenCalledOnce();
  expect(f.release).toHaveBeenCalledOnce();
  expect(f.rollback).not.toHaveBeenCalled();
});
it.each<Guard>([
  "permission",
  "published",
  "stale",
  "active-order",
  "native-production",
  "legacy-production",
  "legacy-error",
  "native-missing",
])("rejects %s, leaves configuration untouched and releases lock", async (block) => {
  const f = fixture(block);
  await expect(writeCustomizationDeletion(f.pool, 42, 15, 3)).rejects.toThrow();
  expect(f.execute.mock.calls.some(([sql]) => sql.startsWith("DELETE"))).toBe(false);
  expect(f.commit).not.toHaveBeenCalled();
  expect(f.rollback).toHaveBeenCalledOnce();
  expect(f.release).toHaveBeenCalledOnce();
});

it("does not falsely report the native database uninitialized when the retired optional legacy outbox is absent", async () => {
  const f = fixture("legacy-missing");
  await writeCustomizationDeletion(f.pool, 42, 15, 3);
  expect(f.commit).toHaveBeenCalledOnce();
  expect(
    f.execute.mock.calls.some(([sql]) =>
      sql.startsWith("DELETE FROM product_customization_configs"),
    ),
  ).toBe(true);
});

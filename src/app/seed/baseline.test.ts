import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vite-plus/test";
import { baselineStatements } from "@/tests/schema-fixture";
import {
  adminReaders,
  layoutHeaderNavs,
  layoutHeroCategories,
  layoutBricks,
  layoutBrickTabs,
  productLabels,
} from "@/lib/schema";
import { permissionFields } from "@/modules/admin/permission-fields";

it("uses one complete fresh baseline including refresh protection, appearance, RBAC and ordering fields", () => {
  const dir = new URL("../../../migrations/", import.meta.url);
  expect(readdirSync(dir).filter((file) => file.endsWith(".sql"))).toEqual(["000-base-schema.sql"]);
  const sql = readFileSync(new URL("000-base-schema.sql", dir), "utf8");
  expect(sql).not.toMatch(/^ALTER TABLE|^UPDATE admin_readers|^UPDATE admin_roles/m);
  const [refresh, appearance] = baselineStatements(
    "mobile_refresh_tokens",
    "storefront_appearance_settings",
  );
  expect(refresh).toContain("mobile_refresh_session_fk");
  expect(refresh).toContain("REFERENCES auth_sessions(id) ON DELETE CASCADE");
  expect(refresh).toContain("PRIMARY KEY");
  expect(appearance).toContain("artwork_engine ENUM('canvas','svg') NOT NULL DEFAULT 'canvas'");
  expect(appearance).toContain("enum".toUpperCase());
  const [grants] = baselineStatements("admin_readers");
  for (const field of Object.values(permissionFields)) {
    expect(grants).toContain("`" + field.name + "`");
  }
  expect(grants).toContain(
    "`" + adminReaders.canReadDiagnostics.name + "` tinyint(1) NOT NULL DEFAULT '0'",
  );
  for (const [name, table] of [
    ["layout_header_navs", layoutHeaderNavs],
    ["layout_hero_categories", layoutHeroCategories],
    ["layout_bricks", layoutBricks],
    ["layout_brick_tabs", layoutBrickTabs],
    ["product_labels", productLabels],
  ] as const)
    expect(baselineStatements(name)[0]).toContain(
      "`" + table.sortNo.name + "` int NOT NULL DEFAULT '0'",
    );
  const tables = [...sql.matchAll(/CREATE TABLE `([^`]+)`/g)].map((match) => match[1]);
  expect(new Set(tables).size).toBe(tables.length);
  expect(tables).toContain("storefront_seo_settings");
  expect(tables.length).toBe(71);
  expect(sql).toContain("SET FOREIGN_KEY_CHECKS = @mishop_previous_fk_checks");
});

it("includes the final numeric dynamic page resource and localized multiple-tab bindings in a fresh baseline", () => {
  const [pages, bindings] = baselineStatements(
    "dynamic_product_pages",
    "dynamic_product_page_bindings",
  );
  expect(pages).toContain("`id` int NOT NULL AUTO_INCREMENT");
  expect(pages).toContain("`draft_data` json NOT NULL");
  expect(pages).toContain("`published_data` json DEFAULT NULL");
  expect(pages).toContain("PRIMARY KEY (`id`)");
  expect(pages).toContain("KEY `dynamic_product_pages_updated_idx` (`updated_at`)");
  expect(pages).toContain("KEY `dynamic_product_pages_name_idx` (`draft_name`)");
  expect(bindings).toContain("`page_id` int NOT NULL");
  expect(bindings).toContain("`slot` varchar(64) NOT NULL DEFAULT '__draft'");
  expect(bindings).toContain("`label` varchar(50) NOT NULL DEFAULT ''");
  expect(bindings).toContain("`translations` json DEFAULT NULL");
  expect(bindings).toContain("`sort_no` int NOT NULL DEFAULT '0'");
  expect(bindings).toContain("PRIMARY KEY (`product_id`,`slot`)");
  expect(bindings).toContain("KEY `dynamic_product_page_bindings_page_idx` (`page_id`)");
  expect(bindings).toContain("REFERENCES `products` (`id`) ON DELETE CASCADE");
  expect(bindings).toContain("REFERENCES `dynamic_product_pages` (`id`) ON DELETE RESTRICT");
});

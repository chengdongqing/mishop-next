import { expect, it } from "vite-plus/test";
import { domain, domainCollections } from "./domain";
import { createSeed } from "./seed";

it("retired design categories are ignored without changing designs or actual resource categories", () => {
  const state = createSeed();
  const original = state.records.custom_template[0];
  original.category_id = 999;
  original.categoryId = 999;
  state.records.custom_category = [{ id: 999, name: "Retired" }];
  const resources = structuredClone(state.records.custom_cli_part_category);
  const design = domain(state, "custom_template", "read", { id: original.id }, true);
  expect(design).not.toHaveProperty("category_id");
  expect(design).not.toHaveProperty("categoryId");
  expect(design).toHaveProperty("templates");
  expect(original.category_id).toBe(999);
  const list = domain(state, "custom_template", "getList", {}, true);
  expect(list).toHaveProperty("rows.0");
  expect(list).not.toHaveProperty("rows.0.category_id");
  const copy = domain(state, "custom_template", "clone", { id: original.id }, true);
  expect(copy).not.toHaveProperty("category_id");
  expect(copy).toHaveProperty("templates", original.templates);
  domain(state, "custom_template", "update", { id: original.id, name: "Updated" }, true);
  expect(original).not.toHaveProperty("category_id");
  expect(state.records.custom_cli_part_category).toEqual(resources);
  expect(domainCollections("custom_template")).not.toContain("custom_category");
  expect(domainCollections("custom_template")).toContain("custom_cli_part_category");
});

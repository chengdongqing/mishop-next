import { createHash } from "node:crypto";
import type { Connection, RowDataPacket } from "mysql2/promise";
import { validateLocalizedContentTranslations } from "@/i18n/localized-content";

const localeSet = new Set(["zh-TW", "en", "ar"]);
type JsonObject = Record<string, unknown>;
type TranslationTree = Record<string, unknown>;
const fieldLimits: Record<string, number> = {
  name: 500,
  description: 20_000,
  title: 500,
  label: 200,
};
const operatorFields = {
  product_categories: ["name"],
  product_labels: ["name"],
  layout_header_navs: ["name"],
  layout_hero_categories: ["name"],
  layout_bricks: ["name"],
  layout_brick_tabs: ["name"],
  layout_quick_links: ["title"],
  videos: ["title", "description"],
  flash_sale_sessions: ["title"],
} as const;
type OperatorTable = keyof typeof operatorFields;
type Table = OperatorTable | "products" | "product_skus" | "dynamic_product_page_bindings";
type Key = { id: number } | { productId: number; slot: string };
type Row = {
  table: Table;
  key: Key;
  source: JsonObject;
  translations: TranslationTree;
  attributeTranslations?: TranslationTree;
  staticGroups?: { name: string; translations: TranslationTree }[];
  productId?: number;
};
type SkuEvidence = { id: number; productId: number; attributes: unknown };
export type Manifest = { rows: Row[]; skuEvidence: Map<number, SkuEvidence[]> };
export type BackfillPlanEntry = { table: Table; key: Key; values: Record<string, unknown> };
export type BackfillPlan = {
  entries: BackfillPlanEntry[];
  examined: number;
  digest: string;
  affected: Record<string, number>;
  productIds: number[];
};
function fail(message: string): never {
  throw new Error(message);
}
function own(value: object, key: string) {
  return Object.hasOwn(value, key);
}
function object(value: unknown, label: string): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("Malformed " + label);
  const out = value as JsonObject;
  for (const key of Object.keys(out))
    if (["__proto__", "constructor", "prototype"].includes(key) || key.length > 500)
      fail("Unsafe key in " + label);
  return out;
}
function keys(
  value: JsonObject,
  expected: readonly string[],
  label: string,
  optional: readonly string[] = [],
) {
  if (
    expected.some((field) => !own(value, field)) ||
    Object.keys(value).some((field) => !expected.includes(field) && !optional.includes(field))
  )
    fail("Unexpected or missing field in " + label);
}
function positive(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1)
    fail("Invalid ID in " + label);
  return value;
}
function string(value: unknown, label: string, max = 20_000): string {
  if (typeof value !== "string" || !value.trim() || value.length > max || /\0/.test(value))
    fail("Invalid text in " + label);
  return value;
}
function array(value: unknown, label: string, cap = 1000): unknown[] {
  if (!Array.isArray(value) || value.length > cap) fail("Malformed " + label);
  return value;
}
function parseJson(value: unknown): unknown {
  return typeof value === "string" ? JSON.parse(value) : value;
}
function canonical(value: unknown): string {
  if (value == null || typeof value !== "object") return JSON.stringify(value) ?? "undefined";
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  const obj = value as JsonObject;
  return (
    "{" +
    Object.keys(obj)
      .sort()
      .map((key) => JSON.stringify(key) + ":" + canonical(obj[key]))
      .join(",") +
    "}"
  );
}
function same(a: unknown, b: unknown) {
  return canonical(a) === canonical(b);
}

function sourceFields(input: unknown, fields: readonly string[], label: string): JsonObject {
  const out = object(input, label);
  keys(out, fields, label);
  for (const field of fields) {
    if (out[field] === null && field === "description") continue;
    string(out[field], label + "." + field, fieldLimits[field]);
  }
  return out;
}
function translations(
  input: unknown,
  source: JsonObject,
  fields: readonly string[],
  label: string,
) {
  const value = object(input, label);
  const output: TranslationTree = {};
  for (const [locale, data] of Object.entries(value)) {
    if (!localeSet.has(locale) && locale !== "zh-CN") fail("Unexpected locale in " + label);
    const row = object(data, label);
    for (const [field, text] of Object.entries(row)) {
      if (!fields.includes(field) || source[field] === null || source[field] === undefined)
        fail("Unexpected translation field in " + label);
      string(text, label + "." + field, fieldLimits[field]);
      if (locale === "zh-CN" && text !== source[field])
        fail("Default-language text differs in " + label);
    }
    if (locale !== "zh-CN" && Object.keys(row).length) output[locale] = { ...row };
  }
  const validated = validateLocalizedContentTranslations(output, fields, fieldLimits);
  if (!validated.ok) fail("Invalid translated content in " + label);
  return validated.value;
}
function attributes(input: unknown, label: string) {
  return array(input, label, 100).map((item) => {
    const entry = object(item, label);
    keys(entry, ["name", "value"], label);
    return { name: string(entry.name, label, 500), value: string(entry.value, label, 500) };
  });
}
function attributeDictionary(
  input: unknown,
  evidence: SkuEvidence[],
  label: string,
): TranslationTree {
  const value = object(input, label);
  const axes = new Map<string, Set<string>>();
  for (const sku of evidence)
    for (const pair of attributes(sku.attributes, label)) {
      const values = axes.get(pair.name) ?? new Set<string>();
      values.add(pair.value);
      axes.set(pair.name, values);
    }
  const output: TranslationTree = {};
  for (const [locale, rawLocale] of Object.entries(value)) {
    if (!localeSet.has(locale)) fail("Unexpected attribute locale in " + label);
    const cleaned: JsonObject = {};
    for (const [axis, rawAxis] of Object.entries(object(rawLocale, label))) {
      const known = axes.get(axis);
      if (!known) fail("Unknown canonical attribute axis in " + label);
      const axisData = object(rawAxis, label);
      keys(axisData, [], label, ["name", "values"]);
      const out: JsonObject = {};
      if (axisData.name !== undefined) out.name = string(axisData.name, label, 500);
      if (axisData.values !== undefined) {
        const values: JsonObject = {};
        for (const [key, text] of Object.entries(object(axisData.values, label))) {
          if (!known.has(key)) fail("Unknown canonical attribute value in " + label);
          values[key] = string(text, label, 500);
        }
        if (Object.keys(values).length) out.values = values;
      }
      if (Object.keys(out).length) cleaned[axis] = out;
    }
    if (Object.keys(cleaned).length) output[locale] = cleaned;
  }
  return output;
}
export function parseManifest(operator: unknown, catalog: unknown): Manifest {
  const rows: Row[] = [];
  for (const raw of array(operator, "operator list")) {
    const row = object(raw, "operator row");
    keys(row, ["table", "id", "source", "translations"], "operator row");
    if (typeof row.table !== "string" || !own(operatorFields, row.table))
      fail("Unapproved operator table");
    const table = row.table as OperatorTable,
      id = positive(row.id, "operator row"),
      label = table + ":" + id;
    const source = sourceFields(row.source, operatorFields[table], label);
    rows.push({
      table,
      key: { id },
      source,
      translations: translations(row.translations, source, operatorFields[table], label),
    });
  }
  const root = object(catalog, "catalog list");
  keys(root, ["products", "skus", "dynamicTabs"], "catalog list");
  const skuEvidence = new Map<number, SkuEvidence[]>();
  for (const raw of array(root.skus, "SKU list")) {
    const row = object(raw, "SKU row");
    keys(row, ["id", "productId", "source", "translations"], "SKU row");
    const id = positive(row.id, "SKU"),
      productId = positive(row.productId, "SKU product"),
      label = "product_skus:" + id;
    const src = object(row.source, label);
    keys(src, ["name", "attributes"], label);
    const source = {
      name: string(src.name, label, 500),
      attributes: attributes(src.attributes, label),
    };
    const evidence = skuEvidence.get(productId) ?? [];
    evidence.push({ id, productId, attributes: source.attributes });
    skuEvidence.set(productId, evidence);
    rows.push({
      table: "product_skus",
      key: { id },
      productId,
      source,
      translations: translations(row.translations, source, ["name"], label),
    });
  }
  const productIds = new Set<number>();
  for (const raw of array(root.products, "product list")) {
    const row = object(raw, "product row");
    keys(
      row,
      ["id", "source", "translations", "attributeTranslations", "staticGroupTranslations"],
      "product row",
    );
    const id = positive(row.id, "product"),
      label = "products:" + id;
    productIds.add(id);
    const src = object(row.source, label);
    keys(src, ["name", "description", "staticDetails"], label);
    const source = {
      ...sourceFields(
        { name: src.name, description: src.description },
        ["name", "description"],
        label,
      ),
      staticDetails: array(src.staticDetails, label, 500).map((v) => string(v, label, 500)),
    };
    if (new Set(source.staticDetails).size !== source.staticDetails.length)
      fail("Ambiguous static group in " + label);
    const groups = array(row.staticGroupTranslations, label, 500).map((rawGroup) => {
      const group = object(rawGroup, label);
      keys(group, ["name", "translations"], label);
      const name = string(group.name, label, 500);
      if (!source.staticDetails.includes(name)) fail("Unknown static group in " + label);
      return { name, translations: translations(group.translations, { name }, ["name"], label) };
    });
    if (new Set(groups.map((g) => g.name)).size !== groups.length)
      fail("Duplicate static group in " + label);
    rows.push({
      table: "products",
      key: { id },
      source,
      translations: translations(row.translations, source, ["name", "description"], label),
      attributeTranslations: attributeDictionary(
        row.attributeTranslations,
        skuEvidence.get(id) ?? [],
        label,
      ),
      staticGroups: groups,
    });
  }
  for (const raw of array(root.dynamicTabs, "dynamic tab list")) {
    const row = object(raw, "dynamic tab");
    keys(row, ["productId", "slot", "source", "translations"], "dynamic tab");
    const productId = positive(row.productId, "dynamic product"),
      slot = string(row.slot, "slot", 64);
    if (!/^[a-zA-Z0-9_-]+$/.test(slot) || slot === "__draft") fail("Unapproved dynamic slot");
    const label = "dynamic_product_page_bindings:" + productId + ":" + slot;
    const source = sourceFields(row.source, ["label"], label);
    if (!productIds.has(productId)) fail("Missing product source for " + label);
    rows.push({
      table: "dynamic_product_page_bindings",
      key: { productId, slot },
      source,
      translations: translations(row.translations, source, ["label"], label),
      productId,
    });
  }
  if ([...skuEvidence.keys()].some((id) => !productIds.has(id)))
    fail("SKU evidence lacks product source");
  if (rows.length > 1000) fail("Manifest exceeds bounded catalog limit");
  const identity = new Set<string>();
  for (const row of rows) {
    const key = row.table + ":" + canonical(row.key);
    if (identity.has(key)) fail("Duplicate input identity");
    identity.add(key);
  }
  return { rows, skuEvidence };
}
/** Missing fields only. An existing string, explicit empty/null, or operator
 * edit is never replaced. Unexpected non-object branches fail closed. */
export function fillMissing(
  existing: unknown,
  incoming: TranslationTree,
  label = "translation",
): TranslationTree {
  const current = existing == null ? {} : object(existing, label);
  const merged: TranslationTree = { ...current };
  for (const [key, value] of Object.entries(incoming)) {
    if (!own(current, key)) merged[key] = value;
    else if (value && typeof value === "object" && !Array.isArray(value) && current[key] !== null)
      merged[key] = fillMissing(object(current[key], label), object(value, label), label);
  }
  return merged;
}
function selection(row: Row) {
  const where =
    "id" in row.key
      ? { clause: "`id`=?", args: [row.key.id] }
      : { clause: "product_id=? AND slot=?", args: [row.key.productId, row.key.slot] };
  const fields =
    row.table === "products"
      ? ["name", "description", "static_details", "attribute_translations", "translations"]
      : row.table === "product_skus"
        ? ["name", "product_id", "attributes", "translations"]
        : row.table === "dynamic_product_page_bindings"
          ? ["label", "translations"]
          : [...operatorFields[row.table], "translations"];
  return { where, fields };
}
export async function planBackfill(
  connection: Connection,
  manifest: Manifest,
  lock: boolean,
): Promise<BackfillPlan> {
  const entries: BackfillPlanEntry[] = [],
    affected: Record<string, number> = {},
    productIds = new Set<number>();
  // Validate the full canonical SKU roster for every product with attribute
  // dictionary updates. Verify both IDs and canonical attributes, not names alone.
  for (const row of manifest.rows.filter(
    (row) => row.table === "products" && Object.keys(row.attributeTranslations ?? {}).length,
  )) {
    const id = (row.key as { id: number }).id;
    const [skus] = await connection.execute<RowDataPacket[]>(
      "SELECT id,product_id,attributes FROM product_skus WHERE product_id=? ORDER BY id" +
        (lock ? " FOR UPDATE" : ""),
      [id],
    );
    const actual = skus.map((sku) => ({
      id: Number(sku.id),
      productId: Number(sku.product_id),
      attributes: parseJson(sku.attributes),
    }));
    const expected = [...(manifest.skuEvidence.get(id) ?? [])].sort((a, b) => a.id - b.id);
    if (!same(actual, expected)) fail("Canonical SKU roster changed: products:" + id);
  }
  for (const row of manifest.rows) {
    const { where, fields } = selection(row);
    const label = row.table + ":" + canonical(row.key);
    const [found] = await connection.execute<RowDataPacket[]>(
      "SELECT " +
        fields.map((field) => "`" + field + "`").join(",") +
        " FROM `" +
        row.table +
        "` WHERE " +
        where.clause +
        (lock ? " FOR UPDATE" : ""),
      where.args,
    );
    if (found.length !== 1) fail("Missing or ambiguous source row: " + label);
    const db = found[0];
    const checkedFields = fields.filter(
      (f) =>
        ![
          "translations",
          "attribute_translations",
          "static_details",
          "product_id",
          "attributes",
        ].includes(f),
    );
    for (const field of checkedFields)
      if (db[field] !== row.source[field]) fail("Source changed: " + label + " field " + field);
    if (
      row.table === "product_skus" &&
      (Number(db.product_id) !== row.productId ||
        !same(parseJson(db.attributes), row.source.attributes))
    )
      fail("SKU source changed: " + label);
    const values: Record<string, unknown> = {};
    const existing = parseJson(db.translations);
    if (!validateLocalizedContentTranslations(existing, checkedFields).ok)
      fail("Existing translations malformed: " + label);
    const next = fillMissing(existing, row.translations, label);
    if (!same(existing ?? {}, next)) values.translations = next;
    if (row.table === "products") {
      const details = parseJson(db.static_details) ?? [];
      const groups = array(details, label, 500).map((group) => object(group, label));
      if (
        !same(
          groups.map((group) => group.name),
          row.source.staticDetails,
        )
      )
        fail("Static detail group source changed: " + label);
      const byName = new Map(
        (row.staticGroups ?? []).map((group) => [group.name, group.translations]),
      );
      const localized = groups.map((group) => {
        const incoming = byName.get(String(group.name));
        if (!incoming) return group;
        const current = group.translations;
        if (!validateLocalizedContentTranslations(current, ["name"]).ok)
          fail("Existing static translation malformed: " + label);
        const filled = fillMissing(current, incoming, label);
        return same(current ?? {}, filled) ? group : { ...group, translations: filled };
      });
      if (!same(groups, localized)) values.static_details = localized;
      const current = parseJson(db.attribute_translations);
      const filled = fillMissing(current, row.attributeTranslations ?? {}, label);
      if (!same(current ?? {}, filled)) values.attribute_translations = filled;
    }
    if (Object.keys(values).length) {
      entries.push({ table: row.table, key: row.key, values });
      affected[row.table] = (affected[row.table] ?? 0) + 1;
      if (row.table === "products" && "id" in row.key) productIds.add(row.key.id);
      if (row.productId) productIds.add(row.productId);
    }
  }
  return {
    entries,
    examined: manifest.rows.length,
    digest: createHash("sha256").update(canonical(entries)).digest("hex"),
    affected,
    productIds: [...productIds].sort((a, b) => a - b),
  };
}
export async function applyPlan(connection: Connection, plan: BackfillPlan) {
  for (const entry of plan.entries) {
    // Table and column names are trusted code/plan constants; values are bound.
    const allowed =
      entry.table === "products"
        ? ["translations", "attribute_translations", "static_details"]
        : ["translations"];
    const columns = Object.keys(entry.values);
    if (
      columns.some((column) => !allowed.includes(column)) ||
      (entry.table !== "products" &&
        entry.table !== "product_skus" &&
        entry.table !== "dynamic_product_page_bindings" &&
        !own(operatorFields, entry.table))
    )
      fail("Internal plan rejected");
    const where =
      "id" in entry.key
        ? { clause: "id=?", args: [entry.key.id] }
        : { clause: "product_id=? AND slot=?", args: [entry.key.productId, entry.key.slot] };
    const [result] = await connection.execute<import("mysql2/promise").ResultSetHeader>(
      "UPDATE `" +
        entry.table +
        "` SET " +
        columns.map((column) => "`" + column + "`=?").join(",") +
        " WHERE " +
        where.clause,
      [...columns.map((column) => JSON.stringify(entry.values[column])), ...where.args],
    );
    if (result.affectedRows !== 1) fail("Unexpected affected rows: " + entry.table);
  }
}

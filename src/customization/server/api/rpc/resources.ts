import "server-only";
import type {
  ResourceRecord,
  CategoryInput,
  CategoryListInput,
  ResourceRelationInput,
  RelationListInput,
  FontInput,
  PlanImageInput,
  PlanImageListInput,
} from "@pod/contracts/api/resources";
import type { Row } from "@pod/server/seed";
import { runDomain } from "@pod/server/api/operations";
import type { ListInput } from "@pod/contracts/api/v1";
import {
  assetUrl,
  enumValue,
  integer,
  invalid,
  jsonObject,
  keys,
  list,
  object,
  string,
  type InputRecord,
} from "@pod/server/api/validation";
import { config, listFromBusiness, normalSorts, numbers, row, rows, summary } from "./shared";

type CategoryTable =
  | "custom_cli_part_category"
  | "custom_color_category"
  | "custom_multicolor_category"
  | "custom_font_category"
  | "custom_material_category"
  | "custom_additional_options"
  | "custom_additional_products"
  | "custom_map_styles";
const displayTypes = ["1", "2", "3"] as const;
const resourceTypes = [
  "image",
  "color",
  "multicolor",
  "font",
  "addition",
  "product",
  "map",
] as const;
const record = (r: Row): ResourceRecord => {
  const { id: _unusedId, name: _unusedName, ...details } = r;
  return { ...summary(r), formatVersion: 1, details: config(details) };
};
const id = (value: unknown) => integer(value, "id");
const optionalAsset = (value: unknown, field: string) =>
  value === "" ? "" : assetUrl(value, field);
const toggleValues: readonly unknown[] = [true, false, "true", "false", "0", "1", 0, 1];
const categoryInput = (table: CategoryTable, value: unknown, create: boolean) => {
  const b = object(value);
  keys(b, [
    "name",
    "parentId",
    "displayType",
    "thumbnailUrl",
    "thumbnail",
    "childrenDisplayType",
    "settings",
  ]);
  const result: InputRecord = {};
  if (create || b.name !== undefined) result.name = string(b.name, "name");
  if (b.parentId !== undefined)
    result.pid = b.parentId === null ? 0 : integer(b.parentId, "parentId", 0);
  if (b.displayType !== undefined)
    result.type = enumValue(b.displayType, "displayType", displayTypes);
  if (b.childrenDisplayType !== undefined)
    result.children_type = enumValue(b.childrenDisplayType, "childrenDisplayType", displayTypes);
  if (b.thumbnail !== undefined) result.thumb_image = optionalAsset(b.thumbnail, "thumbnail");
  if (b.thumbnailUrl !== undefined)
    result.thumb_image_url = optionalAsset(b.thumbnailUrl, "thumbnailUrl");
  if (b.settings !== undefined) {
    const s = object(b.settings, "settings");
    keys(s, ["placeholder", "showThumbnails", "switch"], "settings");
    if (s.placeholder !== undefined) string(s.placeholder, "settings.placeholder", 200, true);
    const allowOriginalHover =
      table === "custom_cli_part_category" ||
      table === "custom_additional_products" ||
      table === "custom_map_styles";
    for (const key of ["showThumbnails", "switch"]) {
      const setting = s[key];
      if (setting === undefined || toggleValues.includes(setting)) continue;
      // Only categories with a three-state hover control support showing the original asset.
      if (key === "switch" && allowOriginalHover && (setting === "2" || setting === 2)) continue;
      invalid("settings." + key, "无效选项");
    }
    result.json = jsonObject(s, "settings");
  }
  return result;
};

/** Private fixed-table resource operations; never expose table names to callers. */
export function categoryOperations(table: CategoryTable) {
  return {
    list: (filters: CategoryListInput) =>
      listFromBusiness(
        table,
        filters,
        {
          sorts: normalSorts,
          filters: {
            parentId: (v) => ({ pid: integer(v, "parentId", 0) }),
          },
        },
        record,
      ),
    create: async (input: CategoryInput) =>
      record(row(await runDomain(table, "create", categoryInput(table, input, true), true))),
    get: async (resourceId: number) =>
      record(row(await runDomain(table, "read", { id: id(resourceId) }, true))),
    update: async (resourceId: number, input: CategoryInput) =>
      record(
        row(
          await runDomain(
            table,
            "update",
            {
              ...categoryInput(table, input, false),
              id: id(resourceId),
            },
            true,
          ),
        ),
      ),
    remove: async (resourceId: number) => ({
      deleted: (await runDomain(table, "delete", { id: id(resourceId) }, true)) === true,
    }),
    clone: async (resourceId: number) =>
      record(row(await runDomain(table, "clone", { id: id(resourceId) }, true))),
  };
}
export const listClipartTree = async () => ({
  items: rows(await runDomain("custom_cli_part_category", "getTreeList", {}, true)).map(record),
});
export const listClipartAncestors = async (resourceId: number) => ({
  ids: numbers(
    await runDomain("custom_cli_part_category", "getParentIds", { id: id(resourceId) }, true),
  ),
});
export const listClipartTreeResources = async (resourceId: number) => ({
  items: rows(
    await runDomain(
      "custom_cli_part_category",
      "getTreeResourceList",
      { id: id(resourceId) },
      true,
    ),
  ).map(record),
});

const relationFields = [
  "width",
  "height",
  "image",
  "image_url",
  "thumb_image",
  "thumb_image_url",
  "origin_image",
  "color",
  "origin_name",
  "product_id",
  "sku_id",
  "sku_price",
  "currency_symbol",
  "product_name",
  "product_sku_text",
  "product_sku",
  "map_style_url",
  "list",
] as const;
function relationInput(value: unknown, create: boolean) {
  const b = object(value);
  keys(b, ["name", "categoryId", "type", "position", "details"]);
  const result: InputRecord = {};
  if (b.name !== undefined) result.name = string(b.name, "name", 200, true);
  if (create || b.categoryId !== undefined)
    result.relation_id = integer(b.categoryId, "categoryId");
  if (create || b.type !== undefined) result.type = enumValue(b.type, "type", resourceTypes);
  if (b.position !== undefined) result.order = integer(b.position, "position", 0);
  if (b.details !== undefined) {
    const d = jsonObject(b.details, "details");
    keys(d, relationFields, "details");
    for (const [field, value] of Object.entries(d)) {
      if (value === null && ["product_id", "sku_id"].includes(field)) {
        result[field] = null;
        continue;
      }
      if (["product_id", "sku_id"].includes(field))
        result[field] = integer(value, "details." + field, 0);
      else if (
        field === "map_style_url" &&
        typeof value === "string" &&
        /^mapbox:\/\/styles\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+$/.test(value)
      )
        result[field] = value;
      else if (
        [
          "image",
          "image_url",
          "thumb_image",
          "thumb_image_url",
          "origin_image",
          "map_style_url",
        ].includes(field)
      )
        result[field] = optionalAsset(value, "details." + field);
      else if (field === "list")
        result[field] = list(value, "details.list", 500, (v, f) => jsonObject(v, f));
      else if (
        ["width", "height", "sku_price"].includes(field) &&
        typeof value === "number" &&
        Number.isFinite(value) &&
        value >= 0
      )
        result[field] = value;
      else result[field] = string(value, "details." + field, field === "color" ? 2000 : 500, true);
    }
  }
  return result;
}
export const listRelations = (filters: RelationListInput) =>
  listFromBusiness(
    "custom_resource_relation",
    filters,
    {
      sorts: { ...normalSorts, position: "order" },
      filters: {
        categoryId: (v) => ({ relation_id: integer(v, "categoryId") }),
        type: (v) => ({ type: enumValue(v, "type", resourceTypes) }),
      },
    },
    record,
  );
export const createRelation = async (input: ResourceRelationInput) =>
  record(
    row(await runDomain("custom_resource_relation", "create", relationInput(input, true), true)),
  );
export const updateRelation = async (resourceId: number, input: ResourceRelationInput) =>
  record(
    row(
      await runDomain(
        "custom_resource_relation",
        "update",
        {
          ...relationInput(input, false),
          id: id(resourceId),
        },
        true,
      ),
    ),
  );
export const deleteRelation = async (resourceId: number) => ({
  deleted:
    (await runDomain("custom_resource_relation", "delete", { id: id(resourceId) }, true)) === true,
});
export const orderRelations = async (input: number[]) => {
  const ids = list(input, "ids", 500, (v, f) => integer(v, f));
  if (new Set(ids).size !== ids.length) invalid("ids", "不可重复");
  return {
    ordered:
      (await runDomain("custom_resource_relation", "order", { ids: ids.join(",") }, true)) === true,
  };
};

function fontInput(value: unknown, create: boolean) {
  const b = object(value);
  keys(b, ["name", "url"]);
  const r: InputRecord = {};
  if (create || b.name !== undefined) r.name = string(b.name, "name");
  if (create || b.url !== undefined) r.url = assetUrl(b.url, "url");
  return r;
}
export const listFonts = (filters: ListInput) =>
  listFromBusiness("custom_font", filters, { sorts: normalSorts }, record);
export const listAllFonts = async () => ({
  items: rows(await runDomain("custom_font", "getListAll", {}, true)).map(record),
});
export const createFont = async (input: FontInput) =>
  record(row(await runDomain("custom_font", "create", fontInput(input, true), true)));
export const updateFont = async (resourceId: number, input: FontInput) =>
  record(
    row(
      await runDomain(
        "custom_font",
        "update",
        { ...fontInput(input, false), id: id(resourceId) },
        true,
      ),
    ),
  );
export const deleteFont = async (resourceId: number) => ({
  deleted: (await runDomain("custom_font", "delete", { id: id(resourceId) }, true)) === true,
});

function planImageInput(value: unknown, create: boolean) {
  const b = object(value);
  keys(b, ["name", "imageUrl", "type"]);
  const r: InputRecord = {};
  if (create || b.name !== undefined) r.name = string(b.name, "name", 200, true);
  if (create || b.imageUrl !== undefined) r.image = assetUrl(b.imageUrl, "imageUrl");
  if (create || b.type !== undefined) r.type = enumValue(b.type, "type", ["artwork", "campaign"]);
  return r;
}
export const listPlanImages = (filters: PlanImageListInput) =>
  listFromBusiness(
    "custom_plan_image",
    filters,
    {
      sorts: normalSorts,
      filters: {
        type: (v) => ({ type: enumValue(v, "type", ["artwork", "campaign"]) }),
      },
    },
    record,
  );
export const createPlanImage = async (input: PlanImageInput) =>
  record(row(await runDomain("custom_plan_image", "create", planImageInput(input, true), true)));
export const updatePlanImage = async (resourceId: number, input: PlanImageInput) =>
  record(
    row(
      await runDomain(
        "custom_plan_image",
        "update",
        {
          ...planImageInput(input, false),
          id: id(resourceId),
        },
        true,
      ),
    ),
  );
export const deletePlanImage = async (resourceId: number) => ({
  deleted: (await runDomain("custom_plan_image", "delete", { id: id(resourceId) }, true)) === true,
});

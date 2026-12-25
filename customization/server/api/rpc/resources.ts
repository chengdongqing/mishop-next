import "server-only";
import type { ResourceRecord } from "@pod/contracts/api/resources";
import type { Row } from "@pod/server/seed";
import { runDomain } from "@pod/server/api/operations";
import { defineProcedure } from "./policy";
import {
  assetUrl,
  enumValue,
  integer,
  invalid,
  jsonObject,
  keys,
  list,
  numericString,
  object,
  string,
  type InputRecord,
} from "@pod/server/api/validation";
import { config, listFromDomain, normalSorts, row, rows, summary } from "./shared";

type CategoryTable =
  | "custom_cli_part_category"
  | "custom_color_category"
  | "custom_multicolor_category"
  | "custom_font_category"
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
const id = (value: string) => numericString(value, "id");
const optionalAsset = (value: unknown, field: string) =>
  value === "" ? "" : assetUrl(value, field);
const categoryInput = (value: unknown, create: boolean) => {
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
    for (const key of ["showThumbnails", "switch"])
      if (
        s[key] !== undefined &&
        ![true, false, "true", "false", "0", "1", 0, 1].includes(s[key] as never)
      )
        invalid("settings." + key, "无效选项");
    result.json = jsonObject(s, "settings");
  }
  return result;
};

/** Invoked with a fixed table by each concrete Next route module. */
export function categoryEndpoints(table: CategoryTable) {
  return {
    list: defineProcedure(({ query }) =>
      listFromDomain(
        table,
        query,
        {
          sorts: normalSorts,
          filters: {
            parentId: (v) => ({ pid: numericString(v, "parentId", 0) }),
          },
        },
        record,
      ),
    ),
    create: defineProcedure(async ({ body }) =>
      record(row(await runDomain(table, "create", categoryInput(body, true), true))),
    ),
    get: defineProcedure(async ({ params }) =>
      record(row(await runDomain(table, "read", { id: id(params.id) }, true))),
    ),
    update: defineProcedure(async ({ body, params }) =>
      record(
        row(
          await runDomain(
            table,
            "update",
            {
              ...categoryInput(body, false),
              id: id(params.id),
            },
            true,
          ),
        ),
      ),
    ),
    remove: defineProcedure(async ({ params }) => ({
      deleted: (await runDomain(table, "delete", { id: id(params.id) }, true)) === true,
    })),
    clone: defineProcedure(async ({ params }) =>
      record(row(await runDomain(table, "clone", { id: id(params.id) }, true))),
    ),
  };
}
export const listClipartTree = defineProcedure(async () => ({
  items: rows(await runDomain("custom_cli_part_category", "getTreeList", {}, true)).map(record),
}));
export const listClipartAncestors = defineProcedure(async ({ params }) => ({
  ids: await runDomain("custom_cli_part_category", "getParentIds", { id: id(params.id) }, true),
}));
export const listClipartTreeResources = defineProcedure(async ({ params }) => ({
  items: rows(
    await runDomain("custom_cli_part_category", "getTreeResourceList", { id: id(params.id) }, true),
  ).map(record),
}));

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
export const listRelations = defineProcedure(({ query }) =>
  listFromDomain(
    "custom_resource_relation",
    query,
    {
      sorts: { ...normalSorts, position: "order" },
      filters: {
        categoryId: (v) => ({ relation_id: numericString(v, "categoryId") }),
        type: (v) => ({ type: enumValue(v, "type", resourceTypes) }),
      },
    },
    record,
  ),
);
export const createRelation = defineProcedure(async ({ body }) =>
  record(
    row(await runDomain("custom_resource_relation", "create", relationInput(body, true), true)),
  ),
);
export const updateRelation = defineProcedure(async ({ body, params }) =>
  record(
    row(
      await runDomain(
        "custom_resource_relation",
        "update",
        {
          ...relationInput(body, false),
          id: id(params.id),
        },
        true,
      ),
    ),
  ),
);
export const deleteRelation = defineProcedure(async ({ params }) => ({
  deleted:
    (await runDomain("custom_resource_relation", "delete", { id: id(params.id) }, true)) === true,
}));
export const orderRelations = defineProcedure(async ({ body }) => {
  const b = object(body);
  keys(b, ["ids"]);
  const ids = list(b.ids, "ids", 500, (v, f) => integer(v, f));
  if (new Set(ids).size !== ids.length) invalid("ids", "不可重复");
  return {
    ordered:
      (await runDomain("custom_resource_relation", "order", { ids: ids.join(",") }, true)) === true,
  };
});

function fontInput(value: unknown, create: boolean) {
  const b = object(value);
  keys(b, ["name", "url"]);
  const r: InputRecord = {};
  if (create || b.name !== undefined) r.name = string(b.name, "name");
  if (create || b.url !== undefined) r.url = assetUrl(b.url, "url");
  return r;
}
export const listFonts = defineProcedure(({ query }) =>
  listFromDomain("custom_font", query, { sorts: normalSorts }, record),
);
export const listAllFonts = defineProcedure(async () => ({
  items: rows(await runDomain("custom_font", "getListAll", {}, true)).map(record),
}));
export const createFont = defineProcedure(async ({ body }) =>
  record(row(await runDomain("custom_font", "create", fontInput(body, true), true))),
);
export const updateFont = defineProcedure(async ({ body, params }) =>
  record(
    row(
      await runDomain(
        "custom_font",
        "update",
        { ...fontInput(body, false), id: id(params.id) },
        true,
      ),
    ),
  ),
);
export const deleteFont = defineProcedure(async ({ params }) => ({
  deleted: (await runDomain("custom_font", "delete", { id: id(params.id) }, true)) === true,
}));

function planImageInput(value: unknown, create: boolean) {
  const b = object(value);
  keys(b, ["name", "imageUrl", "type"]);
  const r: InputRecord = {};
  if (create || b.name !== undefined) r.name = string(b.name, "name", 200, true);
  if (create || b.imageUrl !== undefined) r.image = assetUrl(b.imageUrl, "imageUrl");
  if (create || b.type !== undefined) r.type = enumValue(b.type, "type", ["artwork", "campaign"]);
  return r;
}
export const listPlanImages = defineProcedure(({ query }) =>
  listFromDomain(
    "custom_plan_image",
    query,
    {
      sorts: normalSorts,
      filters: {
        type: (v) => ({ type: enumValue(v, "type", ["artwork", "campaign"]) }),
      },
    },
    record,
  ),
);
export const createPlanImage = defineProcedure(async ({ body }) =>
  record(row(await runDomain("custom_plan_image", "create", planImageInput(body, true), true))),
);
export const updatePlanImage = defineProcedure(async ({ body, params }) =>
  record(
    row(
      await runDomain(
        "custom_plan_image",
        "update",
        {
          ...planImageInput(body, false),
          id: id(params.id),
        },
        true,
      ),
    ),
  ),
);
export const deletePlanImage = defineProcedure(async ({ params }) => ({
  deleted: (await runDomain("custom_plan_image", "delete", { id: id(params.id) }, true)) === true,
}));

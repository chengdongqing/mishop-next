import "server-only";
import type {
  ArtworkDetail,
  ArtworkDocumentV1,
  ArtworkSummary,
  CategoryDto,
} from "@pod/contracts/api/v1";
import type { Row } from "@pod/server/seed";
import { importArtwork, runDomain } from "@pod/server/api/operations";
import { defineProcedure, readRpcForm } from "./policy";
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
import {
  config,
  configs,
  flag,
  listFromDomain,
  normalSorts,
  nullableStr,
  num,
  row,
  rows,
  str,
  strings,
  summary,
} from "./shared";

const table = "custom_template";
function artworkSummary(value: Row): ArtworkSummary {
  return {
    ...summary(value),
    categoryId: num(value.category_id),
    width: num(value.width),
    height: num(value.high),
    style: str(value.style),
    type: str(value.type),
    status:
      value.status === "to_be_updated" ? "needsUpdate" : flag(value.status) ? "active" : "draft",
    published: flag(value.publish),
    updateRequired: flag(value.update),
    previewImageUrl: nullableStr(value.preview_image),
    thumbnailUrl: nullableStr(value.thumb_image),
  };
}

export function artworkDto(value: Row): ArtworkDetail {
  const document: ArtworkDocumentV1 = {
    version: 1,
    templates: configs(value.templates),
    ...(value.plan_config && { planConfig: config(value.plan_config) }),
    ...(Array.isArray(value.img_pool) && {
      imagePool: strings(value.img_pool),
    }),
    ...(Array.isArray(value.simple_templates) && {
      simpleTemplates: configs(value.simple_templates),
    }),
  };
  return {
    ...artworkSummary(value),
    document,
    resources: configs(value.clipart_categories),
  };
}

function artworkInput(input: unknown, partial: boolean): InputRecord {
  const body = object(input);
  keys(body, [
    "name",
    "categoryId",
    "width",
    "height",
    "style",
    "type",
    "previewImageUrl",
    "thumbnailUrl",
    "previewImageData",
    "thumbnailData",
    "document",
  ]);
  if (partial && !Object.keys(body).length) invalid("body", "至少修改一个字段");
  const result: InputRecord = {};
  if (!partial || "name" in body) result.name = string(body.name, "name");
  if (!partial || "categoryId" in body) result.category_id = integer(body.categoryId, "categoryId");
  if (!partial || "width" in body) result.width = integer(body.width, "width", 100, 12000);
  if (!partial || "height" in body) result.high = integer(body.height, "height", 100, 12000);
  if ("style" in body) result.style = string(body.style, "style", 64);
  if ("type" in body) result.type = string(body.type, "type", 64);
  if ("previewImageUrl" in body)
    result.preview_image = assetUrl(body.previewImageUrl, "previewImageUrl");
  if ("thumbnailUrl" in body) result.thumb_image = assetUrl(body.thumbnailUrl, "thumbnailUrl");
  // Inline preview data is an explicit alternative to an existing asset URL.
  // The operation bridge validates decoded MIME, dimensions and 8MB limit.
  for (const [dataName, urlName, field] of [
    ["previewImageData", "previewImageUrl", "preview_image"],
    ["thumbnailData", "thumbnailUrl", "thumb_image"],
  ] as const) {
    if (dataName in body) {
      if (urlName in body) invalid(dataName, "不能同时提供图片数据和 URL");
      const value = string(body[dataName], dataName, 12 * 1024 * 1024);
      if (!/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(value))
        invalid(dataName, "预览图必须为 PNG、JPEG 或 WebP 数据");
      result[field] = value;
    }
  }
  if (!partial || "document" in body) {
    const doc = object(body.document, "document");
    keys(doc, ["version", "templates", "planConfig", "imagePool", "simpleTemplates"], "document");
    if (doc.version !== 1) invalid("document.version", "仅支持文档格式版本 1");
    result.templates = list(doc.templates, "document.templates", 100, jsonObject);
    if (!(result.templates as unknown[]).length)
      invalid("document.templates", "至少需要一个设计模板");
    if ("planConfig" in doc) result.plan_config = jsonObject(doc.planConfig, "document.planConfig");
    if ("imagePool" in doc)
      result.img_pool = list(doc.imagePool, "document.imagePool", 500, assetUrl);
    if ("simpleTemplates" in doc)
      result.simple_templates = list(
        doc.simpleTemplates,
        "document.simpleTemplates",
        100,
        jsonObject,
      );
  }
  return result;
}

export const listArtworks = defineProcedure(({ query }) =>
  listFromDomain(
    table,
    query,
    {
      sorts: normalSorts,
      filters: {
        categoryId: (value) => ({
          category_id: numericString(value, "categoryId"),
        }),
        status: (value) => ({
          status: ({ draft: "0", active: "1", needsUpdate: "to_be_updated" } as const)[
            enumValue(value, "status", ["draft", "active", "needsUpdate"] as const)
          ],
        }),
      },
    },
    artworkSummary,
  ),
);

export const getArtwork = defineProcedure(async ({ params }) =>
  artworkDto(row(await runDomain(table, "read", { id: numericString(params.id, "id") }, true))),
);
export const createArtwork = defineProcedure(async ({ body }) =>
  artworkDto(row(await runDomain(table, "create", artworkInput(body, false), true))),
);
export const updateArtwork = defineProcedure(async ({ body, params }) =>
  artworkDto(
    row(
      await runDomain(
        table,
        "update",
        {
          ...artworkInput(body, true),
          id: numericString(params.id, "id"),
        },
        true,
      ),
    ),
  ),
);
export const deleteArtwork = defineProcedure(async ({ params }) => {
  const id = numericString(params.id, "id");
  await runDomain(table, "delete", { id }, true);
  return { id };
});
export const cloneArtwork = defineProcedure(async ({ params }) =>
  artworkDto(row(await runDomain(table, "clone", { id: numericString(params.id, "id") }, true))),
);

const categoryTable = "custom_category";
function categoryDto(value: Row): CategoryDto {
  return {
    ...summary(value),
    parentId: num(value.pid) || null,
    children: rows(value.children).map(categoryDto),
  };
}
function categoryInput(input: unknown, partial: boolean): InputRecord {
  const value = object(input);
  keys(value, ["name", "parentId"]);
  if (partial && !Object.keys(value).length) invalid("body", "至少修改一个字段");
  const result: InputRecord = {};
  if (!partial || "name" in value) result.name = string(value.name, "name");
  if (!partial || "parentId" in value)
    result.pid = value.parentId === null ? 0 : integer(value.parentId, "parentId");
  return result;
}

export const listArtworkCategories = defineProcedure(async () =>
  rows(await runDomain(categoryTable, "getTreeList", {}, true)).map(categoryDto),
);
export const getArtworkCategory = defineProcedure(async ({ params }) =>
  categoryDto(
    row(await runDomain(categoryTable, "read", { id: numericString(params.id, "id") }, true)),
  ),
);
export const createArtworkCategory = defineProcedure(async ({ body }) =>
  categoryDto(row(await runDomain(categoryTable, "create", categoryInput(body, false), true))),
);
export const updateArtworkCategory = defineProcedure(async ({ body, params }) =>
  categoryDto(
    row(
      await runDomain(
        categoryTable,
        "update",
        {
          ...categoryInput(body, true),
          id: numericString(params.id, "id"),
        },
        true,
      ),
    ),
  ),
);
export const deleteArtworkCategory = defineProcedure(async ({ params }) => {
  const id = numericString(params.id, "id");
  await runDomain(categoryTable, "delete", { id }, true);
  return { id };
});

export const getArtworkExport = defineProcedure(async ({ params }) => {
  const id = numericString(params.id, "id");
  const document = await runDomain(table, "read", { id }, true);
  return {
    name: "artwork-" + id + ".json",
    content: JSON.stringify(document, null, 2),
  };
});
export const createArtworkImport = defineProcedure(async ({ form: data }) => {
  const form = readRpcForm(data);
  const allowed = new Set([
    "file",
    "categoryId",
    "enableTranslation",
    "sourceLanguage",
    "targetLanguage",
  ]);
  for (const name of form.keys())
    if (!allowed.has(name) || form.getAll(name).length !== 1)
      invalid(name, "不支持或重复的表单字段");
  const category = numericString(string(form.get("categoryId"), "categoryId", 16), "categoryId");
  const file = form.get("file");
  if (!(file instanceof File)) invalid("file", "必须为设计文件");
  const translation = form.get("enableTranslation");
  if (translation !== null && translation !== "true" && translation !== "false")
    invalid("enableTranslation", "必须为 true / false");
  await runDomain("custom_category", "read", { id: category }, true);
  if (translation === "true") {
    string(form.get("sourceLanguage"), "sourceLanguage", 32);
    string(form.get("targetLanguage"), "targetLanguage", 32);
  }
  return importArtwork(file, category, translation === "true");
});
export const artworkImportStatus = defineProcedure(async ({ params }) => {
  const id = numericString(params.id, "id");
  await runDomain(table, "read", { id }, true);
  return { status: "success" };
});

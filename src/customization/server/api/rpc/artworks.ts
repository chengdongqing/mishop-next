import "server-only";
import type {
  ArtworkDetail,
  ArtworkListInput,
  ArtworkInput,
  ArtworkDocumentV1,
  ArtworkSummary,
} from "@pod/contracts/api/v1";
import type { Row } from "@pod/server/seed";
import { runDomain } from "@pod/server/api/operations";
import { DomainError } from "@pod/server/domain";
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
import {
  config,
  configs,
  flag,
  listFromBusiness,
  normalSorts,
  nullableStr,
  num,
  row,
  str,
  strings,
  summary,
} from "./shared";

const table = "custom_template";
function artworkSummary(value: Row): ArtworkSummary {
  return {
    ...summary(value),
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

export const listArtworks = (filters: ArtworkListInput) =>
  listFromBusiness(
    table,
    filters,
    {
      sorts: normalSorts,
      filters: {
        status: (value) => ({
          status: ({ draft: "0", active: "1", needsUpdate: "to_be_updated" } as const)[
            enumValue(value, "status", ["draft", "active", "needsUpdate"] as const)
          ],
        }),
      },
    },
    artworkSummary,
  );

export const getArtwork = async (artworkId: number) =>
  artworkDto(row(await runDomain(table, "read", { id: integer(artworkId, "id") }, true)));
export const createArtwork = async (input: ArtworkInput) =>
  artworkDto(row(await runDomain(table, "create", artworkInput(input, false), true)));
export const updateArtwork = async (artworkId: number, input: Partial<ArtworkInput>) =>
  artworkDto(
    row(
      await runDomain(
        table,
        "update",
        {
          ...artworkInput(input, true),
          id: integer(artworkId, "id"),
        },
        true,
      ),
    ),
  );
export const deleteArtwork = async (artworkId: number) => {
  const id = integer(artworkId, "id");
  try {
    await runDomain(table, "delete", { id }, true);
  } catch (error) {
    // The native product/design foreign key protects current product bindings.
    // Preserve that protection while reporting the actionable conflict.
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ER_ROW_IS_REFERENCED_2" &&
      String(
        "sqlMessage" in error ? error.sqlMessage : "message" in error ? error.message : "",
      ).includes("product_customization_artwork_fk")
    ) {
      throw new DomainError("设计仍被商品使用，请先解除商品绑定");
    }
    throw error;
  }
  return { id };
};
export const cloneArtwork = async (artworkId: number) =>
  artworkDto(row(await runDomain(table, "clone", { id: integer(artworkId, "id") }, true)));

export const getArtworkExport = async (artworkId: number) => {
  const id = integer(artworkId, "id");
  const document = await runDomain(table, "read", { id }, true);
  return {
    name: "artwork-" + id + ".json",
    content: JSON.stringify(document, null, 2),
  };
};

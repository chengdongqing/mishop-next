import { resolveNativeTextChoices } from "@pod/contracts/api/native-text-choices";
import { isNativeBuyerUploadLayer } from "@pod/contracts/api/native-buyer-upload";
import "server-only";
import type { NativeProductPresentation } from "./product-presentation-model";
import type { NativeMockupComposition } from "./native-mockup";
import { createHash } from "node:crypto";
import { lstat, readFile, realpath } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { getDatabase } from "@/infrastructure/database";
import { domain } from "@pod/server/domain";
import type { State, Row } from "@pod/server/seed";
import type { ArtworkDetail, CampaignDetail, JsonObject } from "@pod/contracts/api/v1";
import type { PodRuntimeArtifact } from "@pod/contracts/api/pod-runtime";
import {
  canonicalRuntimeJson,
  collectRuntimeAssets,
  runtimeRevision,
  validateNativePreviewCampaign,
  RuntimeArtifactError,
} from "@pod/server/portable/runtime-artifact";
import { canonicalHandoffSelection } from "@pod/server/portable/runtime-handoff";
import { fontMimeOf } from "@pod/server/google-fonts";
import sharp from "sharp";

type Data = Record<string, unknown>;
export type RichNativePreviewAsset = {
  source: string;
  publicKey: string;
  storageKey: string;
  kind: "media" | "builtin";
  mime: string;
  bytes: number;
  sha256: string;
};
export type RichNativePreviewSnapshot = {
  kind: "mishop.native-preview";
  version: 1;
  product: { id: number; name: string };
  designs: ArtworkDetail[];
  assets: RichNativePreviewAsset[];
  validationAvailable: boolean;
  digest: string;
};
export type RichNativeClientData = {
  product: { id: number; name: string };
  campaign: CampaignDetail;
  revision: number;
  designRevision: string;
  validationAvailable: boolean;
  mockups?: NativeMockupComposition[];
  galleryOrder?: string[];
  hiddenCatalogImages?: string[];
  mockupCatalogSources?: Record<number, string>;
  display?: NativeProductPresentation["display"];
};
const hash = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");
const hex64 = /^[a-f0-9]{64}$/;
const MAX_ASSETS = 1500,
  MAX_BYTES = 20 * 1024 * 1024,
  MAX_TOTAL = 512 * 1024 * 1024,
  MAX_CATEGORIES = 1500,
  MAX_OPTIONS = 5000;
const mediaRef = /^\/api\/customization\/(?:v1\/assets|media)\/([A-Za-z0-9_-]{1,128})$/;
const fontRef = /^\/api\/customization\/(?:v1\/fonts\/google\/assets|google-font)\/([a-f0-9]{64})$/;
const builtInRef = /^\/pod-(?:demo|assets|shapes|fonts|upload)\/[A-Za-z0-9._/-]+$/;
const categoryTables = [
  "custom_cli_part_category",
  "custom_color_category",
  "custom_multicolor_category",
  "custom_font_category",
  "custom_additional_options",
  "custom_map_styles",
];
const obj = (x: unknown): Data =>
  x && typeof x === "object" && !Array.isArray(x) ? (x as Data) : {};
const array = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const positive = (x: unknown) => typeof x === "number" && Number.isSafeInteger(x) && x > 0;
function requireThat(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
function select(value: unknown, keys: readonly string[]): Data {
  const row = obj(value);
  return Object.fromEntries(keys.filter((k) => row[k] !== undefined).map((k) => [k, row[k]]));
}
const layerFields = [
  "id",
  "layer_id",
  "title",
  "index_layer",
  "index_preview",
  "visible",
  "selectable",
  "type",
  "pid",
  "url",
  "property",
  "tools",
  "multiple_control",
];
const IMPORT_PLACEHOLDER = "/pod-assets/teeinblue-import-placeholder.svg";
const propsFields = [
  "condition",
  "clipart",
  "clipartGroup",
  "individuation_image",
  "base_text",
  "individuation_text",
  "base_paragraph",
  "individuation_paragraph",
  "base_option",
  "base_color",
  "anotherLayer",
];
const toolsFields = [
  "left",
  "top",
  "width",
  "height",
  "angle",
  "originX",
  "originY",
  "matrix3d",
  "fill",
  "border",
  "borderWidth",
  "opacity",
  "fontFamily",
  "fontFamilyDiyID",
  "fontFamilySysID",
  "googleFontFamily",
  "googleFontVariant",
  "fontSize",
  "fontSizeMode",
  "textInkOffsetX",
  "fontType",
  "fontUrl",
  "text",
  "textAlign",
  "lineHeight",
  "fixedWidth",
  "strokeEnable",
  "strokeWidth",
  "stroke",
  "curveEnable",
  "curveRadius",
  "skewEnable",
  "skewX",
  "skewY",
  "letterSpacing",
  "flipX",
  "flipY",
  "shadowEnabled",
  "shadowColor",
  "shadowX",
  "shadowY",
  "shadowBlur",
  "clipart_reposition",
  "grouped_reposition",
  "__fontSize",
];
const templateFields = [
  "id",
  "tid",
  "name",
  "thumb_image",
  "thumb_image_url",
  "custom_price",
  "layers",
  "sort",
];
const resourceFields = [
  "id",
  "name",
  "pid",
  "thumb_image",
  "thumb_image_url",
  "type",
  "isLeaf",
  "has_child",
  "children_type",
  "category_type",
  "json",
  "list",
];
const optionFields = [
  "id",
  "name",
  "width",
  "height",
  "image",
  "image_url",
  "thumb_image",
  "thumb_image_url",
  "origin_image",
  "color",
  "type",
  "order",
  "relation_id",
  "origin_name",
];
const secret =
  /^(?:api[_-]?key|password|secret|authorization|credential|access[_-]?token|session[_-]?token|headers|selection_token)$/i;
const transient = /^__(?!fontSize$)/;
/** Only documented rendering fields and approved resource references, no
 * cached buyer state, URLs to external services, or hidden admin metadata. */
function clean(value: unknown, depth = 0): unknown {
  requireThat(depth <= 64, "设计数据过深");
  if (
    value === null ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  )
    return value;
  if (typeof value === "string") {
    requireThat(
      !/^(?:https?:|data:|blob:|javascript:|file:|\/\/)/i.test(value),
      "设计含外部或未受控资源地址",
    );
    return value;
  }
  if (Array.isArray(value)) return value.map((x) => clean(x, depth + 1));
  const row = obj(value);
  requireThat(value && typeof value === "object", "设计数据无效");
  return Object.fromEntries(
    Object.entries(row)
      .filter(
        ([k, v]) =>
          v !== undefined &&
          !secret.test(k) &&
          !transient.test(k) &&
          !["__proto__", "constructor", "prototype"].includes(k),
      )
      .map(([k, v]) => [k, clean(v, depth + 1)]),
  );
}
function poolAsset(value: unknown, pool: unknown[]): unknown {
  if (
    typeof value === "number" ||
    (pool.length && typeof value === "string" && /^\d+$/.test(value))
  ) {
    const mapped = pool[Number(value)];
    requireThat(typeof mapped === "string", "图片池引用失效");
    return mapped;
  }
  return value;
}

function sanitizeDesign(raw: Data, id: number): ArtworkDetail {
  requireThat(
    raw.id === id && typeof raw.name === "string" && positive(raw.width) && positive(raw.high),
    "原生设计编号或尺寸无效",
  );
  const pool = array(raw.img_pool);
  const templates = array(raw.simple_templates ?? raw.templates).map((item) => {
    const t = select(item, templateFields);
    t.layers = array(t.layers).map((item) => {
      const l = select(item, layerFields);
      // Unsupported active external service layers are rejected by the native
      // campaign structural validator; never persist their stale secret configs.
      const rawProperty = obj(l.property);
      const property = select(rawProperty, propsFields);
      if (l.type === "image" && Number(obj(rawProperty.individuation_image).option) === 3) {
        requireThat(
          isNativeBuyerUploadLayer(l),
          "运行时预览暂不支持此上传方式、地图或外部图片服务",
        );
        const upload = select(rawProperty.imageUpload, [
          "type",
          "requiredOn",
          "title",
          "uploadRemark",
          "minimumSize",
        ]);
        property.imageUpload = upload;
      }
      l.property = property;
      l.tools = select(l.tools, toolsFields);
      if (l.url !== undefined) l.url = poolAsset(l.url, pool);
      return clean(l);
    });
    return clean(t);
  });
  const resources = array(raw.clipart_categories).map((item) => {
    const r = select(item, resourceFields);
    requireThat(
      r.category_type !== "additional_products" && r.category_type !== "map_styles",
      "此预览不支持附加商品或地图服务",
    );
    // Imported categories may have no original cover. Removing only the known
    // placeholder from optional thumbnail metadata cannot alter printable content.
    for (const key of ["thumb_image", "thumb_image_url"]) {
      if (r[key] === IMPORT_PLACEHOLDER) delete r[key];
    }
    const usedByImage = templates.some((t) =>
      array(obj(t).layers).some((l) => {
        const p = obj(obj(l).property);
        return [
          obj(obj(p.clipart).category).valueCategoryId,
          obj(obj(p.clipartGroup).group).valueCategoryId,
        ].some((categoryId) => Number(categoryId) === Number(r.id));
      }),
    );
    const textOnlyAdditional =
      r.category_type === "additional_options" &&
      Number(r.type) === 3 &&
      Number(r.pid || 0) === 0 &&
      !usedByImage;
    r.children = [];
    r.list = array(r.list).map((item) => {
      const o = select(item, optionFields);
      requireThat(o.type !== "product" && o.type !== "map", "此预览不支持附加商品或地图服务");
      for (const key of ["image", "image_url", "thumb_image", "thumb_image_url", "origin_image"])
        if (o[key] !== undefined) o[key] = poolAsset(o[key], pool);
      // A textual additional-option button is a condition selector, not a
      // drawable image. Its ID/name remain intact; actual clipart still fails
      // closed on a missing/placeholder image.
      if (textOnlyAdditional && o.type === "addition")
        for (const key of ["image", "image_url", "thumb_image", "thumb_image_url"]) {
          if (o[key] === IMPORT_PLACEHOLDER) delete o[key];
        }
      return clean(o);
    });
    return clean(r);
  });
  return {
    id,
    name: raw.name,
    createdAt: null,
    updatedAt: null,
    categoryId: 0,
    width: Number(raw.width),
    height: Number(raw.high),
    style: typeof raw.style === "string" ? raw.style : "",
    type: typeof raw.type === "string" ? raw.type : "1",
    status: "active",
    published: true,
    updateRequired: false,
    previewImageUrl: null,
    thumbnailUrl: null,
    document: {
      version: 1,
      templates: templates as JsonObject[],
      ...(raw.plan_config && typeof raw.plan_config === "object" && !Array.isArray(raw.plan_config)
        ? { planConfig: clean(raw.plan_config) as JsonObject }
        : {}),
    },
    resources: resources as JsonObject[],
  };
}
/** Native buyer renderer receives a single in-memory host product and exact
 * embedded design documents. No invented merchant mockup/price/order record. */
function campaign(product: { id: number; name: string }, designs: ArtworkDetail[]): CampaignDetail {
  return {
    id: product.id,
    name: product.name,
    createdAt: null,
    updatedAt: null,
    published: true,
    publicationCurrent: true,
    artworkNames: designs.map((a) => a.name),
    primaryProductId: product.id,
    settings: { previewButtonEnabled: false, thumbnailPreviewEnabled: false, openByDrawer: false },
    products: [
      {
        productId: product.id,
        product: {
          id: product.id,
          name: product.name,
          createdAt: null,
          updatedAt: null,
          imageUrl: "",
          galleryUrls: [],
          price: "0",
          stock: 0,
          enabled: true,
          description: "",
          variantDimensions: [],
          optionGroups: [],
          variants: [],
        },
        mockups: [],
        printAreas: designs.map((a, i) => ({
          id: a.id,
          artworkId: a.id,
          artworkName: a.name,
          width: a.width,
          height: a.height,
          sort: i + 1,
          artwork: a,
        })),
      },
    ],
  };
}
function canValidate(designs: ArtworkDetail[]) {
  return designs.every((a) =>
    a.document.templates.every((t) =>
      array(t.layers).every((l) => {
        const layer = obj(l);
        if (!["text", "paragraph"].includes(String(layer.type))) return true;
        try {
          resolveNativeTextChoices(layer, a.resources, {});
          return true;
        } catch {
          return false;
        }
      }),
    ),
  );
}
function storage(source: string) {
  const media = mediaRef.exec(source),
    font = fontRef.exec(source);
  if (media) return { kind: "media" as const, storageKey: media[1] };
  if (font) return { kind: "media" as const, storageKey: "google-font-" + font[1] };
  if (
    builtInRef.test(source) &&
    !source.includes("..") &&
    !source.includes("//") &&
    !source.includes("teeinblue-import-placeholder")
  )
    return { kind: "builtin" as const, storageKey: source };
  throw Error("设计含未授权资源或仍为导入占位图");
}
/** Existing collector validates native renderer asset fields; also cover any
 * additional persisted local storage URL exactly, so none leaks to clients. */
function richRefs(value: CampaignDetail): string[] {
  const refs = new Set(collectRuntimeAssets(value));
  type ResourceContext = { design?: number; template?: number; layer?: number; resource?: number };
  const validId = (v: unknown) => (positive(v) ? Number(v) : undefined);
  const walk = (item: unknown, ids: ResourceContext = {}, key?: string) => {
    if (typeof item === "string" && (item.startsWith("/api/") || item.startsWith("/pod-"))) {
      try {
        storage(item);
      } catch {
        const detail = [
          ["设计", ids.design],
          ["模板", ids.template],
          ["图层", ids.layer],
          ["资源", ids.resource],
        ]
          .filter(([, id]) => id !== undefined)
          .map(([name, id]) => name + " " + id)
          .join("，");
        throw Error("设计含未授权资源或仍为导入占位图" + (detail ? "（" + detail + "）" : ""));
      }
      refs.add(item);
    } else if (Array.isArray(item)) item.forEach((v) => walk(v, ids, key));
    else if (item && typeof item === "object") {
      const o = obj(item),
        next = {
          ...ids,
          ...(key === "artwork" ? { design: validId(o.id) } : {}),
          ...(key === "templates" ? { template: validId(o.tid ?? o.id) } : {}),
          ...(key === "layers" ? { layer: validId(o.layer_id ?? o.id) } : {}),
          ...(["resources", "list"].includes(key ?? "") ? { resource: validId(o.id) } : {}),
        };
      for (const [k, v] of Object.entries(o)) walk(v, next, k);
    }
  };
  walk(value);
  return [...refs].sort();
}
function validateSanitizedDesign(d: ArtworkDetail) {
  const rebuilt = sanitizeDesign(
    {
      id: d.id,
      name: d.name,
      width: d.width,
      high: d.height,
      style: d.style,
      type: d.type,
      templates: d.document.templates,
      plan_config: d.document.planConfig,
      clipart_categories: d.resources,
    },
    d.id,
  );
  requireThat(
    canonicalRuntimeJson(rebuilt) === canonicalRuntimeJson(d),
    "invalid public design fields",
  );
}

function mimeOf(bytes: Buffer, kind: "media" | "builtin", source: string) {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP")
    return "image/webp";
  if (bytes.toString("ascii", 0, 3) === "GIF") return "image/gif";
  const font = fontMimeOf(bytes);
  if (font) return font;
  // Only repository-provisioned, known static SVG paths; never database-uploaded SVG.
  if (
    kind === "builtin" &&
    source.endsWith(".svg") &&
    /^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(
      bytes.toString("utf8", 0, Math.min(bytes.length, 512)),
    )
  )
    return "image/svg+xml";
  return "";
}
const supportedMimes = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/svg+xml",
  "font/woff",
  "font/woff2",
  "font/ttf",
  "font/otf",
]);
type Query = Pick<PoolConnection, "execute">;
type AssetSize = RowDataPacket & { mime: string; size: number };
type AssetBytes = RowDataPacket & { mime: string; bytes: Buffer };
async function bytesFor(connection: Query, source: string) {
  const { kind, storageKey } = storage(source);
  if (kind === "builtin") {
    const publicRoot = await realpath(join(process.cwd(), "public"));
    const path = resolve(publicRoot, "." + storageKey);
    requireThat(path.startsWith(publicRoot + sep), "静态资源路径越界");
    const info = await lstat(path);
    requireThat(
      info.isFile() && info.size > 0 && info.size <= MAX_BYTES && (await realpath(path)) === path,
      "静态资源不可用",
    );
    const bytes = await readFile(path);
    const mime = mimeOf(bytes, kind, source);
    requireThat(mime, "静态资源格式无效");
    return { bytes, mime, kind, storageKey };
  }
  const [lengths] = await connection.execute<AssetSize[]>(
    "SELECT mime,OCTET_LENGTH(bytes) AS size FROM customization_media WHERE media_key=?",
    [storageKey],
  );
  const size = Number(lengths[0]?.size);
  requireThat(
    lengths.length === 1 && Number.isSafeInteger(size) && size > 0 && size <= MAX_BYTES,
    "本地资源缺失或过大",
  );
  const [rows] = await connection.execute<AssetBytes[]>(
    "SELECT mime,bytes FROM customization_media WHERE media_key=?",
    [storageKey],
  );
  requireThat(
    rows.length === 1 && rows[0].bytes && rows[0].mime === lengths[0].mime,
    "本地资源无效",
  );
  const bytes = Buffer.from(rows[0].bytes),
    mime = mimeOf(bytes, kind, source);
  requireThat(bytes.length === size && mime && mime === rows[0].mime, "本地资源格式或内容无效");
  return { bytes, mime, kind, storageKey };
}
function categoryIds(designs: { payload: unknown }[]) {
  const ids = new Set<number>();
  function walk(value: unknown) {
    if (!value || typeof value !== "object") return;
    for (const [key, v] of Object.entries(value)) {
      if (
        ["valueCategoryId", "styleCategoryId", "clipartCategoryId", "fontCategory"].includes(key) &&
        positive(Number(v))
      )
        ids.add(Number(v));
      if (
        [
          "fontSelectCategory",
          "colorSelectCategory",
          "multicolorSelectCategory",
          "category",
        ].includes(key) &&
        positive(Number(obj(v).value))
      )
        ids.add(Number(obj(v).value));
      walk(v);
    }
  }
  for (const design of designs)
    for (const t of array(obj(design.payload).simple_templates ?? obj(design.payload).templates))
      for (const l of array(obj(t).layers)) walk(obj(l).property);
  requireThat(ids.size <= MAX_CATEGORIES, "资源类别数量超限");
  return ids;
}
type NativeRow = RowDataPacket & { collection: string; id: number; payload: unknown };
const nativeRow = (r: NativeRow) => {
  const v = typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload;
  requireThat(obj(v).id === Number(r.id), "资源标识不匹配");
  return obj(v) as Row;
};
const placeholders = (n: number) => Array.from({ length: n }, () => "?").join(",");
async function resolvedDesigns(connection: Query, designs: { id: number; payload: unknown }[]) {
  requireThat(designs.length > 0 && designs.length <= 50, "请选择有效设计");
  const ids = categoryIds(designs),
    records: State["records"] = { custom_template: designs.map((d) => obj(d.payload) as Row) };
  const found = new Map<number, NativeRow>();
  if (ids.size) {
    const values = [...ids];
    const [rows] = await connection.execute<NativeRow[]>(
      "SELECT collection,id,payload FROM customization_records WHERE collection IN (" +
        placeholders(categoryTables.length) +
        ") AND id IN (" +
        placeholders(values.length) +
        ") LIMIT 1501",
      [...categoryTables, ...values],
    );
    for (const r of rows) {
      requireThat(!found.has(Number(r.id)), "资源类别编号冲突");
      found.set(Number(r.id), r);
    }
    let parents = rows
      .filter((r) => r.collection === "custom_cli_part_category")
      .map((r) => Number(r.id));
    for (let depth = 0; parents.length; depth++) {
      requireThat(depth < 32 && found.size <= MAX_CATEGORIES, "资源分组过深或过多");
      const [children] = await connection.execute<NativeRow[]>(
        "SELECT collection,id,payload FROM customization_records WHERE collection='custom_cli_part_category' AND CAST(JSON_UNQUOTE(JSON_EXTRACT(payload,'$.pid')) AS UNSIGNED) IN (" +
          placeholders(parents.length) +
          ") LIMIT 1501",
        parents,
      );
      parents = [];
      for (const child of children) {
        const id = Number(child.id);
        if (!found.has(id)) {
          found.set(id, child);
          parents.push(id);
        }
      }
    }
    requireThat(found.size <= MAX_CATEGORIES, "资源类别数量超限");
    for (const r of found.values()) (records[r.collection] ??= []).push(nativeRow(r));
    if (found.size) {
      const values = [...found.keys()];
      const [options] = await connection.execute<NativeRow[]>(
        "SELECT collection,id,payload FROM customization_records WHERE collection='custom_resource_relation' AND CAST(JSON_UNQUOTE(JSON_EXTRACT(payload,'$.relation_id')) AS UNSIGNED) IN (" +
          placeholders(values.length) +
          ") ORDER BY id LIMIT 5001",
        values,
      );
      requireThat(options.length <= MAX_OPTIONS, "资源选项数量超限");
      records.custom_resource_relation = options.map(nativeRow);
    }
  }
  const state: State = { nextId: 1, records };
  return designs.map((d) => {
    const decorated = obj(domain(state, "custom_template", "read", { id: d.id }, true));
    return sanitizeDesign(decorated, d.id);
  });
}
function snapshotPayload(
  product: { id: number; name: string },
  designs: ArtworkDetail[],
  assets: RichNativePreviewAsset[],
) {
  return {
    kind: "mishop.native-preview" as const,
    version: 1 as const,
    product,
    designs,
    assets,
    validationAvailable: canValidate(designs),
  };
}
export async function prepareRichNativePreview({
  connection,
  product,
  designs,
}: {
  connection: PoolConnection;
  product: { id: number; name: string };
  designs: { id: number; payload: unknown }[];
}): Promise<{ ok: true; snapshot: RichNativePreviewSnapshot } | { ok: false; message: string }> {
  try {
    const cleaned = await resolvedDesigns(connection, designs);
    const refs = richRefs(validateNativePreviewCampaign(campaign(product, cleaned), product.id));
    requireThat(refs.length <= MAX_ASSETS, "设计资源数量超限");
    const assets: RichNativePreviewAsset[] = [];
    // Legacy Teeinblue imports wrote 100×100 on every option irrespective of
    // media. These fields describe raster source pixels, not canvas/layout
    // geometry. Only repair the known sentinel on content-addressed local
    // images or genuinely absent size metadata, preserving other declarations.
    // Build an index so existing byte verification supplies dimensions with no
    // second media query or thumbnail substitution.
    const rasterOptions = new Map<string, Data[]>();
    for (const design of cleaned)
      for (const category of design.resources)
        if (category.category_type === "clipart_category")
          for (const item of array(category.list)) {
            const option = obj(item);
            const source = option.image_url ?? option.image;
            if (option.type !== "image" || typeof source !== "string") continue;
            const missing =
              (option.width == null || option.width === "" || Number(option.width) === 0) &&
              (option.height == null || option.height === "" || Number(option.height) === 0);
            const knownLegacySentinel =
              Number(option.width) === 100 &&
              Number(option.height) === 100 &&
              /^\/api\/customization\/media\/[a-f0-9]{64}$/.test(source);
            if (!missing && !knownLegacySentinel) continue;
            const entries = rasterOptions.get(source) ?? [];
            entries.push(option);
            rasterOptions.set(source, entries);
          }
    let total = 0;
    for (const source of refs) {
      const { bytes, mime, kind, storageKey } = await bytesFor(connection, source);
      total += bytes.length;
      requireThat(total <= MAX_TOTAL, "设计资源总量超限");
      const sha256 = hash(bytes),
        publicKey = hash(source + "\u0000" + sha256);
      assets.push({ source, publicKey, storageKey, kind, mime, bytes: bytes.length, sha256 });
      const options = rasterOptions.get(source);
      if (options?.length && /^image\/(?:png|jpeg|webp)$/.test(mime)) {
        try {
          const info = await sharp(bytes, {
            limitInputPixels: 40_000_000,
            animated: false,
          }).metadata();
          if (
            !positive(info.width) ||
            !positive(info.height) ||
            Number(info.width) * Number(info.height) > 40_000_000
          )
            throw Error("invalid raster dimensions");
          for (const option of options) {
            option.width = String(info.width);
            option.height = String(info.height);
          }
        } catch {
          throw Error("设计图片实际尺寸无法验证");
        }
      }
    }
    const payload = snapshotPayload(product, cleaned, assets);
    const snapshot = { ...payload, digest: runtimeRevision(payload) };
    return { ok: true, snapshot };
  } catch (error) {
    // Never return SQL statements/credentials or raw URLs, even to preview UI.
    const safe =
      error instanceof Error &&
      error.message.length < 160 &&
      (error instanceof RuntimeArtifactError
        ? /^[\u4e00-\u9fa5\s，。；：（）、/A-Za-z0-9-]+$/.test(error.message)
        : /^[\u4e00-\u9fa5\s，。；：（）、A-Za-z0-9-]+$/.test(error.message))
        ? error.message
        : "原生预览暂不可用，请核对设计及授权资源";
    return { ok: false, message: safe };
  }
}
export function verifyRichNativePreview(raw: unknown): RichNativePreviewSnapshot | null {
  try {
    const r = obj(JSON.parse(canonicalRuntimeJson(raw)));
    requireThat(
      Object.keys(r).sort().join(",") ===
        "assets,designs,digest,kind,product,validationAvailable,version",
      "unknown snapshot",
    );
    requireThat(
      r.kind === "mishop.native-preview" &&
        r.version === 1 &&
        typeof r.digest === "string" &&
        hex64.test(r.digest),
      "invalid version",
    );
    const { digest, ...payload } = r;
    requireThat(runtimeRevision(payload) === digest, "digest mismatch");
    const product = obj(r.product);
    requireThat(
      positive(product.id) && typeof product.name === "string" && product.name.length <= 200,
      "invalid product",
    );
    requireThat(Object.keys(product).sort().join(",") === "id,name", "invalid product fields");
    const designs = array(r.designs) as unknown as ArtworkDetail[],
      assets = array(r.assets) as unknown as RichNativePreviewAsset[];
    requireThat(
      designs.length <= 50 &&
        assets.length <= MAX_ASSETS &&
        // Previously published previews may conservatively carry false
        // after a new capability is added. Never accept an unverified true.
        (r.validationAvailable === false ||
          (r.validationAvailable === true && canValidate(designs))),
      "invalid snapshot",
    );
    designs.forEach(validateSanitizedDesign);
    const refs = richRefs(
      validateNativePreviewCampaign(
        campaign({ id: Number(product.id), name: product.name }, designs),
        Number(product.id),
      ),
    );
    const seen = new Set<string>();
    let total = 0;
    for (const a of assets) {
      const expected = storage(a.source);
      requireThat(
        Object.keys(a).sort().join(",") === "bytes,kind,mime,publicKey,sha256,source,storageKey" &&
          a.kind === expected.kind &&
          a.storageKey === expected.storageKey &&
          hex64.test(a.sha256) &&
          a.publicKey === hash(a.source + "\u0000" + a.sha256) &&
          supportedMimes.has(a.mime) &&
          (a.mime !== "image/svg+xml" || a.kind === "builtin") &&
          positive(a.bytes) &&
          a.bytes <= MAX_BYTES &&
          !seen.has(a.source),
        "invalid manifest",
      );
      seen.add(a.source);
      total += a.bytes;
    }
    requireThat(
      total <= MAX_TOTAL && seen.size === refs.length && refs.every((ref) => seen.has(ref)),
      "incomplete asset manifest",
    );
    return r as unknown as RichNativePreviewSnapshot;
  } catch {
    return null;
  }
}
/** Derive exact per-SKU immutable view without inventing media or template choices. */
export function restrictRichNativePreview(
  snapshot: RichNativePreviewSnapshot,
  choices: { artworkId: number; templateId?: number }[],
) {
  const map = new Map(choices.map((c) => [c.artworkId, c]));
  const designs = snapshot.designs
    .filter((a) => map.has(a.id))
    .map((a) => {
      const choice = map.get(a.id)!;
      if (choice.templateId === undefined) return a;
      const templates = a.document.templates.filter(
        (t) => Number(obj(t).tid ?? obj(t).id) === choice.templateId,
      );
      requireThat(templates.length === 1, "Mapped template unavailable");
      return { ...a, document: { ...a.document, templates } };
    });
  requireThat(designs.length === choices.length && designs.length > 0, "Mapped design unavailable");
  const refs = new Set(
    richRefs(
      validateNativePreviewCampaign(campaign(snapshot.product, designs), snapshot.product.id),
    ),
  );
  const { digest: _, ...original } = snapshot;
  const payload = {
    ...original,
    designs,
    assets: snapshot.assets.filter((a) => refs.has(a.source)),
    validationAvailable: canValidate(designs),
  };
  const derived = { ...payload, digest: runtimeRevision(payload) };
  requireThat(verifyRichNativePreview(derived), "Mapped snapshot invalid");
  return derived;
}
function remap(value: unknown, paths: Map<string, string>): unknown {
  if (typeof value === "string") return paths.get(value) ?? value;
  if (Array.isArray(value)) return value.map((v) => remap(v, paths));
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, remap(v, paths)]));
  return value;
}
/** Only remapped public rendering data travels to the buyer, not storage keys
 * or the approved snapshot's internal source paths. */
export function richNativeClientData(
  snapshot: RichNativePreviewSnapshot,
  revision: number,
): RichNativeClientData {
  const paths = new Map(
    snapshot.assets.map((a) => [
      a.source,
      `/api/customization/public-preview/${snapshot.product.id}/${revision}/assets/${a.publicKey}`,
    ]),
  );
  return {
    product: snapshot.product,
    campaign: remap(campaign(snapshot.product, snapshot.designs), paths) as CampaignDetail,
    revision,
    designRevision: snapshot.digest,
    validationAvailable: snapshot.validationAvailable,
  };
}
export async function serveRichNativeAsset(snapshot: RichNativePreviewSnapshot, publicKey: string) {
  const asset = snapshot.assets.find((a) => a.publicKey === publicKey);
  if (!asset || !hex64.test(publicKey)) throw Error("unapproved asset");
  const { bytes, mime } = await bytesFor(getDatabase().$client, asset.source);
  requireThat(
    mime === asset.mime && bytes.length === asset.bytes && hash(bytes) === asset.sha256,
    "asset changed",
  );
  return { bytes, mime };
}
/** Reuse exact native order condition/clipart validation; no checkout or
 * production proof. Host SKU association is checked by the public route. */
export function richNativeArtifact(snapshot: RichNativePreviewSnapshot): PodRuntimeArtifact {
  return {
    kind: "shoppaas.pod.runtime",
    version: 1,
    profile: "native-preview",
    campaignId: snapshot.product.id,
    podProductId: snapshot.product.id,
    designRevision: snapshot.digest,
    campaign: campaign(snapshot.product, snapshot.designs),
    assets: [],
  };
}
export function validateRichNativeSelection(snapshot: RichNativePreviewSnapshot, raw: unknown) {
  requireThat(snapshot.validationAvailable, "该设计包含暂未开放验证的文字选项");
  return canonicalHandoffSelection(richNativeArtifact(snapshot), raw);
}

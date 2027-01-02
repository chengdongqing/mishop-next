import { createHash } from "node:crypto";
import { resolveNativeTextChoices } from "../../contracts/api/native-text-choices.ts";
import {
  isNativeBuyerUploadLayer,
  validUploadAnswer,
} from "../../contracts/api/native-buyer-upload.ts";
import type { CampaignDetail } from "../../contracts/api/v1";
import type {
  PodRuntimeArtifact,
  RuntimeAsset,
  RuntimeValidation,
} from "../../contracts/api/pod-runtime";
import { POD_RUNTIME_KIND, POD_RUNTIME_VERSION } from "../../contracts/api/pod-runtime.ts";
import { orderConditionNodes, missingRequiredConditionAnswer } from "../order-conditions.ts";
import { evaluateConditions, positiveId } from "../../utils/artwork/condition-engine.ts";

type Data = Record<string, unknown>;
export const MAX_RUNTIME_JSON = 16 * 1024 * 1024;
export const MAX_RUNTIME_ASSETS = 1500;
export const MAX_RUNTIME_ASSET_BYTES = 20 * 1024 * 1024;
export const MAX_RUNTIME_TOTAL_BYTES = 512 * 1024 * 1024;
export class RuntimeArtifactError extends Error {}
function fail(message: string): never {
  throw new RuntimeArtifactError(message);
}
const record = (value: unknown): Data =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Data) : {};
function objects(value: unknown, max: number, label: string): Data[] {
  if (
    !Array.isArray(value) ||
    value.length > max ||
    value.some((item) => !item || typeof item !== "object" || Array.isArray(item))
  )
    fail(label + " 无效或超限");
  return value as Data[];
}
const optionalObjects = (value: unknown, max: number, label: string) =>
  value == null ? [] : objects(value, max, label);
function integer(value: unknown, label: string) {
  const id = positiveId(value);
  if (!id) fail(label + " 编号无效");
  return id;
}
function flag(value: unknown) {
  return value === true || value === 1 || value === "1" || value === "true";
}
/** Publication validates the authored fee schedule before it reaches the
 * independently authoritative native cart/checkout quote. No buyer amount. */
const fixedMoney = /^\d{1,8}(?:\.\d{1,2})?$/;
function authoredMoney(value: unknown, optional = false) {
  if (optional && (value === undefined || value === null || value === "")) return;
  if ((typeof value !== "string" && typeof value !== "number") || !fixedMoney.test(String(value)))
    fail("附加费用必须为有效的非负金额");
}
function feeFlag(value: unknown) {
  if ([undefined, null, false, 0, "0"].includes(value as never)) return false;
  if ([true, 1, "1"].includes(value as never)) return true;
  fail("附加费用配置无效");
}
function validateAuthoredFees(layer: Data, resources: unknown[]) {
  const p = record(layer.property),
    text = record(p.individuation_text),
    base = record(p.base_option);
  if (feeFlag(record(p.individuation_paragraph).priceOn) || feeFlag(record(p.neon).priceOn))
    fail("此附加费用类型尚未开放");
  if (feeFlag(text.priceOn)) {
    if (layer.type !== "text" || Number(text.option) !== 1 || Number(text.inputType) === 3)
      fail("此文字附加费用类型尚未开放");
    authoredMoney(text.characterPrice);
    const free = Number(text.characterFreeLimit ?? 0);
    if (!Number.isInteger(free) || free < 0 || free > 2000) fail("免费字符数量配置无效");
  }
  if (feeFlag(base.priceOn)) {
    if (layer.type !== "option") fail("此选项附加费用类型尚未开放");
    const categoryId = positiveId(record(base.category).value);
    const matches = resources
      .map(record)
      .filter((r) => positiveId(r.id) === categoryId && r.category_type === "additional_options");
    if (!categoryId || matches.length !== 1) fail("附加费用选项分类无效");
    const allowed = new Set(
      objects(matches[0].list, MAX_RUNTIME_ASSETS, "附加费用选项").map((r) => positiveId(r.id)),
    );
    const prices = objects(record(base.price).value, 500, "选项附加费用");
    const seen = new Set<number>();
    for (const price of prices) {
      const id = positiveId(price.id);
      if (!id || !allowed.has(id) || seen.has(id)) fail("附加费用选项编号无效或重复");
      seen.add(id);
      authoredMoney(price.price);
    }
  }
}
const dangerous =
  /^(?:api[_-]?key|password|secret|authorization|credential|access[_-]?token|session[_-]?token)$/i;

/** Same canonical JSON hash rule is documented and implemented by the host
 * consumer. Bounded traversal refuses raw credentials or executable values. */
export function canonicalRuntimeJson(value: unknown): string {
  let nodes = 0;
  const walk = (item: unknown, depth: number): unknown => {
    if (depth > 64 || ++nodes > 400_000) fail("POD 运行时数据结构过深或过大");
    if (item === null || typeof item === "boolean" || typeof item === "string") return item;
    if (typeof item === "number" && Number.isFinite(item)) return item;
    if (Array.isArray(item)) return item.map((child) => walk(child, depth + 1));
    if (item && typeof item === "object") {
      const keys = Object.keys(item).sort();
      if (
        keys.some(
          (key) => ["__proto__", "constructor", "prototype"].includes(key) || dangerous.test(key),
        )
      )
        fail("运行时配置含不允许的字段");
      return Object.fromEntries(
        keys
          .filter((key) => (item as Data)[key] !== undefined)
          .map((key) => [key, walk((item as Data)[key], depth + 1)]),
      );
    }
    return fail("运行时配置不是 JSON 数据");
  };
  const json = JSON.stringify(walk(value, 0));
  if (Buffer.byteLength(json) > MAX_RUNTIME_JSON) fail("运行时配置超过大小限制");
  return json;
}
export function runtimeRevision(payload: unknown) {
  return createHash("sha256").update(canonicalRuntimeJson(payload)).digest("hex");
}

const mimeExtensions: Record<RuntimeAsset["mime"], string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "font/woff": "woff",
  "font/woff2": "woff2",
  "font/ttf": "ttf",
  "font/otf": "otf",
};
export function runtimeAssetExtension(mime: string) {
  return mimeExtensions[mime as RuntimeAsset["mime"]];
}

/** Known media reference fields in the renderer document. No arbitrary
 * third-party requests, data URLs, raw SVG or escaped path traversals. */
const refKeys = new Set([
  "url",
  "image",
  "imageUrl",
  "image_url",
  "thumbnailUrl",
  "previewImageUrl",
  "thumb_image",
  "thumb_image_url",
  "origin_url",
  "src",
  "href",
  "fontUrl",
  "font_url",
  "url_append",
  "backgroundUrl",
  "libraryShapeUrl",
  "uploadShapeUrl",
  "markerIcon",
  "original_img_url",
  "__uploaded_url",
  "__url",
  "snapshot",
  "valueImageUrl",
  "valueImageNameUrl",
  "valueImagePreviewUrl",
]);
const listKeys = new Set(["galleryUrls", "images", "imagePool", "img_pool", "__char_urls"]);
const localRef = (value: string) =>
  /^\/(?:api\/(?:customization\/)?(?:media|google-font|v1\/assets|v1\/fonts\/google\/assets)\/|pod-(?:demo|assets|shapes|fonts|upload)\/)[A-Za-z0-9._/-]+$/.test(
    value,
  ) &&
  !value.includes("..") &&
  !value.includes("//");
export function collectRuntimeAssets(campaign: unknown): string[] {
  const found = new Set<string>();
  function add(value: unknown) {
    if (typeof value !== "string" || !value) return;
    if (!localRef(value)) fail("运行时限定可授权的本地图片和字体；来源包含未支持的资源地址");
    found.add(value);
    if (found.size > MAX_RUNTIME_ASSETS) fail("运行时资源数量超限");
  }
  function walk(value: unknown, key?: string) {
    if (typeof value === "string") {
      if (
        key &&
        /^(?:fill|stroke|shadowColor|backgroundColor|background_color|color|fontFamily)$/i.test(
          key,
        ) &&
        /url\s*\(|@import|[{}<>]/i.test(value)
      )
        fail("运行时样式包含不允许的外部引用");
      if (key && refKeys.has(key)) add(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        if (key && listKeys.has(key) && typeof item === "string") add(item);
        else walk(item);
      }
      return;
    }
    if (value && typeof value === "object") {
      if (key === "maps")
        for (const [slot, item] of Object.entries(value))
          if (
            [
              "baseColor",
              "normal",
              "height",
              "roughness",
              "metallic",
              "occlusion",
              "emission",
              "opacity",
            ].includes(slot)
          )
            add(item);
      for (const [child, item] of Object.entries(value)) walk(item, child);
    }
  }
  walk(campaign);
  return [...found].sort();
}

function selectedCampaign(
  raw: unknown,
  requested: number,
  allowDesignOnly = false,
): CampaignDetail {
  // Canonicalization also enforces the structural/byte limits before inspecting.
  const source = record(JSON.parse(canonicalRuntimeJson(raw)));
  if (source.published !== true) fail("只允许已发布 POD 活动，不能导出草稿");
  integer(source.id, "活动");
  const products = objects(source.products, 100, "活动商品");
  const matches = products.filter((product) => Number(product.productId) === requested);
  if (matches.length !== 1) fail("活动与 POD 商品编号不匹配");
  const product = matches[0],
    detail = record(product.product);
  if (integer(detail.id, "商品") !== requested || detail.enabled !== true) fail("POD 商品不可用");
  objects(detail.optionGroups, 100, "商品规格组");
  objects(detail.variants, 150, "商品规格");
  if (
    !Array.isArray(detail.galleryUrls) ||
    detail.galleryUrls.some((url) => typeof url !== "string")
  )
    fail("商品图库无效");
  objects(product.mockups, 100, "本地样机");
  if (optionalObjects(source.additionalProducts, 100, "附加商品").length)
    fail("附加商品尚不支持此预览桥接");
  if (
    !Array.isArray(product.mockups) ||
    (!allowDesignOnly && !product.mockups.length) ||
    product.mockups.length > 100
  )
    fail("缺少本地样机");
  const prints = objects(product.printAreas, 100, "打印区域");
  if (!prints.length) fail("缺少已发布设计");
  const arts = new Set<number>();
  const boundSkuIds = new Set(
    optionalObjects(detail.variants, 150, "商品规格").map((sku) => integer(sku.id, "规格")),
  );
  for (const area of prints) {
    const art = record(area.artwork),
      artId = integer(art.id, "设计");
    if (integer(area.artworkId, "打印区域") !== artId || arts.has(artId) || art.published !== true)
      fail("打印区域关联设计不完整或未发布");
    arts.add(artId);
    if (
      Array.isArray(area.skuIds) &&
      area.skuIds.some((id) => !boundSkuIds.has(integer(id, "打印规格")))
    )
      fail("打印区域规格关联失效");
    if (
      !Number.isFinite(Number(art.width)) ||
      !Number.isFinite(Number(art.height)) ||
      Number(art.width) < 1 ||
      Number(art.height) < 1 ||
      Number(art.width) > 12000 ||
      Number(art.height) > 12000
    )
      fail("设计尺寸无效");
    const document = record(art.document);
    if (document.version !== 1) fail("不支持的 POD 文档版本");
    const templates = objects(document.simpleTemplates ?? document.templates, 100, "设计模板");
    if (!templates.length) fail("设计缺少模板");
    const templateIds = new Set<number>();
    for (const template of templates) {
      authoredMoney(template.custom_price, true);
      const tid = integer(template.tid ?? template.id, "模板");
      if (templateIds.has(tid)) fail("模板编号重复");
      templateIds.add(tid);
      const layers = objects(template.layers, 500, "设计图层");
      const layerIds = new Set<number>();
      const layerMap = new Map<number, Data>();
      for (const layer of layers) {
        const id = integer(layer.layer_id ?? layer.id, "图层");
        if (layerIds.has(id)) fail("图层编号重复");
        layerIds.add(id);
        layerMap.set(id, layer);
        const tools = record(layer.tools);
        for (const name of ["left", "top", "width", "height", "angle", "fontSize"]) {
          const v = tools[name];
          if (
            v != null &&
            (!Number.isFinite(Number(v)) ||
              Math.abs(Number(v)) > 1_000_000 ||
              (["width", "height", "fontSize"].includes(name) && Number(v) < 0))
          )
            fail("图层几何超出有效范围");
        }
        if (typeof tools.fontFamily === "string" && /[\u0000-\u001f{};'"\\]/.test(tools.fontFamily))
          fail("字体名称无效");
        const p = record(layer.property),
          image = record(p.individuation_image);
        if (
          !["image", "text", "paragraph", "option", "color", "group"].includes(String(layer.type))
        )
          fail("运行时预览暂不支持该图层类型（上传/地图/音乐/外部服务等）");
        if (layer.type === "image" && ![0, 1, 2, 4].includes(Number(image.option ?? 0))) {
          if (!isNativeBuyerUploadLayer(layer))
            fail("运行时预览暂不支持此上传方式、地图或外部图片服务");
        }
        validateAuthoredFees(layer, Array.isArray(art.resources) ? art.resources : []);
        if (flag(record(p.imageUpload).useCutOut)) fail("不支持外部去背景服务");
      }
      for (const [id, layer] of layerMap) {
        const seen = new Set([id]);
        let parent = Number(layer.pid || 0);
        while (parent) {
          if (seen.has(parent)) fail("图层分组循环");
          seen.add(parent);
          const p = layerMap.get(parent);
          if (!p || p.type !== "group") fail("图层分组引用无效");
          parent = Number(p.pid || 0);
        }
      }
    }
  }
  // Keep exact published renderer data for the selected product, not the
  // simplified adapter projection. No other products or draft records.
  return {
    ...source,
    products: [product],
    primaryProductId: requested,
    artworkNames: prints.map((p) => String(record(p.artwork).name ?? "")),
  } as unknown as CampaignDetail;
}
/** MiShop design-only preview uses the same native structural checks, without
 * introducing a fictitious merchant mockup or a second commerce object. */
export function validateNativePreviewCampaign(raw: unknown, productId: number): CampaignDetail {
  return selectedCampaign(raw, integer(productId, "商品"), true);
}
function checkedAssets(raw: unknown, refs: string[]): RuntimeAsset[] {
  const assets = objects(raw, MAX_RUNTIME_ASSETS, "本地授权资源清单");
  const bySource = new Map<string, RuntimeAsset>();
  let total = 0;
  for (const a of assets) {
    const source = typeof a.source === "string" ? a.source : "";
    const sha256 = typeof a.sha256 === "string" ? a.sha256 : "";
    const mime = typeof a.mime === "string" ? a.mime : "";
    const ext = runtimeAssetExtension(mime);
    const bytes = Number(a.bytes);
    if (
      !localRef(source) ||
      !ext ||
      !/^[a-f0-9]{64}$/.test(sha256) ||
      a.file !== sha256 + "." + ext ||
      !Number.isSafeInteger(bytes) ||
      bytes < 1 ||
      bytes > MAX_RUNTIME_ASSET_BYTES ||
      bySource.has(source)
    )
      fail("本地授权资源记录无效");
    total += bytes;
    if (total > MAX_RUNTIME_TOTAL_BYTES) fail("授权资源总大小超限");
    bySource.set(source, {
      source,
      file: a.file as string,
      sha256,
      mime: mime as RuntimeAsset["mime"],
      bytes,
    });
  }
  if (refs.length !== bySource.size || refs.some((ref) => !bySource.has(ref)))
    fail("授权资源清单必须完整对应发布设计，不能缺失或混入其他文件");
  return refs.map((ref) => bySource.get(ref)!);
}
export function buildRuntimeArtifact(
  raw: unknown,
  podProductId: number,
  assets: unknown,
): PodRuntimeArtifact {
  const campaign = selectedCampaign(raw, integer(podProductId, "商品"));
  const manifest = checkedAssets(assets, collectRuntimeAssets(campaign));
  const payload = {
    kind: POD_RUNTIME_KIND,
    version: POD_RUNTIME_VERSION,
    profile: "native-preview" as const,
    campaignId: campaign.id,
    podProductId,
    campaign,
    assets: manifest,
  };
  return { ...payload, designRevision: runtimeRevision(payload) };
}
export function validateRuntimeArtifact(raw: unknown): PodRuntimeArtifact {
  const item = record(raw);
  if (
    item.kind !== POD_RUNTIME_KIND ||
    item.version !== POD_RUNTIME_VERSION ||
    item.profile !== "native-preview"
  )
    fail("未知 POD 运行时协议");
  if (
    Object.keys(item).some(
      (k) =>
        ![
          "kind",
          "version",
          "profile",
          "campaignId",
          "podProductId",
          "designRevision",
          "campaign",
          "assets",
        ].includes(k),
    )
  )
    fail("运行时文件包含未知字段");
  const rebuilt = buildRuntimeArtifact(
    item.campaign,
    integer(item.podProductId, "商品"),
    item.assets,
  );
  if (item.campaignId !== rebuilt.campaignId || item.designRevision !== rebuilt.designRevision)
    fail("运行时活动标识或版本摘要不一致");
  return rebuilt;
}
/** The native buyer components receive the same document, with only their
 * authorized local image/font references remapped to the preview asset route. */
export function runtimeCampaignForRenderer(artifact: PodRuntimeArtifact): CampaignDetail {
  const assets = new Map(
    artifact.assets.map((asset) => [asset.source, "/runtime-assets/" + asset.file]),
  );
  const walk = (value: unknown, key?: string): unknown => {
    if (typeof value === "string" && key && refKeys.has(key)) return assets.get(value) ?? value;
    if (Array.isArray(value))
      return value.map((item) =>
        key && listKeys.has(key) && typeof item === "string"
          ? (assets.get(item) ?? item)
          : walk(item),
      );
    if (value && typeof value === "object")
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, k)]));
    return value;
  };
  return walk(artifact.campaign) as CampaignDetail;
}
export function validateRuntimeSku(
  artifact: PodRuntimeArtifact,
  value: unknown,
): number | undefined {
  const product = artifact.campaign.products[0].product!;
  if (!product.variants.length) {
    if (value != null && value !== "" && Number(value) !== product.baseVariant?.id)
      fail("该商品不含指定规格");
    return value == null || value === "" ? undefined : Number(value);
  }
  const sku = integer(value, "POD 规格");
  if (!product.variants.some((variant) => variant.id === sku && variant.enabled))
    fail("POD 规格不可用");
  return sku;
}

/** Reuse the same order condition evaluator and resource resolution code used
 * by native checkout. This validates only preview answers, never a raster,
 * purchase price, inventory, authorization or a print proof. */
export function validateRuntimeSelection(
  artifact: PodRuntimeArtifact,
  raw: unknown,
): RuntimeValidation {
  const selection = record(JSON.parse(canonicalRuntimeJson(raw)));
  if (
    selection.version !== 1 ||
    selection.campaignId !== artifact.campaignId ||
    selection.podProductId !== artifact.podProductId ||
    selection.designRevision !== artifact.designRevision
  )
    fail("预览版本或商品绑定已变更");
  const sku = validateRuntimeSku(artifact, selection.podSkuId);
  const product = artifact.campaign.products[0];
  const areas = product.printAreas.filter(
    (area) =>
      !product.variantArtworkConnectionEnabled ||
      !area.skuIds?.length ||
      (sku !== undefined && area.skuIds.includes(sku)),
  );
  const designs = objects(selection.designs, 100, "定制设计");
  if (!areas.length || designs.length !== areas.length) fail("预览缺失当前规格对应的设计");
  const seenArtwork = new Set<number>();
  const report: RuntimeValidation["designs"] = [];
  for (const design of designs) {
    const artworkId = integer(design.artworkId, "设计");
    if (seenArtwork.has(artworkId)) fail("预览设计重复");
    seenArtwork.add(artworkId);
    const art = areas.find((area) => area.artworkId === artworkId)?.artwork;
    if (!art) fail("预览设计与发布活动不匹配");
    const templateId = integer(design.templateId, "模板");
    const templates = objects(art.document.simpleTemplates ?? art.document.templates, 100, "模板");
    const template = templates.find((t) => Number(t.tid ?? t.id) === templateId);
    if (!template) fail("预览模板与已发布设计不匹配");
    const links =
      product.variantArtworkConnections ?? artifact.campaign.templateVariantConnections ?? [];
    if (sku !== undefined && links.length) {
      const matching = links.filter((link) => Array.isArray(link.skus) && link.skus.includes(sku));
      if (matching.length && !matching.some((link) => Number(link.tid) === templateId))
        fail("预览模板与所选规格不匹配");
    }
    const layers = objects(template.layers, 500, "图层");
    const resources = objects(art.resources, MAX_RUNTIME_ASSETS, "资源池");
    const notes = objects(design.answers, 500, "定制答案").map((answer) => ({
      layer_id: integer(answer.layerId, "答案图层"),
      layer_type: String(answer.layerType),
      write: record(answer.value),
    }));
    const byLayer = new Map(layers.map((layer) => [Number(layer.layer_id ?? layer.id), layer]));
    const seen = new Set<number>();
    for (const note of notes) {
      const layer = byLayer.get(note.layer_id);
      if (!layer || seen.has(note.layer_id) || layer.type !== note.layer_type)
        fail("定制答案与发布图层不匹配");
      seen.add(note.layer_id);
      if (isNativeBuyerUploadLayer(layer)) {
        if (!validUploadAnswer(layer, note.write)) fail("上传答案必须是有效的授权图片编号");
      } else if (note.write.uploadId !== undefined || note.write.placement !== undefined)
        fail("此图层不支持顾客上传图片");
      if (!["text", "paragraph", "image", "option", "color"].includes(note.layer_type))
        fail("不支持的预览答案类型");
    }
    const nodes = orderConditionNodes(layers, notes, resources);
    const result = evaluateConditions(nodes);
    const nodeMap = new Map(nodes.map((node) => [node.id, node]));
    const noteMap = new Map(notes.map((note) => [note.layer_id, note]));
    for (const note of notes) {
      const node = nodeMap.get(note.layer_id);
      if (!node?.hasForm || !result.get(note.layer_id)?.form)
        fail("答案包含不满足条件的隐藏或非个性化图层");
      if (node.validChoices && note.write.id !== undefined && node.choice === undefined)
        fail("定制选项不属于已发布资源池");
      const layer = byLayer.get(note.layer_id)!,
        p = record(layer.property);
      if (note.layer_type === "text" || note.layer_type === "paragraph") {
        resolveNativeTextChoices(layer, resources, note.write);
        const config = record(
          note.layer_type === "text" ? p.individuation_text : p.individuation_paragraph,
        );
        const text = node.text ?? "";
        const limit = Number(config.inputLimit || 2000);
        if (text.length > Math.min(limit, 2000)) fail("预览文字超出长度限制");
      }
    }
    for (const layer of layers) {
      const id = Number(layer.layer_id ?? layer.id);
      if (
        result.get(id)?.form &&
        missingRequiredConditionAnswer(layer, nodeMap.get(id), noteMap.get(id))
      )
        fail("请填写当前条件下的必填定制字段");
    }
    report.push({
      artworkId,
      templateId,
      activeFormLayerIds: nodes
        .filter((node) => result.get(node.id)?.form && node.hasForm)
        .map((node) => node.id),
      visibleCanvasLayerIds: nodes
        .filter((node) => result.get(node.id)?.canvas && !["group", "option"].includes(node.type))
        .map((node) => node.id),
    });
  }
  return { ok: true, previewOnly: true, designs: report };
}

import { createHash } from "node:crypto";
import type { CustomizationSnapshot } from "@/types/customization";

/** Serializable, read-only projection of the supported published POD subset.
 * MiShop owns authentication, SKU inventory, price and checkout. This adapter
 * only describes personalized design inputs, never fulfillment or print proof. */
export interface PodCustomizationInput {
  version: 1;
  campaignId: number;
  podProductId: number;
  designRevision: string;
  selections: Record<string, string>;
}
export type PodCustomizationSnapshot = CustomizationSnapshot;
export interface PodChoice {
  value: string;
  label: string;
  imageUrl?: string;
}
export interface PodField {
  key: string;
  label: string;
  kind: "text" | "choice";
  required: boolean;
  defaultValue: string;
  maxLength?: number;
  allowEmoji?: boolean;
  options?: PodChoice[];
}
export interface PodPreviewLayer {
  id: string;
  kind: "text" | "image" | "color";
  left: number;
  top: number;
  width: number;
  height: number;
  angle: number;
  originX: "left" | "center";
  originY: "top" | "center";
  opacity: number;
  fieldKey?: string;
  text?: string;
  fill?: string;
  fontSize?: number;
  fontFamily?: string;
  align?: "left" | "center" | "right";
  imageUrl?: string;
}
export interface PodPreviewDesign {
  artworkId: number;
  templateId: number;
  name: string;
  width: number;
  height: number;
  layers: PodPreviewLayer[];
}
export interface PodProjection {
  version: 1;
  campaignId: number;
  podProductId: number;
  designRevision: string;
  title: string;
  fields: PodField[];
  designs: PodPreviewDesign[];
  limitations: string[];
  purchasable: boolean;
}
type ProjectionResult =
  | { ok: true; projection: PodProjection }
  | { ok: false; message: string; unsupported: string[] };
type ValidationResult =
  | { ok: true; snapshot: CustomizationSnapshot }
  | { ok: false; message: string };
type Data = Record<string, unknown>;
type Assets = Readonly<Record<string, string>>;
class Unsupported extends Error {}

const object = (value: unknown): Data =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Data) : {};
const own = (value: Data, key: string) => Object.prototype.hasOwnProperty.call(value, key);
function rows(value: unknown, maximum: number, field: string): Data[] {
  if (
    !Array.isArray(value) ||
    value.length > maximum ||
    value.some((item) => !item || typeof item !== "object" || Array.isArray(item))
  )
    throw new Unsupported(field + " 数据格式无效或超限");
  return value as Data[];
}
function optionalRows(value: unknown, maximum: number, field: string): Data[] {
  return value == null ? [] : rows(value, maximum, field);
}
function positiveId(value: unknown): number {
  const id =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+$/.test(value)
        ? Number(value)
        : NaN;
  if (!Number.isSafeInteger(id) || id <= 0) throw new Unsupported("源资源编号无效");
  return id;
}
function finite(value: unknown, field: string, min = -100_000, max = 100_000) {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : NaN;
  if (!Number.isFinite(n) || n < min || n > max) throw new Unsupported(field + " 数值无效");
  return n;
}
function numberOr(value: unknown, fallback: number, field: string) {
  return value == null ? fallback : finite(value, field);
}
function label(value: unknown, fallback: string, max = 120) {
  const safe =
    typeof value === "string"
      ? Array.from(value, (c) => {
          const n = c.charCodeAt(0);
          return n < 32 || n === 127 ? " " : c;
        })
          .join("")
          .trim()
      : "";
  if (safe.length > max) throw new Unsupported("定制标题过长");
  return safe || fallback;
}
function flag(value: unknown) {
  return value === true || value === 1 || value === "1" || value === "true";
}
function has(value: unknown) {
  return (
    value !== undefined &&
    value !== null &&
    value !== "" &&
    value !== false &&
    value !== 0 &&
    value !== "0"
  );
}
function nonEmptyArray(value: unknown) {
  return Array.isArray(value) && value.length > 0;
}
function unsupported(message: string): never {
  throw new Unsupported(message);
}
function safeColor(value: unknown, fallback: string): string {
  const color = typeof value === "string" && value ? value : fallback;
  if (
    color === "transparent" ||
    /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color)
  )
    return color;
  unsupported("复杂颜色/渐变暂不支持");
}
/** Never use a POD URL directly in the MiShop browser. Only admin-provisioned
 * same-origin raster assets explicitly named in the binding can be rendered. */
function hostRaster(value: unknown, assets?: Assets) {
  if (typeof value !== "string" || !assets || !own(assets, value)) return undefined;
  const url = assets[value];
  return typeof url === "string" &&
    /^\/[A-Za-z0-9_/-]+(?:\.[A-Za-z0-9_-]+)*\.(?:png|jpe?g|webp|avif)$/i.test(url) &&
    !url.startsWith("//") &&
    !url.includes("//") &&
    !url.includes("..")
    ? url
    : undefined;
}
function stableJson(value: unknown): string {
  let nodes = 0;
  const walk = (item: unknown, depth: number): unknown => {
    if (depth > 64 || ++nodes > 160_000) unsupported("POD 文档结构过深或过大");
    if (item === null || typeof item === "string" || typeof item === "boolean") return item;
    if (typeof item === "number" && Number.isFinite(item)) return item;
    if (Array.isArray(item)) return item.map((child) => walk(child, depth + 1));
    if (item && typeof item === "object") {
      const keys = Object.keys(item).sort();
      if (keys.some((key) => ["__proto__", "constructor", "prototype"].includes(key)))
        unsupported("POD 文档包含非法对象键");
      return Object.fromEntries(
        keys
          .filter((key) => (item as Data)[key] !== undefined)
          .map((key) => [key, walk((item as Data)[key], depth + 1)]),
      );
    }
    unsupported("POD 文档不是有效 JSON");
  };
  return JSON.stringify(walk(value, 0));
}

function categoryOptions(
  resources: Data[],
  value: unknown,
  images: boolean,
  assets?: Assets,
): PodChoice[] {
  const id = positiveId(value);
  const category = resources.find((row) => Number(row.id) === id);
  if (!category) unsupported("定制选项资源未包含在发布快照");
  if (category.has_child === true || category.has_child === 1)
    unsupported("多级剪贴画分类暂不支持");
  const list = rows(category.list, 250, "定制选项");
  if (!list.length) unsupported("定制选项为空");
  const seen = new Set<string>();
  return list.map((option) => {
    const value = String(positiveId(option.id));
    if (seen.has(value)) unsupported("定制选项编号重复");
    seen.add(value);
    if (images) {
      const imageUrl = hostRaster(option.image_url || option.image, assets);
      if (!imageUrl) unsupported("剪贴画还未同步至商城本地授权图片");
      return { value, label: label(option.name || option.origin_name, "选项 " + value), imageUrl };
    }
    return { value, label: label(option.name || option.origin_name, "选项 " + value) };
  });
}
function choiceField(
  key: string,
  title: string,
  setting: Data,
  options: PodChoice[],
  defaultId: unknown,
): PodField {
  const defaultValue =
    defaultId == null || defaultId === "" || defaultId === 0 ? "" : String(positiveId(defaultId));
  if (defaultValue && !options.some((option) => option.value === defaultValue))
    unsupported("默认定制选项不存在");
  return {
    key,
    label: title,
    kind: "choice",
    required: flag(setting.requiredOn),
    defaultValue,
    options,
  };
}

function projectArtwork(
  art: Data,
  assets?: Assets,
): { design: PodPreviewDesign; fields: PodField[] } {
  const artworkId = positiveId(art.id);
  if (art.published !== true) unsupported("关联设计不在已发布状态");
  const document = object(art.document);
  if (document.version !== 1) unsupported("不支持此设计文档版本");
  if (nonEmptyArray(document.simpleTemplates) || nonEmptyArray(document.imagePool))
    unsupported("旧版模板/图片池暂不支持");
  const templates = rows(document.templates, 100, "设计模板");
  if (templates.length !== 1) unsupported("多模板切换暂不支持，不能将部分模板用于交易");
  const template = templates[0];
  if (has(template.custom_price) && finite(template.custom_price, "模板费用", 0) > 0)
    unsupported("定制加价尚未同步商城");
  const templateId = positiveId(template.tid ?? template.id);
  const width = finite(art.width, "设计宽度", 1, 12000),
    height = finite(art.height, "设计高度", 1, 12000);
  const resources = optionalRows(art.resources, 500, "设计资源");
  const layers = rows(template.layers, 300, "图层");
  const ids = new Set<number>(),
    indexes = new Set<number>();
  const byId = new Map<number, Data>();
  for (const layer of layers) {
    const id = positiveId(layer.layer_id ?? layer.id);
    const z = finite(layer.index_layer, "图层层级", 0);
    if (ids.has(id) || indexes.has(z)) unsupported("图层编号或层级重复");
    ids.add(id);
    indexes.add(z);
    byId.set(id, layer);
  }
  const fields: { field: PodField; index: number; layerId: number }[] = [];
  const preview: PodPreviewLayer[] = [];
  const ordered = [...layers].sort((a, b) => Number(a.index_layer) - Number(b.index_layer));
  for (const layer of ordered) {
    const layerId = positiveId(layer.layer_id ?? layer.id);
    const tools = object(layer.tools),
      property = object(layer.property);
    const title = label(layer.title, "图层 " + layerId);
    const key = "a" + artworkId + ":t" + templateId + ":l" + layerId;
    if (Object.keys(object(property.condition)).length)
      unsupported(title + "：条件联动尚未接入商城投影");
    if (has(object(property.anotherLayer).layer) || nonEmptyArray(layer.multiple_control))
      unsupported(title + "：图层共享/多重控制暂不支持");
    let pid = numberOr(layer.pid, 0, "父图层"),
      guard = 0;
    while (pid !== 0) {
      if (++guard > layers.length) unsupported("图层分组循环");
      const parent = byId.get(pid);
      if (!parent || parent.type !== "group" || parent.visible === false)
        unsupported("不可用的父图层");
      pid = numberOr(parent.pid, 0, "父图层");
    }
    if (layer.visible === false) continue;
    if (layer.type === "group") continue; // POD groups are flat painter-order containers.
    const formIndex = numberOr(layer.index_preview, Number(layer.index_layer), "表单排序");
    if (layer.type === "option") {
      const setting = object(property.base_option),
        category = object(setting.category);
      if (flag(setting.priceOn)) unsupported(title + "：定制收费暂不支持");
      const options = categoryOptions(resources, category.value, false, assets);
      fields.push({
        field: choiceField(
          key,
          label(setting.text, title),
          setting,
          options,
          category.valueDefault,
        ),
        index: formIndex,
        layerId,
      });
      continue;
    }
    if (!["image", "text", "color"].includes(String(layer.type)))
      unsupported(title + "：图层类型 " + String(layer.type) + " 暂不支持");
    if (
      ["shadowEnabled", "strokeEnable", "curveEnable", "skewEnable", "flipX", "flipY"].some((key) =>
        flag(tools[key]),
      ) ||
      Object.keys(object(tools.__reposition)).length > 0 ||
      Object.keys(object(tools.clipart_reposition)).length > 0 ||
      Object.keys(object(tools.grouped_reposition)).length > 0 ||
      (tools.scaleX != null && Number(tools.scaleX) !== 1) ||
      (tools.scaleY != null && Number(tools.scaleY) !== 1)
    )
      unsupported(title + "：遮罩、变形、描边或重新定位暂不支持");
    const w = finite(tools.width, "图层宽度", 0, 24000),
      h = finite(tools.height, "图层高度", 0, 24000);
    const angle = numberOr(tools.angle, 0, "图层旋转");
    const opacity = layer.type === "image" ? numberOr(tools.opacity, 1, "图层透明度") : 1;
    if (opacity < 0 || opacity > 1) unsupported("图层透明度无效");
    let left = finite(tools.left, "图层位置"),
      top = finite(tools.top, "图层位置");
    const base: PodPreviewLayer = {
      id: key,
      kind: layer.type as PodPreviewLayer["kind"],
      left,
      top,
      width: w,
      height: h,
      angle,
      originX: "left",
      originY: "top",
      opacity,
    };
    if (layer.type === "text") {
      const setting = object(property.individuation_text),
        baseText = object(property.base_text);
      if (has(baseText.option) && Number(baseText.option) !== 1)
        unsupported(title + "：共享文字暂不支持");
      if (
        flag(baseText.scaleOn) ||
        flag(setting.priceOn) ||
        flag(setting.layerToggleOn) ||
        flag(setting.inputFontChangeOn) ||
        flag(setting.inputColorChangeOn) ||
        flag(setting.presuffixAuto) ||
        has(setting.frontText) ||
        has(setting.suffixText) ||
        has(baseText.backgroundEnabled) ||
        has(tools.letterSpacing) ||
        has(tools.fontUrl)
      )
        unsupported(title + "：自动缩放、收费、前后缀或自定义字体/文字效果暂不支持");
      const fontFamily = label(tools.fontFamily, "Arial", 80);
      if (
        !/^(Arial|Helvetica|Times New Roman|Georgia|Verdana|Tahoma|Courier New|sans-serif|serif|monospace|system-ui)$/i.test(
          fontFamily,
        )
      )
        unsupported(title + "：字体未同步到商城");
      const align = tools.textAlign ?? "center";
      if (align !== "left" && align !== "center" && align !== "right")
        unsupported(title + "：文字对齐暂不支持");
      // Native normalization transforms text left/right origin into a center
      // anchor; a source center anchor must not be shifted a second time.
      if (tools.originX === "left" || tools.originX === "right") {
        if (angle !== 0) unsupported(title + "：旧版旋转文字原点暂不支持");
        left += tools.originX === "left" ? w / 2 : -w / 2;
      } else if (tools.originX != null && tools.originX !== "center")
        unsupported(title + "：文字原点无效");
      const text =
        typeof tools.text === "string"
          ? tools.text
          : typeof baseText.text === "string"
            ? baseText.text
            : "";
      if (text.length > 2000) unsupported(title + "：默认文字过长");
      const mode = numberOr(setting.option, 0, "文字个性化类型");
      if (mode !== 0 && mode !== 1) unsupported(title + "：文字个性化类型暂不支持");
      if (mode === 1) {
        if (
          numberOr(setting.inputType, 1, "文字输入类型") !== 1 ||
          ![0, 1].includes(numberOr(setting.inputParse, 0, "文字转换")) ||
          flag(setting.englishOnly) ||
          has(setting.customRegex)
        )
          unsupported(title + "：仅支持普通自由输入文字");
        const limit = numberOr(setting.inputLimit, 2000, "文字长度限制");
        if (limit < 0 || limit > 2000 || !Number.isInteger(limit))
          unsupported(title + "：文字长度限制超出支持范围");
        fields.push({
          field: {
            key,
            label: label(setting.title, title),
            kind: "text",
            required: flag(setting.requiredOn),
            defaultValue: "",
            maxLength: limit || 2000,
            allowEmoji: setting.allowEmoji !== false,
          },
          index: formIndex,
          layerId,
        });
        base.fieldKey = key;
      }
      preview.push({
        ...base,
        left,
        top,
        originX: "center",
        originY: "center",
        text,
        fontFamily,
        fontSize: finite(tools.fontSize, "文字字号", 1, 2400),
        fill: safeColor(tools.fill, "#111111"),
        align,
      });
      continue;
    }
    if (tools.originX === "center" && tools.originY === "center") {
      if (angle !== 0) unsupported(title + "：旧版旋转图片原点暂不支持");
      left -= w / 2;
      top -= h / 2;
    } else if (
      (tools.originX != null && tools.originX !== "left") ||
      (tools.originY != null && tools.originY !== "top")
    )
      unsupported(title + "：图像原点无效");
    if (layer.type === "color") {
      if (numberOr(object(property.base_color).option, 0, "颜色类型") !== 0)
        unsupported(title + "：可变调色暂不支持");
      preview.push({ ...base, left, top, fill: safeColor(tools.fill, "transparent") });
      continue;
    }
    const setting = object(property.individuation_image);
    const mode = numberOr(setting.option, 0, "图像类型");
    if (
      flag(setting.layerToggle) ||
      flag(setting.layerToggleOn) ||
      flag(
        object(property.imageUpload).customShape &&
          object(object(property.imageUpload).customShape).enabled,
      )
    )
      unsupported(title + "：图像开关或蒙版暂不支持");
    if (mode !== 0 && mode !== 1) unsupported(title + "：照片上传、共享图片和多级剪贴画暂不支持");
    if (mode === 0 && opacity === 0) continue;
    const imageUrl = hostRaster(layer.url, assets);
    if (!imageUrl) unsupported(title + "：设计图片尚未同步至商城本地授权文件");
    if (mode === 1) {
      const clipart = object(property.clipart),
        category = object(clipart.category);
      const options = categoryOptions(resources, category.valueCategoryId, true, assets);
      fields.push({
        field: choiceField(
          key,
          label(clipart.title, title),
          clipart,
          options,
          category.valueDefault,
        ),
        index: formIndex,
        layerId,
      });
      base.fieldKey = key;
    }
    preview.push({ ...base, left, top, imageUrl });
  }
  return {
    design: {
      artworkId,
      templateId,
      name: label(art.name, "设计 " + artworkId),
      width,
      height,
      layers: preview,
    },
    // Buyer form order is independent of the painted layer stack.
    fields: fields
      .sort((a, b) => a.index - b.index || a.layerId - b.layerId)
      .map((entry) => entry.field),
  };
}

/** Project only a known, published campaign/product. Unsupported personalization
 * is rejected entirely, never converted into a misleading partial cart item. */
export function projectPodCampaign(
  raw: unknown,
  podProductId: number,
  assets?: Assets,
): ProjectionResult {
  try {
    const campaign = object(raw);
    const campaignId = positiveId(campaign.id);
    if (campaign.published !== true) unsupported("POD 活动尚未发布");
    const products = rows(campaign.products, 100, "活动商品");
    const matches = products.filter((product) => Number(product.productId) === podProductId);
    if (matches.length !== 1) unsupported("POD 商品与商城绑定不一致");
    const selected = matches[0],
      product = object(selected.product);
    if (positiveId(product.id) !== podProductId || product.enabled !== true)
      unsupported("POD 商品不可用");
    if (
      nonEmptyArray(campaign.additionalProducts) ||
      nonEmptyArray(campaign.templateVariantConnections) ||
      flag(selected.variantArtworkConnectionEnabled) ||
      nonEmptyArray(selected.variantArtworkConnections)
    )
      unsupported("附加商品/规格联动需专门同步，暂不允许交易");
    const prints = rows(selected.printAreas, 100, "打印区域");
    if (!prints.length) unsupported("活动没有可定制设计");
    const artworkIds = new Set<number>(),
      fields: PodField[] = [],
      designs: PodPreviewDesign[] = [];
    for (const area of prints) {
      if (nonEmptyArray(area.skuIds)) unsupported("规格相关打印区域尚未绑定商城 SKU");
      const art = object(area.artwork);
      const artworkId = positiveId(area.artworkId);
      if (positiveId(art.id) !== artworkId || artworkIds.has(artworkId))
        unsupported("打印区域关联设计无效或重复");
      artworkIds.add(artworkId);
      if (
        (area.width != null && Number(area.width) !== Number(art.width)) ||
        (area.height != null && Number(area.height) !== Number(art.height))
      )
        unsupported("打印区域存在裁切或尺寸变换，暂不允许交易");
      const result = projectArtwork(art, assets);
      designs.push(result.design);
      fields.push(...result.fields);
    }
    if (!fields.length) unsupported("活动没有受支持的个性化字段");
    if (fields.length > 200 || new Set(fields.map((field) => field.key)).size !== fields.length)
      unsupported("定制字段过多或编号重复");
    const purchasable = !designs.some((design) =>
      design.layers.some((layer) => layer.kind === "image"),
    );
    const projected = {
      version: 1 as const,
      campaignId,
      podProductId,
      title: label(campaign.name, "POD 定制"),
      fields,
      designs,
      purchasable,
      limitations: [
        "商城原生预览仅展示设计画布和受支持的选项，不是商品预览或正式打印文件。",
        "尚未生成生产级打印文件，不可作为履约凭证。",
        ...(!purchasable
          ? ["图片设计仅供预览；授权资源已映射不等于正式打印文件可履约，暂不允许交易。"]
          : []),
      ],
    };
    // Include selected published source content, not merely visible labels:
    // any design change invalidates an older cart snapshot.
    const designRevision = createHash("sha256")
      .update(stableJson({ campaignId, selected, settings: campaign.settings ?? {}, projected }))
      .digest("hex");
    return { ok: true, projection: { ...projected, designRevision } };
  } catch (error) {
    const message = error instanceof Unsupported ? error.message : "POD 发布配置无效";
    return { ok: false, message, unsupported: [message] };
  }
}

/** Server canonicalization ignores client display strings and recomputes every
 * label/value from the immutable projection bound to the host SKU. */
export function validatePodCustomization(
  projection: PodProjection,
  input: unknown,
): ValidationResult {
  const fail = (message: string): ValidationResult => ({ ok: false, message });
  if (!projection.purchasable) return fail("此设计仅支持预览，暂不允许定制交易");
  const value = object(input);
  if (
    Object.keys(value).some(
      (key) =>
        !["version", "campaignId", "podProductId", "designRevision", "selections"].includes(key),
    )
  )
    return fail("定制请求包含未知数据");
  if (
    value.version !== 1 ||
    value.campaignId !== projection.campaignId ||
    value.podProductId !== projection.podProductId ||
    value.designRevision !== projection.designRevision
  )
    return fail("定制设计已经变化，请刷新后重新选择");
  if (!value.selections || typeof value.selections !== "object" || Array.isArray(value.selections))
    return fail("定制选择无效");
  const selections = object(value.selections),
    known = new Set(projection.fields.map((field) => field.key));
  if (Object.keys(selections).some((key) => !known.has(key))) return fail("存在未知定制字段");
  const canonical: Record<string, string> = {},
    display: CustomizationSnapshot["display"] = [];
  for (const field of projection.fields) {
    const raw = own(selections, field.key) ? selections[field.key] : field.defaultValue;
    if (typeof raw !== "string") return fail(field.label + "：输入无效");
    const value = raw;
    if (field.kind === "text") {
      if (value.length > (field.maxLength ?? 2000)) return fail(field.label + "：超出字数限制");
      if (
        Array.from(value).some((c) => {
          const n = c.charCodeAt(0);
          return n < 32 || n === 127;
        })
      )
        return fail(field.label + "：仅支持单行文字");
      if (field.allowEmoji === false && /\p{Extended_Pictographic}/u.test(value))
        return fail(field.label + "：不支持表情符号");
      if (field.required && !value.trim()) return fail("请填写" + field.label);
      canonical[field.key] = value;
      if (value.trim()) display.push({ label: field.label, value });
    } else {
      if (field.required && !value) return fail("请选择" + field.label);
      const option = field.options?.find((option) => option.value === value);
      if (value && !option) return fail(field.label + "：选项不可用");
      canonical[field.key] = value;
      if (option) display.push({ label: field.label, value: option.label });
    }
  }
  const snapshot: CustomizationSnapshot = {
    version: 1,
    campaignId: projection.campaignId,
    podProductId: projection.podProductId,
    designRevision: projection.designRevision,
    selections: canonical,
    display,
    production: structuredClone({ ...projection }),
  };
  if (Buffer.byteLength(JSON.stringify(snapshot)) > 1_000_000)
    return fail("定制快照超出安全大小限制");
  return { ok: true, snapshot };
}

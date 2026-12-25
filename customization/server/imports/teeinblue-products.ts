import type { TeeinblueImportWarning } from "@pod/contracts/api/imports";
import type { Row, State } from "../seed";
import { domain, DomainError } from "../domain.ts";
import type { ICampaignLayer } from "@pod/types/campaign";

const PLACEHOLDER = "/pod-assets/teeinblue-import-placeholder.svg";
const PLACEHOLDER_SIZE = 600;
type RecordValue = Record<string, unknown>;
type Warn = (code: string, item: string, message: string) => void;

function record(value: unknown): RecordValue {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as RecordValue) : {};
}
function boundedRows(value: unknown, limit: number, field: string) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > limit)
    throw new DomainError(`Teeinblue 导入 ${field} 格式无效或数量超过 ${limit}`);
  return value.map(record);
}
function identifier(value: unknown): string | undefined {
  const id =
    typeof value === "number" && Number.isSafeInteger(value) && value > 0
      ? String(value)
      : typeof value === "string"
        ? value.trim()
        : "";
  return /^[A-Za-z0-9_-]{1,80}$/.test(id) ? id : undefined;
}
function ids(value: unknown): string[] {
  const values = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(",")
      : value == null
        ? []
        : [value];
  if (values.length > 500) throw new DomainError("Teeinblue 导入关联规格数量过多");
  return [...new Set(values.map(identifier).filter((id): id is string => !!id))];
}
function label(value: unknown, fallback: string, max = 100) {
  const text =
    typeof value === "string"
      ? value
          .replace(/[\x00-\x1f\x7f]/g, " ")
          .replace(/\s+/g, " ")
          .trim()
      : "";
  return (text || fallback).slice(0, max);
}
function dimensionLabel(value: unknown, fallback: string) {
  return label(value, fallback, 40).replaceAll("/", "∕");
}
function number(value: unknown): number | undefined {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && Math.abs(n) <= 1_000_000 ? n : undefined;
}
function positive(value: unknown): number | undefined {
  const n = number(value);
  return n !== undefined && n > 0 ? n : undefined;
}
function enabled(value: unknown) {
  return value === true || value === 1 || value === "1" || value === "true";
}
function hidden(value: unknown) {
  return value === false || value === 0 || value === "0" || value === "false";
}
function sorted(rows: RecordValue[]) {
  return [...rows].sort((a, b) => (number(a.position) ?? 0) - (number(b.position) ?? 0));
}
function money(value: unknown, item: string, warn: Warn) {
  const n = number(value);
  if (n === undefined || n < 0) {
    warn("PRICE_UNAVAILABLE", item, "未取得有效售价，暂设为 0.00，启用商品前请确认。");
    return "0.00";
  }
  const price = n.toFixed(2);
  if (Math.abs(Number(price) - n) > 0.000001)
    warn("PRICE_ROUNDED", item, "售价保留为两位小数，启用前请核对币种和金额。");
  return price;
}
function opacity(value: unknown) {
  const n = number(value);
  if (n === undefined) return 1;
  return Math.min(1, Math.max(0, n > 1 && n <= 100 ? n / 100 : n));
}
/** Only the authorized asset runner may provide a local URL. Never store a
 * raw vendor URL or infer an asset from its name. */
function localAsset(value: unknown, assetUrls?: ReadonlyMap<string, string>) {
  const local = typeof value === "string" ? assetUrls?.get(value) : undefined;
  return local && /^\/api\/customization\/media\/[\w-]+$/.test(local) ? local : undefined;
}

function localArtworkPreview(value: unknown) {
  return typeof value === "string" &&
    /^\/(?:api\/customization\/media\/[\w-]+|pod-(?:demo|assets)\/[\w.-]+\.svg)$/.test(value)
    ? value
    : PLACEHOLDER;
}

interface ImportedVariant {
  item: string;
  aliases: string[];
  printAreas: string[];
  mockupId?: string;
  color?: string;
  size?: string;
  sku?: string;
  available?: boolean;
  values: string[];
  price: string;
  nativeId?: number;
}
function variants(
  product: RecordValue,
  item: string,
  warn: Warn,
): { dimensions: string[]; rows: ImportedVariant[] } {
  const rows = boundedRows(product.campaign_variants, 100, item + " 规格").map(
    (entry, index): ImportedVariant => {
      const v = record(entry.variant);
      const ref = item + " / 规格 " + (index + 1);
      const color = label(entry.color || v.color, "", 40);
      const size = label(entry.size || v.size, "", 40);
      return {
        item: ref,
        aliases: [
          ...new Set(
            [identifier(entry.variant_id), identifier(v.id), identifier(entry.id)].filter(
              (id): id is string => !!id,
            ),
          ),
        ],
        printAreas: [
          ...new Set([
            ...ids(v.printarea_id),
            ...ids(v.printarea_ids),
            ...ids(entry.printarea_id),
            ...ids(entry.printarea_ids),
          ]),
        ],
        mockupId: identifier(entry.campaign_mockup_id),
        color: color ? dimensionLabel(color, "") : undefined,
        size: size ? dimensionLabel(size, "") : undefined,
        sku: label(v.sku ?? entry.sku, "", 40) || undefined,
        available: v.available === undefined ? undefined : enabled(v.available),
        values: [],
        price: money(v.price ?? entry.price, ref, warn),
      };
    },
  );
  const dimensions: string[] = [];
  if (rows.some((v) => v.color)) dimensions.push("颜色");
  if (rows.some((v) => v.size)) dimensions.push("尺码");
  for (const row of rows) {
    row.values = dimensions.map((d) =>
      d === "颜色" ? (row.color ?? "未指定") : (row.size ?? "未指定"),
    );
    if (row.values.includes("未指定"))
      warn("VARIANT_OPTION_MISSING", row.item, "部分规格值缺失，已使用未指定占位。");
  }
  const duplicate = new Set(rows.map((v) => v.values.join(" / "))).size !== rows.length;
  if (rows.length > 1 && (!dimensions.length || duplicate)) {
    dimensions.push("SKU");
    const used = new Set<string>();
    for (const [index, row] of rows.entries()) {
      let sku = dimensionLabel(row.sku, "规格 " + (index + 1));
      const base = sku.slice(0, 26);
      let suffix = 0;
      while (used.has(sku)) sku = base + " #" + (index + 1) + "-" + ++suffix;
      used.add(sku);
      row.values.push(sku);
    }
    warn(
      "VARIANT_COMBINATION_DISAMBIGUATED",
      item,
      "部分规格没有独立颜色/尺码组合，增加 SKU 维度以保留真实规格关联。",
    );
  }
  return { dimensions, rows };
}

interface Placement {
  left: number;
  top: number;
  width: number;
  height: number;
  angle: number;
}
function placement(value: RecordValue): Placement | undefined {
  const left = number(value.left),
    top = number(value.top);
  const width = positive(value.width),
    height = positive(value.height);
  if (left === undefined || top === undefined || !width || !height) return undefined;
  return {
    left,
    top,
    width,
    height,
    angle: (number(value.rotate ?? value.angle) ?? 0) % 360,
  };
}
function transformed(area: Placement, design: Placement, width: number, height: number): Placement {
  const xScale = area.width / width,
    yScale = area.height / height;
  const designWidth = design.width * xScale,
    designHeight = design.height * yScale;
  const localX = design.left * xScale + designWidth / 2 - area.width / 2;
  const localY = design.top * yScale + designHeight / 2 - area.height / 2;
  const rad = (area.angle * Math.PI) / 180;
  const cx = area.left + area.width / 2 + localX * Math.cos(rad) - localY * Math.sin(rad);
  const cy = area.top + area.height / 2 + localX * Math.sin(rad) + localY * Math.cos(rad);
  return {
    left: cx - designWidth / 2,
    top: cy - designHeight / 2,
    width: designWidth,
    height: designHeight,
    angle: (area.angle + design.angle) % 360,
  };
}
function scalePlacement(p: Placement, scale: number, left: number, top: number): Placement {
  // Letterbox the original mockup's pixel coordinates in the neutral square.
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return {
    left: round(p.left * scale + left),
    top: round(p.top * scale + top),
    width: round(p.width * scale),
    height: round(p.height * scale),
    angle: p.angle,
  };
}
function validPlacement(p: Placement) {
  return (
    Object.values(p).every((n) => Number.isFinite(n) && Math.abs(n) <= 1_000_000) &&
    p.width > 0 &&
    p.height > 0
  );
}
function defaultPlacement(artwork: Row, width: number, height: number): Placement {
  const w = positive(artwork.width) ?? 400,
    h = positive(artwork.high) ?? 400;
  const scale = Math.min((width * 0.6) / w, (height * 0.6) / h);
  return {
    left: (width - w * scale) / 2,
    top: (height - h * scale) / 2,
    width: w * scale,
    height: h * scale,
    angle: 0,
  };
}

interface ArtworkLink {
  areaId: string;
  source: RecordValue;
  artwork: Row;
}

/** Products and draft campaign are created in the caller's transaction,
 * and all native IDs are allocated by the application's own domain. */
export function importProductsAndCampaign(
  state: State,
  config: Record<string, unknown>,
  artworkIds: Map<string, number>,
  warnings: TeeinblueImportWarning[],
  assetUrls?: ReadonlyMap<string, string>,
): { productIds: number[]; campaignId: number } {
  const warn: Warn = (code, item, message) => warnings.push({ code, item, message });
  const products = sorted(boundedRows(config.campaign_products, 25, "商品"));
  if (!products.length) throw new DomainError("Teeinblue 配置没有可导入商品");
  const artworkLinks = sorted(boundedRows(config.campaign_artworks, 250, "设计关联"));
  const campaignProducts: Row[] = [];
  const productIds: number[] = [];
  const knownArtworks = state.records.custom_template || [];
  const linkedSourceAreas = new Set<string>();
  let totalMockups = 0;
  let totalLayers = 0;
  const countLayer = () => {
    if (++totalLayers > 5000) throw new DomainError("Teeinblue 导入样机图层总数超过 5000");
  };

  for (const [index, entry] of products.entries()) {
    const product = record(entry.product);
    const ref = "商品 " + (index + 1);
    const title = label(entry.platform_title || product.title, "Teeinblue 导入商品 " + (index + 1));
    if (typeof product.description === "string" && product.description.trim())
      warn("PRODUCT_DESCRIPTION_OMITTED", ref, "源商品说明未复制到本地；请补充自己的商品文案。");
    const areas = sorted(boundedRows(product.printareas, 100, ref + " 打印区域"));
    const areaById = new Map<string, RecordValue>();
    for (const area of areas) {
      const id = identifier(area.id);
      if (!id || areaById.has(id)) {
        warn("PRINT_AREA_ID_INVALID", ref, "打印区域 ID 缺失或重复，未建立不明确的关联。");
        continue;
      }
      areaById.set(id, area);
    }
    const links: ArtworkLink[] = [];
    for (const source of artworkLinks) {
      const areaId = identifier(source.printarea_id);
      if (!areaId || !areaById.has(areaId)) continue;
      linkedSourceAreas.add(areaId);
      const sourceArtworkId = identifier(source.artwork_id);
      const nativeId = sourceArtworkId && artworkIds.get(sourceArtworkId);
      const artwork = nativeId && knownArtworks.find((row) => row.id === nativeId);
      if (!artwork) {
        warn(
          "ARTWORK_LINK_UNAVAILABLE",
          ref + " / 打印区域 " + areaId,
          "关联设计没有成功导入，需手动关联本地设计。",
        );
        continue;
      }
      links.push({ areaId, source, artwork });
    }
    for (const [areaId] of areaById) {
      if (!links.some((link) => link.areaId === areaId))
        warn(
          "PRINT_AREA_WITHOUT_ARTWORK",
          ref + " / 打印区域 " + areaId,
          "未找到可用本地设计，需手动关联。",
        );
    }

    const variantData = variants(entry, ref, warn);
    const rawMockups = sorted(boundedRows(entry.campaign_mockups, 100, ref + " 样机"));
    totalMockups += rawMockups.length;
    if (totalMockups > 300) throw new DomainError("Teeinblue 导入样机总数超过 300");
    const getMockupAsset = (m: RecordValue) => localAsset(m.url, assetUrls);
    const productImages = [
      ...new Set(rawMockups.map(getMockupAsset).filter((url): url is string => !!url)),
    ];
    if (!productImages.length) productImages.push(PLACEHOLDER);
    if (productImages.length > 30)
      warn(
        "PRODUCT_GALLERY_LIMIT",
        ref,
        "商品底版图库最多保留 30 张本地图片，其他图片保留于活动样机。",
      );
    const args: Row = {
      title,
      image: productImages[0],
      images: productImages.slice(0, 30),
      status: "0",
      stock: 0,
      price: variantData.rows[0]?.price ?? money(product.price, ref, warn),
      content: "",
      variants: variantData.dimensions.length
        ? variantData.rows.map((row) => ({
            name: row.values.join(" / "),
            price: row.price,
            stock: 0,
          }))
        : [],
      variantDimension: variantData.dimensions.join(" / "),
    };
    const native = domain(state, "product", "create", args, true) as Row;
    const productId = Number(native.id);
    productIds.push(productId);
    warn(
      "INVENTORY_UNVERIFIED",
      ref,
      "源页面未提供可靠本地库存与币种，已保留可见数值售价、库存设为 0 并停用商品，需核对后启用。",
    );
    const nativeVariants: Row[] = Array.isArray(native.skuPrice) ? native.skuPrice : [];
    for (const v of variantData.rows) {
      const sku = variantData.dimensions.length
        ? nativeVariants.find(
            (row) => JSON.stringify(row.product_sku_text) === JSON.stringify(v.values),
          )
        : nativeVariants[0];
      if (!sku) throw new DomainError("导入规格与本地生成的规格关联失败");
      v.nativeId = Number(sku.id);
      if (v.available === false) {
        sku.status = "0";
        sku.is_disabled = 1;
        warn(
          "SOURCE_VARIANT_UNAVAILABLE",
          v.item,
          "源页面标记该规格不可用，本地规格停用且库存为 0。",
        );
      }
    }
    const byAlias = new Map<string, Set<number>>();
    for (const variant of variantData.rows)
      for (const alias of variant.aliases) {
        const set = byAlias.get(alias) ?? new Set<number>();
        set.add(variant.nativeId!);
        byAlias.set(alias, set);
      }

    // A local design is one print document even if placed in more than one
    // vendor print area; retain all mockup placements and union SKU links.
    const printByArtwork = new Map<number, Row>();
    const unrestrictedArtwork = new Set<number>();
    const associatedVariants = variantData.rows.some((v) => v.printAreas.length > 0);
    for (const link of links) {
      const artworkId = Number(link.artwork.id);
      const area = areaById.get(link.areaId)!;
      const areaSkuIds = variantData.rows
        .filter((v) => !v.printAreas.length || v.printAreas.includes(link.areaId))
        .map((v) => v.nativeId!);
      const existing = printByArtwork.get(artworkId);
      if (!associatedVariants || !variantData.dimensions.length || !areaSkuIds.length)
        unrestrictedArtwork.add(artworkId);
      if (existing) {
        if (!unrestrictedArtwork.has(artworkId)) {
          existing.sku_ids = [...new Set([...(existing.sku_ids || []), ...areaSkuIds])];
        } else delete existing.sku_ids;
        warn(
          "REUSED_ARTWORK",
          ref + " / 打印区域 " + link.areaId,
          "多个源打印区域引用同一设计；本地复用单个设计文档并保留各样机中的独立位置。",
        );
      } else {
        const id = state.nextId++;
        printByArtwork.set(artworkId, {
          id,
          print_id: id,
          template_id: artworkId,
          sort: printByArtwork.size + 1,
          name: label(area.display_name || area.name, String(link.artwork.name), 100),
          weight: Number(link.artwork.width),
          height: Number(link.artwork.high),
          ...(associatedVariants && variantData.dimensions.length && areaSkuIds.length
            ? { sku_ids: areaSkuIds }
            : {}),
        });
      }
      const areaW = positive(area.width),
        areaH = positive(area.height);
      const design = placement(link.source);
      if (
        !areaW ||
        !areaH ||
        !design ||
        design.left !== 0 ||
        design.top !== 0 ||
        Math.abs(design.width - areaW) > 1 ||
        Math.abs(design.height - areaH) > 1 ||
        design.angle !== 0
      )
        warn(
          "PRINT_ARTWORK_PLACEMENT_APPROXIMATE",
          ref + " / 打印区域 " + link.areaId,
          "源设计在打印区域内存在偏移、缩放或旋转；尽量保留样机位置，本地打印文件仍以设计画布尺寸为准，需人工核对裁切。",
        );
      if (associatedVariants && !areaSkuIds.length)
        warn(
          "PRINT_AREA_SKU_UNAVAILABLE",
          ref + " / 打印区域 " + link.areaId,
          "源规格未关联此打印区域；本地不能表达空规格限制，需手动校验设计和规格关联。",
        );
    }
    if (associatedVariants && variantData.rows.some((v) => !v.printAreas.length))
      warn(
        "VARIANT_PRINT_LINK_MISSING",
        ref,
        "某些规格没有显式打印区域关联，暂对这些规格保留所有可用设计。",
      );

    const images: Row[] = [];
    for (const [mi, mockup] of rawMockups.entries()) {
      const mockupRef = ref + " / 样机 " + (mi + 1);
      const sourceId = identifier(mockup.id);
      const approved = getMockupAsset(mockup);
      const image = approved || PLACEHOLDER;
      const sourceWidth = positive(mockup.width),
        sourceHeight = positive(mockup.height);
      const width = sourceWidth ?? PLACEHOLDER_SIZE,
        height = sourceHeight ?? PLACEHOLDER_SIZE;
      const scale = approved ? 1 : Math.min(PLACEHOLDER_SIZE / width, PLACEHOLDER_SIZE / height);
      const offsetX = approved ? 0 : (PLACEHOLDER_SIZE - width * scale) / 2;
      const offsetY = approved ? 0 : (PLACEHOLDER_SIZE - height * scale) / 2;
      if (!approved)
        warn(
          "MOCKUP_PLACEHOLDER",
          mockupRef,
          "样机图片未下载，使用本地中性占位图；替换真实样机前需核对位置和尺寸。",
        );
      if (!sourceWidth || !sourceHeight)
        warn(
          "MOCKUP_DIMENSIONS_UNKNOWN",
          mockupRef,
          "缺失有效样机图片尺寸，使用 600×600 的安全坐标范围，请手动校正。",
        );
      const related = new Set<number>();
      for (const alias of ids(mockup.variant_ids)) {
        const matches = byAlias.get(alias);
        if (matches?.size === 1) related.add([...matches][0]);
        else
          warn(
            "MOCKUP_VARIANT_UNRESOLVED",
            mockupRef,
            "有样机规格关联无法唯一匹配本地规格，需人工检查。",
          );
      }
      for (const v of variantData.rows)
        if (sourceId && v.mockupId === sourceId) related.add(v.nativeId!);
      const layers: (ICampaignLayer & { position: number })[] = [];
      for (const [pi, source] of sorted(
        boundedRows(mockup.campaign_mockup_printareas, 100, mockupRef + " 打印位置"),
      ).entries()) {
        if (hidden(source.visible) || opacity(source.opacity) === 0) continue;
        const areaId = identifier(source.printarea_id);
        const areaLinks = links.filter((link) => link.areaId === areaId);
        const area = areaId && areaById.get(areaId);
        if (!area || !areaLinks.length) {
          warn(
            "MOCKUP_PRINT_LINK_UNRESOLVED",
            mockupRef + " / 位置 " + (pi + 1),
            "样机打印位置没有可匹配的本地设计，需手动关联。",
          );
          continue;
        }
        if (enabled(source.masked_enable) || enabled(source.perspective_enable))
          warn(
            "MOCKUP_TRANSFORM_UNSUPPORTED",
            mockupRef + " / 位置 " + (pi + 1),
            "源遮罩或透视矩阵未迁移；保留基础矩形和角度，请重新配置遮罩与透视。",
          );
        const outer = placement(source);
        const areaW = positive(area.width),
          areaH = positive(area.height);
        for (const link of areaLinks) {
          const inner = placement(link.source);
          const raw =
            outer && inner && areaW && areaH
              ? transformed(outer, inner, areaW, areaH)
              : (outer ?? defaultPlacement(link.artwork, width, height));
          let rect = scalePlacement(raw, scale, offsetX, offsetY);
          if (!outer || !validPlacement(rect)) {
            warn(
              "MOCKUP_PLACEMENT_FALLBACK",
              mockupRef + " / 位置 " + (pi + 1),
              "打印位置缺失或超出有效范围，已居中摆放本地设计。",
            );
            rect = defaultPlacement(
              link.artwork,
              approved ? width : PLACEHOLDER_SIZE,
              approved ? height : PLACEHOLDER_SIZE,
            );
          }
          countLayer();
          layers.push({
            id: state.nextId++,
            title: String(link.artwork.name),
            visible: true,
            type: "print",
            url: localArtworkPreview(link.artwork.preview_image),
            artwork_id: Number(link.artwork.id),
            rect,
            opacity: opacity(source.opacity),
            position: number(source.position) ?? pi,
          });
        }
      }
      for (const [li, source] of boundedRows(
        mockup.layers,
        100,
        mockupRef + " 叠加图片",
      ).entries()) {
        if (hidden(source.visible) || opacity(source.opacity) === 0) continue;
        const url = localAsset(source.url, assetUrls);
        const raw = placement(source);
        const rect = raw && scalePlacement(raw, scale, offsetX, offsetY);
        if (!url || !rect || !validPlacement(rect)) {
          warn(
            "MOCKUP_OVERLAY_OMITTED",
            mockupRef + " / 图片 " + (li + 1),
            "叠加图片未取得本地文件或有效位置，未复制源地址，请手动补充。",
          );
          continue;
        }
        countLayer();
        layers.push({
          id: state.nextId++,
          title: label(source.name, "叠加图片 " + (li + 1)),
          visible: true,
          type: "image",
          url,
          rect,
          opacity: opacity(source.opacity),
          position: number(source.position) ?? li,
        });
      }
      // Native campaign composites draw arrays in reverse; higher source
      // position is above lower source position, consistent with its config.
      const nativeLayers = layers
        .sort((a, b) => b.position - a.position)
        .map(({ position: _unused21617, ...layer }) => layer);
      if (!nativeLayers.some((layer) => layer.type === "print"))
        warn("MOCKUP_WITHOUT_PRINT", mockupRef, "此样机没有可显示的打印区域，需按需手动关联。");
      images.push({
        id: state.nextId++,
        image,
        image_url: image,
        layers: nativeLayers,
        ...(variantData.dimensions.length && related.size
          ? { sku_ids: [...related].join(",") }
          : {}),
      });
    }
    if (!images.length) {
      if (++totalMockups > 300) throw new DomainError("Teeinblue 导入样机总数超过 300");
      warn("MOCKUP_MISSING", ref, "源商品没有样机配置，已建立中性占位样机；请重新设置打印位置。");
      images.push({
        id: state.nextId++,
        image: PLACEHOLDER,
        image_url: PLACEHOLDER,
        layers: [...printByArtwork.keys()].slice(0, 1).map((artworkId) => {
          const artwork = knownArtworks.find((row) => row.id === artworkId)!;
          countLayer();
          return {
            id: state.nextId++,
            title: artwork.name,
            visible: true,
            type: "print",
            artwork_id: artworkId,
            url: localArtworkPreview(artwork.preview_image),
            rect: defaultPlacement(artwork, PLACEHOLDER_SIZE, PLACEHOLDER_SIZE),
            opacity: 1,
          };
        }),
      });
    }
    campaignProducts.push({
      product_id: productId,
      product_title: title,
      view_image: images[0].image_url,
      images,
      print: [...printByArtwork.values()],
      ...([...printByArtwork.values()].some((print) => print.sku_ids?.length)
        ? { artwork_sku_connection: 1 }
        : {}),
    });
  }
  for (const source of artworkLinks) {
    const areaId = identifier(source.printarea_id);
    if (!areaId || !linkedSourceAreas.has(areaId))
      warn(
        "ARTWORK_PRINT_AREA_UNRESOLVED",
        "设计关联",
        "源设计的打印区域未对应任何导入商品；设计保留在设计库，需手动关联。",
      );
  }
  const campaign = domain(
    state,
    "custom_activity",
    "create",
    {
      name: label(config.name, "Teeinblue 导入活动", 200),
      status: "0",
      update: "0",
      products: campaignProducts,
      has_preview_btn: 1,
      thumbnail_preview_enabled: 1,
      preview_image_quality: 0.8,
      open_by_drawer: 1,
    },
    true,
  ) as Row;
  return { productIds, campaignId: Number(campaign.id) };
}

function sameRect(a: Row, b: Placement) {
  return ["left", "top", "width", "height", "angle"].every((key) => {
    const x = number(a[key]),
      y = b[key as keyof Placement];
    return x !== undefined && Math.abs(x - y) < 0.005;
  });
}

function untouched(row: Row, cutoff: number) {
  const updated =
    typeof row.updatetime === "number"
      ? row.updatetime
      : typeof row.updatetime === "string" && /^\d+$/.test(row.updatetime)
        ? Number(row.updatetime)
        : Date.parse(String(row.updatetime)) / 1000;
  return Number.isFinite(updated) && updated <= cutoff;
}

/** Repair only assets of the existing imported draft. Caller verifies the
 * source fingerprint and supplies local vetted assets in its own transaction.
 * No network, IO, new products/campaigns/print areas or unrelated edits. */
export function repairProductsAndCampaign(
  state: State,
  config: Record<string, unknown>,
  result: { campaignId: number; productIds: number[]; artworkIds: number[] },
  originalUpdatedAt: string,
  warnings: TeeinblueImportWarning[],
  assetUrls: ReadonlyMap<string, string>,
): { mockupsFixed: number; productsFixed: number } {
  const warn: Warn = (code, item, message) => warnings.push({ code, item, message });
  const summary = { mockupsFixed: 0, productsFixed: 0 };
  const cutoff = Math.floor(Date.parse(originalUpdatedAt) / 1000);
  const campaign = (state.records.custom_activity || []).find(
    (row) => row.id === result.campaignId,
  );
  if (!campaign || !Number.isFinite(cutoff))
    throw new DomainError("无法核对导入草稿或原任务完成时间");
  if (String(campaign.status) !== "0" || !untouched(campaign, cutoff)) {
    warn(
      "REPAIR_CAMPAIGN_EDITED",
      "活动",
      "活动已发布或导入后曾编辑，未自动更换样机，避免覆盖本地布局。",
    );
    return summary;
  }
  const sourceProducts = sorted(boundedRows(config.campaign_products, 25, "商品"));
  if (
    sourceProducts.length !== result.productIds.length ||
    new Set(result.productIds).size !== result.productIds.length
  )
    throw new DomainError("源商品与原导入编号不匹配，不能安全修复");
  const sourceArtworks = boundedRows(config.artworks, 250, "设计");
  if (sourceArtworks.length !== result.artworkIds.length)
    throw new DomainError("源设计与原导入编号不匹配，不能安全修复");
  const artworkIds = new Map<string, number>();
  for (const [i, art] of sourceArtworks.entries()) {
    const key = identifier(art.id);
    if (!key || artworkIds.has(key)) throw new DomainError("源设计编号无效");
    artworkIds.set(key, result.artworkIds[i]);
  }
  const artworks = state.records.custom_template || [];
  const sourceArtworkLinks = sorted(boundedRows(config.campaign_artworks, 250, "设计关联"));
  const repairedCampaignProducts: Row[] = Array.isArray(campaign.products) ? campaign.products : [];
  const products = state.records.product || [];
  const media = state.records.media || [];
  const round = (n: number) => Math.round(n * 1000) / 1000;
  for (const [index, sourceProduct] of sourceProducts.entries()) {
    const productId = result.productIds[index];
    const ref = "商品 " + (index + 1);
    const product = products.find((row) => row.id === productId);
    const campaignProduct = repairedCampaignProducts.find((row) => row.product_id === productId);
    if (!product || !campaignProduct) {
      warn("REPAIR_PRODUCT_UNRESOLVED", ref, "原商品关联不存在，未更改。");
      continue;
    }
    const mockups = sorted(boundedRows(sourceProduct.campaign_mockups, 100, ref + " 样机"));
    const images: Row[] = Array.isArray(campaignProduct.images) ? campaignProduct.images : [];
    if (
      mockups.length !== images.length ||
      images.some(
        (image) =>
          !Number.isSafeInteger(image.id) || image.id <= productId || image.id >= result.campaignId,
      ) ||
      new Set(images.map((image) => image.id)).size !== images.length
    ) {
      warn(
        "REPAIR_MOCKUP_MAPPING_AMBIGUOUS",
        ref,
        "样机数量或本地编号与原导入不符，未猜测替换关系。",
      );
      continue;
    }
    // Original importer allocates image IDs in source mockup order. Preserve
    // the present array order (including any local rearrangement).
    const originalOrder = [...images].sort((a, b) => a.id - b.id);
    const sourceAreas = new Map(
      boundedRows(record(sourceProduct.product).printareas, 100, ref + " 打印区域").map((area) => [
        identifier(area.id),
        area,
      ]),
    );
    const fixed: Row[] = [];
    for (const [mi, mockup] of mockups.entries()) {
      const image = originalOrder[mi];
      const item = ref + " / 样机 " + (mi + 1);
      if (image.image_url !== PLACEHOLDER || (image.image && image.image !== PLACEHOLDER)) continue;
      const approved = localAsset(mockup.url, assetUrls);
      if (!approved) continue;
      if (Array.isArray(image.config) && image.config.length) {
        warn("REPAIR_MOCKUP_EDITED", item, "样机图层已转为另一版本，未更换背景和位置。");
        continue;
      }
      const sourceW = positive(mockup.width),
        sourceH = positive(mockup.height);
      if (!sourceW || !sourceH) {
        warn("REPAIR_MOCKUP_DIMENSIONS_UNKNOWN", item, "缺失源样机尺寸，无法安全恢复像素位置。");
        continue;
      }
      const localMeta = media.find(
        (row) => row.key === approved.slice("/api/customization/media/".length),
      );
      const actualW = positive(localMeta?.width) ?? sourceW,
        actualH = positive(localMeta?.height) ?? sourceH;
      // A resized but otherwise identical image can preserve its coordinates
      // uniformly. A materially different aspect ratio is not safe to guess.
      const pixelScaleX = actualW / sourceW,
        pixelScaleY = actualH / sourceH;
      if (Math.abs(pixelScaleX / pixelScaleY - 1) > 0.01) {
        warn(
          "REPAIR_MOCKUP_SIZE_MISMATCH",
          item,
          "下载图片宽高比与源样机明显不同，未自动变更图层位置。",
        );
        continue;
      }
      const scale = Math.min(PLACEHOLDER_SIZE / sourceW, PLACEHOLDER_SIZE / sourceH);
      const offsetX = (PLACEHOLDER_SIZE - sourceW * scale) / 2;
      const offsetY = (PLACEHOLDER_SIZE - sourceH * scale) / 2;
      const existingLayers: Row[] = Array.isArray(image.layers) ? image.layers : [];
      const expected: {
        artworkId: number;
        rect: Placement;
        position: number;
      }[] = [];
      const rawPrints = sorted(
        boundedRows(mockup.campaign_mockup_printareas, 100, item + " 打印位置"),
      );
      for (const [pi, source] of rawPrints.entries()) {
        if (hidden(source.visible) || opacity(source.opacity) === 0) continue;
        const areaId = identifier(source.printarea_id);
        const area = areaId && sourceAreas.get(areaId);
        if (!area) continue;
        for (const link of sourceArtworkLinks) {
          if (identifier(link.printarea_id) !== areaId) continue;
          const nativeId = artworkIds.get(identifier(link.artwork_id) ?? "");
          const artwork = artworks.find((row) => row.id === nativeId);
          if (!artwork) continue;
          const outer = placement(source),
            inner = placement(link);
          const areaW = positive(area.width),
            areaH = positive(area.height);
          const raw =
            outer && inner && areaW && areaH
              ? transformed(outer, inner, areaW, areaH)
              : (outer ?? defaultPlacement(artwork, sourceW, sourceH));
          let rect = scalePlacement(raw, scale, offsetX, offsetY);
          if (!outer || !validPlacement(rect))
            rect = defaultPlacement(artwork, PLACEHOLDER_SIZE, PLACEHOLDER_SIZE);
          expected.push({
            artworkId: Number(nativeId),
            rect,
            position: number(source.position) ?? pi,
          });
        }
      }
      const byCreated = existingLayers
        .filter((layer) => layer.type === "print")
        .sort((a, b) => a.id - b.id);
      if (
        byCreated.length !== expected.length ||
        byCreated.some(
          (layer, i) =>
            layer.artwork_id !== expected[i].artworkId ||
            !sameRect(record(layer.rect), expected[i].rect) ||
            layer.mask_enabled ||
            layer.perspective_enabled,
        ) ||
        existingLayers.some(
          (layer) => !layer.rect || layer.id <= productId || layer.id >= result.campaignId,
        )
      ) {
        warn(
          "REPAIR_MOCKUP_EDITED",
          item,
          "原打印区域位置或图层数量已变更，跳过自动修复，避免覆盖编辑。",
        );
        continue;
      }
      // Validate every inverse transform before writing any image/layer field.
      const rebased = existingLayers.map((layer) => {
        const rect = record(layer.rect);
        const geometry = {
          left: round(((Number(rect.left) - offsetX) / scale) * pixelScaleX),
          top: round(((Number(rect.top) - offsetY) / scale) * pixelScaleY),
          width: round((Number(rect.width) / scale) * pixelScaleX),
          height: round((Number(rect.height) / scale) * pixelScaleY),
          angle: Number(rect.angle),
        };
        return { layer, geometry };
      });
      if (
        rebased.some(
          (x) => !validPlacement(x.geometry) || x.layer.mask_enabled || x.layer.perspective_enabled,
        )
      ) {
        warn(
          "REPAIR_MOCKUP_GEOMETRY_UNSAFE",
          item,
          "样机含有不能安全自动复原的位置或变形，未更换背景。",
        );
        continue;
      }
      for (const { layer, geometry } of rebased) {
        layer.rect = { ...layer.rect, ...geometry };
        if (layer.type === "print" && (!layer.url || layer.url === PLACEHOLDER)) {
          const artwork = artworks.find((row) => row.id === layer.artwork_id);
          layer.url = localArtworkPreview(artwork?.preview_image);
        }
      }
      image.image = approved;
      image.image_url = approved;
      // Restore omitted overlay images only on an untouched print-only
      // mockup with an exact correspondence; retain original print IDs.
      const rawOverlays = boundedRows(mockup.layers, 100, item + " 叠加图片");
      if (existingLayers.some((layer) => layer.type !== "print")) {
        if (rawOverlays.length)
          warn(
            "REPAIR_OVERLAYS_DEFERRED",
            item,
            "样机已有图片图层，保留原图层及顺序，未自动插入遗漏图片。",
          );
      } else {
        const ordered = byCreated.map((layer, i) => ({
          layer,
          position: expected[i].position,
        }));
        for (const [li, source] of rawOverlays.entries()) {
          if (hidden(source.visible) || opacity(source.opacity) === 0) continue;
          const url = localAsset(source.url, assetUrls),
            raw = placement(source);
          if (!url || !raw) continue;
          const rect = {
            left: round(raw.left * pixelScaleX),
            top: round(raw.top * pixelScaleY),
            width: round(raw.width * pixelScaleX),
            height: round(raw.height * pixelScaleY),
            angle: raw.angle,
          };
          if (!validPlacement(rect)) continue;
          ordered.push({
            layer: {
              id: state.nextId++,
              title: label(source.name, "叠加图片 " + (li + 1)),
              visible: true,
              type: "image",
              url,
              rect,
              opacity: opacity(source.opacity),
            },
            position: number(source.position) ?? li,
          });
        }
        image.layers = ordered.sort((a, b) => b.position - a.position).map((entry) => entry.layer);
      }
      fixed.push(image);
      summary.mockupsFixed++;
    }
    if (!fixed.length) continue;
    const newAssets = [...new Set(fixed.map((row) => String(row.image_url)))];
    const first = newAssets[0];
    if (campaignProduct.view_image === PLACEHOLDER) campaignProduct.view_image = first;
    if (campaignProduct.view_background === PLACEHOLDER) campaignProduct.view_background = first;
    let changed = false;
    if (
      product.image === PLACEHOLDER &&
      (!product.image_url || product.image_url === PLACEHOLDER)
    ) {
      product.image = first;
      product.image_url = first;
      changed = true;
    }
    if (Array.isArray(product.images) && product.images.includes(PLACEHOLDER)) {
      const without = product.images.flatMap((url: string) =>
        url === PLACEHOLDER ? newAssets : [url],
      );
      const gallery = [...new Set(without)].slice(0, 30);
      product.images = gallery;
      if (Array.isArray(product.images_arr) && product.images_arr.includes(PLACEHOLDER))
        product.images_arr = [...gallery];
      if (Array.isArray(product.images_cdn_arr) && product.images_cdn_arr.includes(PLACEHOLDER))
        product.images_cdn_arr = [...gallery];
      changed = true;
    }
    for (const sku of Array.isArray(product.skuPrice) ? product.skuPrice : []) {
      if (sku.image !== PLACEHOLDER || (sku.image_url && sku.image_url !== PLACEHOLDER)) continue;
      const match = fixed.find((row) =>
        String(row.sku_ids || "")
          .split(",")
          .includes(String(sku.id)),
      );
      sku.image = match?.image_url ?? first;
      sku.image_url = sku.image;
      changed = true;
    }
    if (changed) summary.productsFixed++;
  }
  return summary;
}

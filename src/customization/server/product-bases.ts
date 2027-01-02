import Decimal from "decimal.js";
import type { Row, State } from "./seed";

export class ProductValidationError extends Error {}
export type VariantInput = {
  id?: number;
  name: string;
  price: string | number;
  stock: number;
};
function price(value: unknown): string {
  try {
    const amount = new Decimal(String(value));
    if (amount.isFinite() && amount.gte(0) && amount.lte(1_000_000) && amount.decimalPlaces() <= 2)
      return amount.toFixed(2);
  } catch {}
  throw new ProductValidationError("售价必须为有效的非负两位小数");
}
function stock(value: unknown): number {
  const n = Number(value);
  if (Number.isInteger(n) && n >= 0 && n <= 1_000_000) return n;
  throw new ProductValidationError("库存必须为有效的非负整数");
}
function imageUrl(value: unknown): string {
  if (typeof value !== "string" || !value.trim())
    throw new ProductValidationError("请提供商品模型图");
  const url = value.trim();
  if (url.startsWith("/") && !url.startsWith("//") && !url.includes("\\")) return url;
  try {
    if (new URL(url).protocol === "https:") return url;
  } catch {}
  throw new ProductValidationError("模型图片必须是本站资源或 HTTPS 地址");
}
export function normalizeProductInput(
  state: State,
  input: Row,
  existing: Row | undefined,
  id: number,
): Row {
  const title = String(input.title ?? existing?.title ?? "").trim();
  if (!title || title.length > 100) throw new ProductValidationError("商品名称应为 1–100 个字符");
  const image = imageUrl(input.image ?? existing?.image);
  const images = [
    ...new Set([
      image,
      ...(Array.isArray(input.images) ? input.images.map(imageUrl) : existing?.images || []),
    ]),
  ].slice(0, 30);
  const basePrice = price(input.price ?? existing?.price ?? 0);
  const baseStock = stock(input.stock ?? existing?.stock ?? 0);
  const previous = Array.isArray(existing?.skuPrice) ? existing!.skuPrice : [];
  const oldGroups = Array.isArray(existing?.skuList) ? existing!.skuList : [];
  let variants = previous;
  let groups = oldGroups;
  if (Array.isArray(input.variants)) {
    const list = input.variants as VariantInput[];
    if (list.length > 100) throw new ProductValidationError("单个商品最多 100 个规格");
    const values = new Set<string>();
    const existingIds = new Set(list.map((v) => Number(v.id)).filter((n) => n > 0));
    const removed = previous.filter((v) => !existingIds.has(v.id));
    if (existing?.id && removed.length) {
      const inUse = (state.records.custom_activity || []).some((c) =>
        (c.products || []).some(
          (p: Row) =>
            p.product_id === id &&
            [
              ...(p.images || []).flatMap((i: Row) =>
                String(i.sku_ids || "")
                  .split(",")
                  .map(Number),
              ),
              ...(p.print || []).flatMap((i: Row) => (Array.isArray(i.sku_ids) ? i.sku_ids : [])),
            ].some((skuId: number) => removed.some((v) => v.id === skuId)),
        ),
      );
      if (inUse) throw new ProductValidationError("部分规格仍被营销活动使用，请先调整活动关联");
    }
    const dimensions = String(
      input.variantDimension || oldGroups.map((g: Row) => g.name).join(" / ") || "规格",
    )
      .split("/")
      .map((v) => v.trim());
    if (
      list.length &&
      (dimensions.length > 4 ||
        dimensions.some((v) => !v || v.length > 30) ||
        new Set(dimensions).size !== dimensions.length)
    )
      throw new ProductValidationError("规格维度最多4项，每项名称必须唯一");
    groups = dimensions.map((dimension, index) => {
      const old = oldGroups.find((g: Row) => g.name === dimension);
      return {
        id: old?.id || state.nextId++,
        name: dimension,
        image: "",
        pid: 0,
        product_id: id,
        weigh: index + 1,
        children: [] as Row[],
      };
    });
    variants = list.map((v) => {
      const labels = String(v.name || "")
        .split("/")
        .map((label) => label.trim());
      const key = labels.join(" / ");
      if (
        labels.length !== dimensions.length ||
        labels.some((label) => !label || label.length > 40) ||
        values.has(key)
      )
        throw new ProductValidationError("每个规格组合必须填写各维度值，不可重复");
      values.add(key);
      const old = previous.find((sku: Row) => sku.id === Number(v.id));
      const optionIds = labels.map((label, index) => {
        const group = groups[index];
        const existing = group.children.find((c: Row) => c.name === label);
        if (existing) return existing.id;
        const oldGroup = oldGroups.find((g: Row) => g.name === group.name);
        const prior = oldGroup?.children?.find((c: Row) => c.name === label);
        const optionId = prior?.id || state.nextId++;
        group.children.push({
          ...prior,
          id: optionId,
          name: label,
          image: prior?.image || "",
          pid: group.id,
          product_id: id,
          weigh: group.children.length + 1,
          children: [],
        });
        return optionId;
      });
      const skuId = old?.id || state.nextId++;
      return {
        ...old,
        id: skuId,
        product_id: id,
        product_sku_ids: optionIds.join(","),
        product_sku_text: labels,
        image,
        image_url: image,
        price: price(v.price),
        original_price: price(v.price),
        stock: stock(v.stock),
        status: "1",
        sn: old?.sn || "POD-" + id + "-" + skuId,
      };
    });
    if (!variants.length) groups = [];
  }
  // Existing single-SKU record is treated as the base, not a choice.
  const multi = groups.length > 0 && variants.length > 0;
  const finalPrice = multi
    ? variants
        .reduce((min, v) => Decimal.min(min, price(v.price)), new Decimal(variants[0].price))
        .toFixed(2)
    : basePrice;
  const finalStock = multi ? variants.reduce((total, v) => total + stock(v.stock), 0) : baseStock;
  if (!multi) {
    const existingBase = previous.length === 1 && !oldGroups.length ? previous[0] : undefined;
    variants = [
      {
        ...existingBase,
        id: existingBase?.id || state.nextId++,
        product_id: id,
        product_sku_ids: "",
        product_sku_text: [],
        image,
        image_url: image,
        price: finalPrice,
        original_price: finalPrice,
        stock: finalStock,
        status: "1",
        sn: existingBase?.sn || "POD-" + id,
      },
    ];
  }
  const { variants: _, variantDimension: __, skuList: ___, skuPrice: ____, ...safe } = input;
  return {
    ...safe,
    title,
    image,
    image_url: image,
    images,
    images_arr: images,
    images_cdn_arr: images,
    price: finalPrice,
    original_price: finalPrice,
    stock: finalStock,
    stock_text: finalStock,
    is_sku: multi ? 1 : 0,
    skuList: groups,
    skuPrice: variants,
    status: String(input.status ?? existing?.status) === "1" ? "1" : "0",
    status_text: String(input.status ?? existing?.status) === "1" ? "启用" : "停用",
    category_name: existing?.category_name || "商品底版",
    type: "normal",
    type_text: "定制商品",
  };
}
export function productDetail(row: Row, campaignId?: number) {
  return {
    detail: {
      ...row,
      fullurl: campaignId
        ? "/preview?id=" + campaignId + "&productId=" + row.id + "&preview=1"
        : "/store",
      url: "/store",
      is_custom: 1,
      custom_config: { img_tips: "", text_tips: "" },
    },
    skuList: Array.isArray(row.skuList) ? row.skuList : [],
    skuPrice: Array.isArray(row.skuPrice) ? row.skuPrice : [],
    imageList: (Array.isArray(row.images) && row.images.length ? row.images : [row.image]).map(
      (image: string, i: number) => ({
        id: row.id * 1000 + i,
        origin_url: image,
        image_url: image,
      }),
    ),
  };
}

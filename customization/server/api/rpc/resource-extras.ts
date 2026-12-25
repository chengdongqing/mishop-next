import { and, asc, count, desc, eq, inArray, like } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";
import { products, productSkus } from "@/lib/schema";
import "server-only";
import { runDomain, recommendedMusic, searchMusic } from "@pod/server/api/operations";
import { defineProcedure, readRpcForm } from "./policy";
import { uploadMedia } from "@pod/server/api/media-operations";
import { enumValue, invalid, numericString, string } from "@pod/server/api/validation";
import { listQuery, normalSorts, row } from "./shared";

function allowedQuery(q: URLSearchParams, allowed: readonly string[]) {
  for (const key of q.keys())
    if (!allowed.includes(key) || q.getAll(key).length !== 1)
      invalid(key, "不支持或重复的查询参数");
  return q;
}
export const shopConfig = defineProcedure(async () => {
  const r = row(await runDomain("common", "getShopConfig", {}, false));
  return { domain: r.domain, logoUrl: r.shoplogo, name: r.shopname };
});
export const languages = defineProcedure(async ({ query }) => {
  const q = allowedQuery(query, ["scope"]);
  return {
    items: await runDomain(
      "lang",
      "getList",
      {
        is_all:
          q.has("scope") && enumValue(q.get("scope"), "scope", ["all", "available"]) === "all"
            ? 1
            : undefined,
      },
      false,
    ),
  };
});
export const translations = defineProcedure(async () => {
  const r = row(await runDomain("custom", "transltion", {}, false));
  return { language: r.lang_back, font: r.lang_font, strings: r.translate };
});
export const listImageEffects = defineProcedure(async () => ({
  items: await runDomain("img_make", "list", {}, false),
}));
export const applyImageEffects = defineProcedure(async ({ form: data, admin }) => {
  const form = readRpcForm(data);
  for (const key of form.keys())
    if (!["file", "actions"].includes(key)) invalid(key, "不支持的字段");
  if (form.getAll("file").length !== 1) invalid("file", "请选择一张图片");
  if (form.getAll("actions").length > 5) invalid("actions", "最多五种效果");
  for (const action of form.getAll("actions"))
    enumValue(action, "actions", ["grayscale", "mirror", "rotate90"]);
  const media = await uploadMedia(form, admin, true);
  return {
    key: media.url.split("/").pop(),
    name: media.name,
    url: media.url,
    originalUrl: media.originalUrl,
  };
});
export const musicRecommendations = defineProcedure(() => {
  const r = recommendedMusic();
  return { items: r.list, catalog: r.catalog };
});
export const musicSearch = defineProcedure(async ({ query }) => {
  const q = allowedQuery(query, ["search", "page", "pageSize"]);
  const r = await searchMusic(
    {
      search: string(q.get("search") || "", "search", 160, true),
      page: q.has("page") ? numericString(q.get("page")!, "page", 1, 1000) : 1,
      page_size: q.has("pageSize") ? numericString(q.get("pageSize")!, "pageSize", 1, 25) : 10,
    },
    new AbortController().signal,
  );
  return {
    items: r.tracks.items,
    total: r.tracks.total,
    page: r.tracks.page,
    pageSize: r.tracks.page_size,
    catalog: r.catalog,
  };
});
/** Additional-product design choices read actual MiShop catalog/SKUs.
 * This is a selection projection only; order prices remain host-authoritative. */
export const productSkuOptions = defineProcedure(async ({ query }) => {
  const { domainInput, page, pageSize } = listQuery(query, {
    sorts: { ...normalSorts, name: "title" },
  });
  const db = getDatabase();
  const term = typeof domainInput.name === "string" ? domainInput.name.trim() : "";
  const where = and(
    eq(products.enabled, true),
    term ? like(products.name, "%" + term.replace(/[\\%_]/g, "\\$&") + "%") : undefined,
  );
  const sort =
    domainInput.orderBy === "title"
      ? products.name
      : domainInput.orderBy === "createtime"
        ? products.createdAt
        : domainInput.orderBy === "updatetime"
          ? products.updatedAt
          : products.id;
  const direction = domainInput.orderType === "asc" ? asc : desc;
  const [totalRow] = await db.select({ total: count() }).from(products).where(where);
  const items = await db
    .select({
      id: products.id,
      title: products.name,
      image: products.pictureUrl,
      multiple: products.hasMultipleSkus,
    })
    .from(products)
    .where(where)
    .orderBy(direction(sort), asc(products.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  const skuRows = items.length
    ? await db
        .select({
          id: productSkus.id,
          productId: productSkus.productId,
          name: productSkus.name,
          price: productSkus.price,
          image: productSkus.pictureUrl,
        })
        .from(productSkus)
        .where(
          inArray(
            productSkus.productId,
            items.map((item) => item.id),
          ),
        )
        .orderBy(asc(productSkus.id))
    : [];
  const skuByProduct: Record<number, typeof skuRows> = {};
  for (const sku of skuRows) (skuByProduct[sku.productId] ??= []).push(sku);
  return {
    page,
    pageSize,
    total: totalRow?.total ?? 0,
    items: items
      .filter((item) => skuByProduct[item.id]?.length)
      .map((item) => ({
        id: item.id,
        title: item.title,
        image: item.image,
        is_sku: item.multiple || skuByProduct[item.id].length > 1 ? 1 : 0,
        sku_price: skuByProduct[item.id].map((sku) => ({
          id: sku.id,
          price: sku.price,
          image: sku.image,
          sn: String(sku.id),
          product_sku_text: sku.name,
        })),
      })),
  };
});

import {
  rankProductIds,
  rankedProductFilter,
  rankedProductOrder,
} from "@/modules/products/admin-search";
import { and, asc, count, desc, eq, inArray, isNull } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";
import { products, productSkus } from "@/lib/schema";
import "server-only";
import type { ListInput, MusicSearchInput } from "@pod/contracts/api/v1";
import { runDomain, recommendedMusic, searchMusic } from "@pod/server/api/operations";
import { readRpcForm } from "./policy";
import { uploadMedia } from "@pod/server/api/media-operations";
import { enumValue, integer, invalid, keys, object, string } from "@pod/server/api/validation";
import { businessListQuery, normalSorts, row, rows, str, num } from "./shared";

export const shopConfig = async () => {
  const r = row(await runDomain("common", "getShopConfig", {}, false));
  return { domain: r.domain, logoUrl: r.shoplogo, name: r.shopname };
};
export const languages = async (scope: "all" | "available" = "available") => {
  const all = enumValue(scope, "scope", ["all", "available"]) === "all";
  return {
    items: rows(
      await runDomain(
        "lang",
        "getList",
        {
          is_all: all ? 1 : undefined,
        },
        false,
      ),
    ).map((item) => ({ lang: str(item.lang), name: str(item.name) })),
  };
};
export const translations = async () => {
  const r = row(await runDomain("custom", "transltion", {}, false));
  return { language: r.lang_back, font: r.lang_font, strings: r.translate };
};
export const listImageEffects = async () => ({
  items: rows(await runDomain("img_make", "list", {}, false)).map((item) => ({
    id: str(item.id),
    name: str(item.name),
    status: num(item.status),
    price: num(item.price),
    action: str(item.action),
    typeCode: str(item.typeCode),
    loadTime: num(item.loadTime),
  })),
});
export const applyImageEffects = async (data: FormData) => {
  const form = readRpcForm(data);
  for (const key of form.keys())
    if (!["file", "actions"].includes(key)) invalid(key, "不支持的字段");
  if (form.getAll("file").length !== 1) invalid("file", "请选择一张图片");
  if (form.getAll("actions").length > 5) invalid("actions", "最多五种效果");
  for (const action of form.getAll("actions"))
    enumValue(action, "actions", ["grayscale", "mirror", "rotate90"]);
  const media = await uploadMedia(form, true, true);
  return {
    key: media.key,
    name: media.name,
    url: media.url,
    originalUrl: media.originalUrl,
  };
};
export const musicRecommendations = () => {
  const r = recommendedMusic();
  return { items: r.list, catalog: r.catalog };
};
export const musicSearch = async (filters: MusicSearchInput) => {
  const q = object(filters, "filters");
  keys(q, ["search", "page", "pageSize"], "filters");
  const r = await searchMusic(
    {
      search: string(q.search ?? "", "search", 160, true),
      page: q.page === undefined ? 1 : integer(q.page, "page", 1, 1000),
      page_size: q.pageSize === undefined ? 10 : integer(q.pageSize, "pageSize", 1, 25),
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
};
/** Additional-product design choices read actual MiShop catalog/SKUs.
 * This is a selection projection only; order prices remain host-authoritative. */
export const productSkuOptions = async (filters: ListInput) => {
  const { domainInput, page, pageSize } = businessListQuery(filters, {
    sorts: { ...normalSorts, name: "title" },
  });
  const db = getDatabase();
  const term = typeof domainInput.name === "string" ? domainInput.name.trim() : "";
  const ranked = await rankProductIds(db, term, "public");
  const where = and(eq(products.enabled, true), rankedProductFilter(products.id, ranked));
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
    .orderBy(rankedProductOrder(products.id, ranked) ?? direction(sort), asc(products.id))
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
          and(
            inArray(
              productSkus.productId,
              items.map((item) => item.id),
            ),
            isNull(productSkus.deletedAt),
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
        is_sku: item.multiple || skuByProduct[item.id].length > 1 ? (1 as const) : (0 as const),
        sku_price: skuByProduct[item.id].map((sku) => ({
          id: sku.id,
          price: sku.price,
          image: sku.image,
          sn: String(sku.id),
          product_sku_text: sku.name,
        })),
      })),
  };
};

import { availability, searchThumbnails } from "./discovery";
import { ProductOrderBy } from "@/enums/product";
import { getDatabase } from "@/infrastructure/database";
import {
  productCategories,
  productLabelRelations,
  productLabels,
  products,
  productSkus,
} from "@/lib/schema";
import { createPaginationMeta } from "@/lib/utils";
import { Page, PageRequest } from "@/types/common";
import { DetailProduct, SearchProduct } from "@/types/product";
import { and, asc, countDistinct, desc, eq, gt, inArray, like, SQL, sql } from "drizzle-orm";

import { cache } from "react";

interface SearchRequest extends PageRequest {
  keyword: string;
  categoryId: number;
  labelId: number;
  orderBy: ProductOrderBy;
  onlyAvailable: boolean;
}

export async function searchProducts(
  request: Partial<SearchRequest> = {},
): Promise<Page<SearchProduct>> {
  // 构建查询条件
  const conditions = getSearchConditions(request);

  // 查询总数量
  const [{ total }] = await getDatabase()
    .select({ total: countDistinct(products.id) })
    .from(products)
    .leftJoin(productSkus, eq(products.id, productSkus.productId))
    .leftJoin(productLabelRelations, eq(products.id, productLabelRelations.productId))
    .where(conditions);

  // 计算分页参数
  const { page, size, offset, pages } = createPaginationMeta(request, total);

  // 获取排序方式
  const orderBy = getOrderBy(request.orderBy);

  // 查询商品数据
  const list = await getDatabase()
    .select({
      id: products.id,
      name: products.name,
      slug: products.slug,
      price: products.price,
      originalPrice: products.originalPrice,
      hasMultipleSkus: products.hasMultipleSkus,
      pictureUrl: products.pictureUrl,
      maxStock: sql<number | null>`max(${productSkus.stocks})`,
    })
    .from(products)
    .leftJoin(productSkus, eq(products.id, productSkus.productId))
    .leftJoin(productLabelRelations, eq(products.id, productLabelRelations.productId))
    .where(conditions)
    .groupBy(products.id)
    .orderBy(orderBy, desc(products.id))
    .limit(size)
    .offset(offset);

  const thumbnails = list.length
    ? await getDatabase()
        .select({
          productId: productSkus.productId,
          pictureUrl: productSkus.pictureUrl,
          attributes: productSkus.attributes,
        })
        .from(productSkus)
        .where(
          and(
            inArray(
              productSkus.productId,
              list.map((product) => product.id),
            ),
            request.onlyAvailable ? gt(productSkus.stocks, 0) : undefined,
          ),
        )
        .orderBy(asc(productSkus.id))
    : [];
  const byProduct = new Map<number, typeof thumbnails>();
  for (const sku of thumbnails) {
    const group = byProduct.get(sku.productId) ?? [];
    group.push(sku);
    byProduct.set(sku.productId, group);
  }
  return {
    total,
    page,
    size,
    pages,
    data: list.map(({ maxStock, ...product }) => ({
      availability: availability(maxStock),
      ...product,
      pictureUrls: searchThumbnails(byProduct.get(product.id) ?? [], product.pictureUrl),
    })),
  };
}

function getSearchConditions(request: Partial<SearchRequest>) {
  const filters: SQL[] = [];

  filters.push(eq(products.enabled, true));
  if (request.categoryId) {
    filters.push(sql`
        ${products.categoryId} in (
          select id from ${productCategories} 
          where ${productCategories.id} = ${request.categoryId} 
          or ${productCategories.parentId} = ${request.categoryId}
        )
      `);
  }
  if (request.labelId) {
    filters.push(eq(productLabelRelations.labelId, request.labelId));
  }
  if (request.keyword) {
    filters.push(like(products.name, `%${request.keyword}%`));
  }
  if (request.onlyAvailable) {
    filters.push(gt(productSkus.stocks, 0));
  }

  return and(...filters);
}

function getOrderBy(orderBy?: ProductOrderBy) {
  switch (orderBy) {
    case ProductOrderBy.PRICE_ASC:
      return products.price;
    case ProductOrderBy.PRICE_DESC:
      return desc(products.price);
    case ProductOrderBy.SELLING:
      return desc(products.sales);
    case ProductOrderBy.RATING:
      return desc(products.rating);
    case ProductOrderBy.NEWEST:
    default:
      return desc(products.createdAt);
  }
}

export async function findProductCategories(parentId: number = 0) {
  return getDatabase()
    .select({
      id: productCategories.id,
      name: productCategories.name,
    })
    .from(productCategories)
    .where(eq(productCategories.parentId, parentId))
    .orderBy(productCategories.sortNo, productCategories.id);
}

export async function findProductLabels(categoryId: number) {
  return getDatabase()
    .select({
      id: productLabels.id,
      name: productLabels.name,
    })
    .from(productLabels)
    .where(eq(productLabels.categoryId, categoryId));
}

export async function findHotProductNames(limits = 10) {
  const res = await getDatabase()
    .select({ name: products.name })
    .from(products)
    .where(eq(products.enabled, true))
    .orderBy(desc(products.sales), sql`rand()`)
    .limit(limits);

  return res.map((product) => product.name);
}

export const findProductDetails = cache(async (idOrSlug: string): Promise<DetailProduct | null> => {
  const filters: SQL[] = [];
  if (isNumericId(idOrSlug)) {
    const id = Number(idOrSlug);
    if (!Number.isSafeInteger(id) || id < 1) return null;
    filters.push(eq(products.id, id));
  } else {
    filters.push(eq(products.slug, idOrSlug));
  }
  filters.push(eq(products.enabled, true));

  const res = await getDatabase().query.products.findFirst({
    where: (_, { and }) => and(...filters),
    columns: {
      id: true,
      name: true,
      slug: true,
      description: true,
      pictureUrl: true,

      staticDetails: true,
    },
    with: {
      skus: true,
    },
  });

  if (!res) return null;
  const [presentation] = await getDatabase()
    .select({ detailMode: products.detailMode, detailTemplate: products.detailTemplate })
    .from(products)
    .where(eq(products.id, res.id));
  return { ...res, ...presentation };
});

function isNumericId(value: string) {
  return /^\d+$/.test(value);
}

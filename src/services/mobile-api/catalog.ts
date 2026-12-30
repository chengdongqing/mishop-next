import "server-only";
import { z } from "zod";
import { findProductCategories, findHotProductNames } from "@/modules/products/read";
import { readStorefrontPurchase } from "@/modules/storefront/purchase";
import { countReviews, findReviews } from "@/services/product-reviews";
import { api, ApiError, id, idParam, page, query, pageParam } from "./http";
import { regionChildren } from "@/modules/locations/china-regions";
import { getDatabase } from "@/infrastructure/database";
import { readPublicFlashOffers, readPublicProductLaunches } from "@/modules/storefront/promotions";
import { coalescedFlashOffers } from "@/modules/flash-sale/public-cache";
import { readFlashOffers } from "@/modules/flash-sale/read";

export const categoriesGet = api(async (request) => {
  const { parentId, locale } = query(
    request,
    z.strictObject({
      parentId: z.union([z.literal("0").transform(() => 0), idParam]).optional(),
      locale: z.enum(supportedLocales).optional(),
    }),
  );
  return { items: await findProductCategories(parentId ?? 0, locale) };
});
export const productGet = api(async (request, params) => {
  const { locale } = query(
    request,
    z.strictObject({ locale: z.enum(supportedLocales).optional() }),
  );
  // Numeric keys are stable even when storefront slugs are renamed.
  const purchase = await readStorefrontPurchase(id(params), { includeFlash: true, locale });
  if (!purchase) throw new ApiError(404, "product_not_found");
  return purchase;
});
export const hotGet = api(async (request) => {
  const { locale } = query(
    request,
    z.strictObject({ locale: z.enum(supportedLocales).optional() }),
  );
  return { items: await findHotProductNames(undefined, locale) };
});
export const productReviewsGet = api(async (request, params) => {
  const productId = id(params);
  const {
    page: number,
    rating,
    onlyWithPhotos,
  } = query(
    request,
    z.strictObject({
      page: pageParam,
      rating: z
        .string()
        .regex(/^[1-5]$/)
        .transform(Number)
        .optional(),
      onlyWithPhotos: z.enum(["0", "1"]).optional(),
    }),
  );
  const [reviews, summary] = await Promise.all([
    findReviews({
      productId,
      page: number,
      size: 20,
      rating,
      onlyWithPhotos: onlyWithPhotos === "1",
    }),
    countReviews(productId),
  ]);
  return { ...page(reviews), summary };
});

export const regionsGet = api(async (request) => {
  const { path } = query(
    request,
    z.strictObject({
      path: z
        .string()
        .regex(/^(?:[0-9]{6}(?:,[0-9]{6})?)?$/)
        .optional(),
    }),
  );
  return {
    items: regionChildren(path?.split(",").filter(Boolean) ?? []).map(
      ({ name, code, children }) => ({ name, code, hasChildren: !!children?.length }),
    ),
  };
});

export const flashOffersGet = api(async (request) => {
  const { skuId, locale } = query(
    request,
    z.strictObject({ skuId: idParam.optional(), locale: z.enum(supportedLocales).optional() }),
  );
  return { items: await readPublicFlashOffers(skuId, locale) };
});
export const flashOfferGet = api(async (request, params) => {
  const { locale } = query(
    request,
    z.strictObject({ locale: z.enum(supportedLocales).optional() }),
  );
  const itemId = id(params);
  const [offer] = await coalescedFlashOffers("item:" + itemId + ":" + (locale ?? "zh-CN"), () =>
    readFlashOffers(getDatabase(), { itemId }, locale),
  );
  if (!offer) throw new ApiError(404, "offer_not_found");
  return { offer };
});
export const launchesGet = api(async (request) => {
  const { locale } = query(
    request,
    z.strictObject({ locale: z.enum(supportedLocales).optional() }),
  );
  return { items: await readPublicProductLaunches(locale) };
});

import {
  findBannersByType,
  findQuickLinks,
  findBricks,
  findHeroCategories,
} from "@/modules/storefront/content";
import { BannerType } from "@/enums/banner";
import { findRecommendedProducts } from "@/services/products";
import { recommendProducts } from "@/modules/products/recommendation/read";
import { supportedLocales } from "@/i18n/locales";

export const homeGet = api(async (request) => {
  const { locale } = query(
    request,
    z.strictObject({ locale: z.enum(supportedLocales).optional() }),
  );
  const [
    banners,
    promotions,
    subBanners,
    quickLinks,
    bricks,
    categories,
    recommendations,
    flashOffers,
    productLaunches,
  ] = await Promise.all([
    findBannersByType(BannerType.HOME_HERO, 10),
    findBannersByType(BannerType.HOME_BANNER, 2),
    findBannersByType(BannerType.HOME_HERO_SUB, 3),
    findQuickLinks(locale),
    findBricks(locale),
    findHeroCategories(locale),
    findRecommendedProducts(12, undefined, locale),
    readPublicFlashOffers(undefined, locale),
    readPublicProductLaunches(locale),
  ]);
  return {
    banners,
    promotions,
    subBanners,
    quickLinks,
    bricks,
    categories,
    recommendations,
    flashOffers,
    productLaunches,
  };
});
const ids = (max: number) =>
  z
    .string()
    .max(max * 11)
    .regex(/^[1-9][0-9]{0,9}(?:,[1-9][0-9]{0,9})*$/)
    .transform((x) => x.split(",").map(Number))
    .pipe(z.array(z.number().int().positive().max(2147483647)).max(max))
    .optional();
export const recommendationsGet = api(
  async (request, _params, principal) => {
    const { limit, productIds, excludeProductIds, categoryId, cartStyle, locale } = query(
      request,
      z.strictObject({
        limit: z
          .string()
          .regex(/^(?:[1-9]|1[0-9]|20)$/)
          .transform(Number)
          .optional(),
        productIds: ids(8),
        excludeProductIds: ids(100),
        categoryId: idParam.optional(),
        cartStyle: z.enum(["0", "1"]).optional(),
        locale: z.enum(supportedLocales).optional(),
      }),
    );
    const cart = cartStyle === "1";
    return {
      items: await recommendProducts(
        getDatabase(),
        limit ?? 10,
        { productIds, excludeProductIds, categoryId, cartStyle: cart },
        cart ? (principal?.userId ?? 0) : undefined,
        locale,
      ),
    };
  },
  { optionalAuth: true },
);

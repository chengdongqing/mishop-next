import { and, count, desc, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { forbidden } from "next/navigation";
import { getDatabase } from "@/infrastructure/database";
import {
  adminReaders,
  productReviews,
  products,
  reviewModerationEvents,
  users,
} from "@/lib/schema";
import { currentUserId } from "@/modules/auth/session";
import { requireCatalogReader } from "./catalog";
import { Result } from "@/lib/result";
import { reviewAuthor } from "@/modules/reviews/rules";
export type ReviewSearch = { keyword: string; visible?: boolean; rating?: number };
export async function readAdminReviews(page: number, view: ReviewSearch) {
  const actor = await requireCatalogReader("/admin/reviews");
  if (!actor.canManageReviews) forbidden();
  const db = getDatabase(),
    size = 20,
    keyword = view.keyword.trim().slice(0, 100);
  const conditions = and(
    view.visible !== undefined ? eq(productReviews.visible, view.visible) : undefined,
    view.rating ? eq(productReviews.rating, view.rating) : undefined,
    keyword
      ? or(
          sql`locate(${keyword},${products.name})>0`,
          sql`locate(${keyword},${productReviews.content})>0`,
          /^\d+$/.test(keyword) && Number.isSafeInteger(Number(keyword))
            ? eq(productReviews.id, Number(keyword))
            : undefined,
        )
      : undefined,
  );
  const [{ total }] = await db
    .select({ total: count() })
    .from(productReviews)
    .leftJoin(products, eq(productReviews.productId, products.id))
    .where(conditions);
  const current = Math.max(1, Math.min(page, Math.ceil(total / size)));
  const rows = await db
    .select({
      review: productReviews,
      productName: products.name,
      author: { id: users.id, name: users.name, phone: users.phone, avatarUrl: users.avatarUrl },
    })
    .from(productReviews)
    .leftJoin(products, eq(products.id, productReviews.productId))
    .leftJoin(users, eq(users.id, productReviews.userId))
    .where(conditions)
    .orderBy(desc(productReviews.id))
    .limit(size)
    .offset((current - 1) * size);
  const events = rows.length
    ? await db
        .select()
        .from(reviewModerationEvents)
        .where(
          inArray(
            reviewModerationEvents.reviewId,
            rows.map((row) => row.review.id),
          ),
        )
        .orderBy(desc(reviewModerationEvents.id))
    : [];
  const counts = await db
    .select({ visible: productReviews.visible, total: count() })
    .from(productReviews)
    .groupBy(productReviews.visible);
  return {
    rows: rows.map(({ review, productName, author }) => ({
      id: review.id,
      productId: review.productId,
      productName,
      rating: review.rating,
      content: review.content,
      photoUrls: review.photoUrls ?? [],
      visible: review.visible,
      createdAt: review.createdAt,
      author: author ? reviewAuthor(review.isAnonymous, author) : { name: "未知用户" },
    })),
    events: Object.groupBy(events, (e) => e.reviewId),
    counts,
    total,
    current,
    size,
  };
}
const change = z.object({
  id: z.number().int().positive().safe(),
  expected: z.boolean(),
  reason: z.string().trim().min(2).max(240),
});
export async function moderateReview(input: unknown) {
  const actorId = await currentUserId();
  if (!actorId) return Result.fail("请先登录");
  const parsed = change.safeParse(input);
  if (!parsed.success) return Result.fail("请填写审核依据");
  const { id, expected, reason } = parsed.data;
  return getDatabase().transaction(async (tx) => {
    const [grant] = await tx
      .select({ allowed: adminReaders.canManageReviews })
      .from(adminReaders)
      .where(eq(adminReaders.userId, actorId))
      .for("share");
    if (!grant?.allowed) return Result.fail("没有评价审核权限");
    const [record] = await tx
      .select({ visible: productReviews.visible, productId: productReviews.productId })
      .from(productReviews)
      .where(eq(productReviews.id, id))
      .for("update");
    if (!record || record.visible !== expected) return Result.fail("评价状态已变化，请刷新核对");
    await tx.update(productReviews).set({ visible: !expected }).where(eq(productReviews.id, id));
    await tx
      .insert(reviewModerationEvents)
      .values({ reviewId: id, actorId, visible: !expected, reason });
    return Result.ok(record.productId);
  });
}

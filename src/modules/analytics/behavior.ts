import { randomUUID } from "node:crypto";
import { getDatabase } from "@/infrastructure/database";
import { customerBehaviorEvents, users } from "@/lib/schema";
import { and, count, eq, gte, sql } from "drizzle-orm";
import type { BehaviorEvent } from "./event-schema";
import { currentUserId } from "@/modules/auth/session";

export async function recordBehavior(userId: number, event: BehaviorEvent) {
  return getDatabase().transaction(async (tx) => {
    const [user] = await tx
      .select({ enabled: users.enabled, optIn: users.analyticsOptIn })
      .from(users)
      .where(eq(users.id, userId))
      .for("update");
    if (!user?.enabled || !user.optIn) return false;
    const [{ total }] = await tx
      .select({ total: count() })
      .from(customerBehaviorEvents)
      .where(
        and(
          eq(customerBehaviorEvents.userId, userId),
          gte(customerBehaviorEvents.createdAt, sql`date_sub(now(),interval 1 minute)`),
        ),
      );
    if (total >= 120) return false;
    await tx
      .insert(customerBehaviorEvents)
      .values({ userId, ...event, createdAt: new Date() })
      .onDuplicateKeyUpdate({ set: { eventKey: event.eventKey } });
    return true;
  });
}
export async function recordCartAddition(userId: number, skuId: number, quantity: number) {
  try {
    await recordBehavior(userId, {
      eventKey: randomUUID(),
      eventType: "add_to_cart",
      skuId,
      quantity,
    });
  } catch {
    console.warn("行为事件记录失败");
  }
}
export async function setAnalyticsConsent(enabled: boolean) {
  const id = await currentUserId();
  if (!id || typeof enabled !== "boolean") return false;
  await getDatabase().transaction(async (tx) => {
    await tx.update(users).set({ analyticsOptIn: enabled }).where(eq(users.id, id));
    if (!enabled)
      await tx.delete(customerBehaviorEvents).where(eq(customerBehaviorEvents.userId, id));
  });
  return true;
}

export async function analyticsConsentFor(userId: number) {
  const [user] = await getDatabase()
    .select({ enabled: users.enabled, optIn: users.analyticsOptIn })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return user?.enabled === true && user.optIn === true;
}

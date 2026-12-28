import { createHash } from "node:crypto";
import type { Transaction } from "@/infrastructure/database";
import { snapshotIdentity, validCustomization } from "@/modules/cart/customization";
import {
  hasNativeLocalTest,
  parseNativeLocalTest,
} from "@/modules/customization/native-local-test";
import { nativeCheckoutConfig } from "@/modules/customization/checkout-mode";
import {
  simulatedPaymentReference,
  type SimulatedOrder,
  type SimulatedOrderLine,
} from "@/modules/orders/simulation-fulfillment";
import { and, eq, isNull, sql } from "drizzle-orm";
import { OrderStatus, PaymentMethod } from "@/enums/order";
import type { Database } from "@/infrastructure/database";
import { paymentTimeoutMinutes } from "@/infrastructure/config";
import { publishRealtime } from "@/infrastructure/realtime";
import { orders, orderEvents, orderItems } from "@/lib/schema";
import { assertLineSchema } from "@/modules/cart/schema-readiness";
import { paymentAttempts } from "./schema";
import { dispatchSyntheticPaymentCallback } from "./simulation-callback";
import { assertPaymentSchema } from "./repository";
import { newMerchantReference, requirePayment, toMinor, type PaymentProvider } from "./protocol";

/** Opt-in and fail closed; a local next start build is allowed, but deployments and real payment are not. */
export function localPaymentSimulationEnabled(env: NodeJS.ProcessEnv = process.env) {
  if (
    env.VERCEL ||
    env.MISHOP_PAYMENT_SIMULATION_ENABLED !== "true" ||
    env.MISHOP_PAYMENT_ENABLED === "true" ||
    env.MISHOP_WECHAT_PAY_ENABLED === "true" ||
    env.MISHOP_ALIPAY_ENABLED === "true"
  )
    return false;
  try {
    const url = new URL(env.DATABASE_URL ?? "");
    if (url.protocol !== "mysql:" || !["localhost", "127.0.0.1"].includes(url.hostname))
      return false;
    const configuredOrigin = env.AUTH_URL?.trim() || env.NEXTAUTH_URL?.trim();
    if (configuredOrigin) {
      const origin = new URL(configuredOrigin);
      if (
        !["http:", "https:"].includes(origin.protocol) ||
        !["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname) ||
        origin.href !== origin.origin + "/"
      )
        return false;
    }
    if (env.NODE_ENV === "development" || env.NODE_ENV === "production")
      return url.pathname === "/mishop";
    return (
      env.NODE_ENV === "test" &&
      env.MISHOP_PAYMENT_SIMULATION_TEST === "1" &&
      url.pathname === "/mishop_test" &&
      !!url.port &&
      url.port !== "3306"
    );
  } catch {
    return false;
  }
}

export function mayProcessSimulationReference(reference: string | null | undefined) {
  return !simulatedPaymentReference(reference) || localPaymentSimulationEnabled();
}

/** Synthetic callback is signed, decoded and verified by the genuine provider
 * notification adapter before this separately marked local settlement. No
 * real provider key, verified receipt or notification ledger is persisted. */
export async function simulateOwnedOrderPayment(
  db: Database,
  userId: number,
  orderId: number,
  provider: PaymentProvider,
) {
  requirePayment(localPaymentSimulationEnabled(), "payment_unavailable");
  requirePayment(provider === "wechat_pay" || provider === "alipay", "payment_unavailable");
  const [dbName] = await db.execute(sql`SELECT DATABASE() AS name`);
  requirePayment(
    (dbName as unknown as { name: string }[])[0]?.name ===
      (process.env.NODE_ENV === "test" ? "mishop_test" : "mishop"),
    "payment_unavailable",
  );
  await assertPaymentSchema(db);
  await assertLineSchema(db, "order_items");
  const changed = await db.transaction(async (tx) => {
    const [order] = await tx
      .select({
        userId: orders.userId,
        status: orders.status,
        paymentTime: orders.paymentTime,
        amount: orders.payableAmount,
        createdAt: orders.createdAt,
        reference: orders.paymentOrderNumber,
      })
      .from(orders)
      .where(eq(orders.id, orderId))
      .for("update");
    requirePayment(order?.userId === userId, "order_not_found");
    const [attempt] = await tx
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.activeOrderId, orderId))
      .for("update");
    const amountMinor = toMinor(order.amount);
    if (
      attempt?.state === "simulated" &&
      attempt.provider === provider &&
      attempt.amountMinor === amountMinor &&
      !attempt.verifiedAt &&
      !attempt.providerTransactionId &&
      order.paymentTime &&
      order.reference === attempt.merchantTradeNo
    )
      return false;
    requirePayment(
      order.status === OrderStatus.PENDING_PAYMENT && !order.paymentTime && !attempt,
      "payment_channel_locked",
    );
    const expiresAt = new Date(order.createdAt.getTime() + paymentTimeoutMinutes() * 60000);
    requirePayment(expiresAt.getTime() > Date.now(), "payment_expired");
    const lines = await tx
      .select({
        id: orderItems.id,
        lineKey: orderItems.lineKey,
        customization: orderItems.customization,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, orderId));
    requirePayment(lines.length > 0, "order_not_payable");
    // Simulated local custom orders may exercise the UI only; never stage a
    // production/print event or convert sandbox funds to a verified payment.
    const reference = "SIMULATED-" + newMerchantReference().slice(0, 22);
    // Verify provider-shaped synthetic callback against the exact locked order.
    // If any signature/payload validation fails, the transaction rolls back.
    const time = await dispatchSyntheticPaymentCallback(
      provider,
      reference,
      amountMinor,
      new Date(),
    );
    await tx.insert(paymentAttempts).values({
      orderId,
      activeOrderId: orderId,
      provider,
      merchantTradeNo: reference,
      amountMinor,
      currency: "CNY",
      state: "simulated",
      expiresAt,
    });
    const [updated] = await tx
      .update(orders)
      .set({
        status: OrderStatus.PENDING_PACKING,
        paymentMethod: provider === "wechat_pay" ? PaymentMethod.WECHAT_PAY : PaymentMethod.ALIPAY,
        paymentTime: time,
        paymentOrderNumber: reference,
      })
      .where(
        and(
          eq(orders.id, orderId),
          eq(orders.status, OrderStatus.PENDING_PAYMENT),
          isNull(orders.paymentTime),
        ),
      );
    requirePayment(updated.affectedRows === 1, "payment_state_conflict");
    const [event] = await tx
      .update(orderEvents)
      .set({ paymentAt: time })
      .where(and(eq(orderEvents.orderId, orderId), isNull(orderEvents.paymentAt)));
    requirePayment(event.affectedRows === 1, "payment_event_conflict");
    return true;
  });
  if (changed) {
    await Promise.allSettled([
      publishRealtime({ topic: "payment", userId }),
      publishRealtime({ topic: "overview" }),
    ]);
  }
  return { status: "simulated" as const };
}

const loopback = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/;
export function simulationRequestAllowed(request?: Pick<Headers, "get">) {
  if (!localPaymentSimulationEnabled() || process.env.VERCEL || !request) return false;
  const host = request.get("host"),
    origin = request.get("origin");
  if (!host || !loopback.test(host) || !origin || request.get("sec-fetch-site") === "cross-site")
    return false;
  try {
    const parsed = new URL(origin);
    return (
      parsed.host === host &&
      parsed.origin === origin &&
      ["http:", "https:"].includes(parsed.protocol)
    );
  } catch {
    return false;
  }
}

/** Only an immutable synthetic ledger entry, not a client flag or string prefix,
 * authorizes sandbox fulfillment. Caller holds the order row lock. */
export async function verifiedSimulatedOrder(
  tx: Transaction,
  order: SimulatedOrder,
  lines: SimulatedOrderLine[],
  request?: Pick<Headers, "get">,
) {
  if (
    !simulationRequestAllowed(request) ||
    !order.paymentTime ||
    !simulatedPaymentReference(order.paymentReference) ||
    !lines.length
  )
    return false;
  for (const line of lines) {
    if (!hasNativeLocalTest(line.customization)) {
      // A simulated ordinary SKU is eligible, but never an unmarked legacy
      // customized line which lacks the local permanently non-printable marker.
      if (line.customization || line.lineKey) return false;
      continue;
    }
    const snapshot = line.customization!;
    if (
      (process.env.NODE_ENV !== "test" && nativeCheckoutConfig()?.mode !== "local_development") ||
      snapshot.production?.kind !== "mishop.native-checkout" ||
      !parseNativeLocalTest(snapshot.production.localTest) ||
      !validCustomization(line.lineKey, snapshot) ||
      createHash("sha256").update(snapshotIdentity(snapshot)).digest("hex") !== line.lineKey
    )
      return false;
  }
  try {
    const [db] = await tx.execute(sql`SELECT DATABASE() AS name`);
    if (
      (db as unknown as { name: string }[])[0]?.name !==
      (process.env.NODE_ENV === "test" ? "mishop_test" : "mishop")
    )
      return false;
    const [attempt] = await tx
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.activeOrderId, order.id))
      .for("update");
    return (
      !!attempt &&
      attempt.orderId === order.id &&
      attempt.activeOrderId === order.id &&
      attempt.state === "simulated" &&
      attempt.merchantTradeNo === order.paymentReference &&
      attempt.provider === order.paymentMethod &&
      attempt.currency === "CNY" &&
      attempt.amountMinor === toMinor(order.amount) &&
      !attempt.verifiedAt &&
      !attempt.providerTransactionId
    );
  } catch {
    return false;
  }
}

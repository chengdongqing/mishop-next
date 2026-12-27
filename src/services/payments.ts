"use server";
import { z } from "zod";
import { getDatabase } from "@/infrastructure/database";
import { currentUserId } from "@/modules/auth/session";
import { configuredPaymentAdapter } from "@/modules/payments/adapters";
import { createOwnedPayment } from "@/modules/payments/repository";
import { refreshOwnedPayment } from "@/modules/payments/service";
import { startWholeOrderRefund } from "@/modules/payments/refunds";
import { PaymentError, paymentProviders } from "@/modules/payments/protocol";
import {
  localPaymentSimulationEnabled,
  simulateOwnedOrderPayment,
} from "@/modules/payments/simulation";
import { headers } from "next/headers";
import { Result } from "@/lib/result";
const input = z.object({
  orderId: z.number().int().positive().safe(),
  provider: z.enum(paymentProviders),
});
export async function startOrderPayment(raw: unknown) {
  const user = await currentUserId(),
    parsed = input.safeParse(raw);
  if (!user) return Result.fail("payment_signin");
  if (!parsed.success) return Result.fail("payment_unavailable");
  try {
    const adapter = configuredPaymentAdapter(parsed.data.provider);
    return Result.ok(await createOwnedPayment(getDatabase(), user, parsed.data.orderId, adapter));
  } catch (error) {
    return Result.fail(error instanceof PaymentError ? error.code : "payment_processing_failed");
  }
}
export async function checkOrderPayment(orderId: number) {
  const user = await currentUserId();
  if (!user) return Result.fail("payment_signin");
  if (!Number.isSafeInteger(orderId) || orderId < 1) return Result.fail("payment_unavailable");
  try {
    return Result.ok(await refreshOwnedPayment(getDatabase(), user, orderId));
  } catch (error) {
    return Result.fail(error instanceof PaymentError ? error.code : "payment_processing_failed");
  }
}

/** Only local browser, explicit development opt-in, and authenticated owner. */
export async function simulateLocalOrderPayment(raw: unknown) {
  if (!localPaymentSimulationEnabled()) return Result.fail("payment_unavailable");
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "";
  const origin = requestHeaders.get("origin");
  const loopback = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/;
  if (
    !loopback.test(host) ||
    (origin && !/^https?:\/\//.test(origin)) ||
    (origin && !loopback.test(URL.parse(origin)?.host ?? ""))
  )
    return Result.fail("payment_unavailable");
  const user = await currentUserId(),
    parsed = input.safeParse(raw);
  if (!user) return Result.fail("payment_signin");
  if (!parsed.success) return Result.fail("payment_unavailable");
  try {
    return Result.ok(
      await simulateOwnedOrderPayment(
        getDatabase(),
        user,
        parsed.data.orderId,
        parsed.data.provider,
      ),
    );
  } catch (error) {
    return Result.fail(error instanceof PaymentError ? error.code : "payment_processing_failed");
  }
}

export async function submitWholeOrderRefund(id: number) {
  const actor = await currentUserId();
  if (!actor || !Number.isSafeInteger(id) || id < 1) return Result.fail("refund_permission_denied");
  try {
    return Result.ok(await startWholeOrderRefund(getDatabase(), actor, id));
  } catch (error) {
    return Result.fail(
      error instanceof PaymentError ? error.code : "refund_submission_unconfirmed",
    );
  }
}

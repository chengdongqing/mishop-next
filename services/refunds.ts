"use server";
import { getDatabase } from "@/infrastructure/database";
import { currentUserId } from "@/modules/auth/session";
import { startWholeOrderRefund } from "@/modules/payments/refunds";
import { Result } from "@/lib/result";
import { PaymentError } from "@/modules/payments/protocol";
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

import "server-only";
import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { Transaction } from "@/infrastructure/database";
import type { CustomizationSnapshot } from "@/types/customization";
import { snapshotIdentity, validCustomization } from "@/modules/cart/customization";
import {
  hasNativeLocalTest,
  parseNativeLocalTest,
} from "@/modules/customization/native-local-test";
import { nativeCheckoutConfig } from "@/modules/customization/checkout-mode";
import { localPaymentSimulationEnabled } from "@/modules/payments/simulation";
import { paymentAttempts } from "@/modules/payments/schema";
import { toMinor } from "@/modules/payments/protocol";

/** Historical virtual-carrier sentinel; never generated for new orders. */
export const simulatedCarrier = "SIMULATED";
const loopback = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/;
export const simulatedPaymentReference = (reference: string | null | undefined) =>
  !!reference?.startsWith("SIMULATED-");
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

type SavedLine = {
  lineKey?: string | null;
  customization: CustomizationSnapshot | null | undefined;
};
type SavedOrder = {
  id: number;
  amount: string;
  paymentMethod: string | null;
  paymentReference: string | null;
  paymentTime: Date | null;
};
/** Only an immutable synthetic ledger entry, not a client flag or string prefix,
 * authorizes sandbox fulfillment. Caller holds the order row lock. */
export async function verifiedSimulatedOrder(
  tx: Transaction,
  order: SavedOrder,
  lines: SavedLine[],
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

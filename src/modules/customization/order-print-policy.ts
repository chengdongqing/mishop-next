import "server-only";
import { nativeCheckoutConfig } from "./checkout-mode";
import {
  localPaymentSimulationEnabled,
  simulationRequestAllowed,
} from "@/modules/payments/simulation";
import { OrderStatus } from "@/enums/order";

export function paidPrintStatus(status: string) {
  return [
    OrderStatus.PENDING_PACKING,
    OrderStatus.PENDING_SHIPPING,
    OrderStatus.PENDING_DELIVERY,
    OrderStatus.COMPLETED,
  ].some((value) => value === status);
}

export function localTestPrintEnabled() {
  return nativeCheckoutConfig()?.mode === "local_development" && localPaymentSimulationEnabled();
}

export function localTestPrintMutation(request?: Pick<Headers, "get">) {
  return localTestPrintEnabled() && simulationRequestAllowed(request);
}

/** Local same-origin GET navigation has no Origin header. Reject cross-site
 * and same-site sibling origins; require a loopback host even for direct navigation. */
export function localTestPrintRead(request?: Pick<Headers, "get">) {
  if (!localTestPrintEnabled() || !request) return false;
  const host = request.get("host");
  const origin = request.get("origin");
  const site = request.get("sec-fetch-site");
  if (
    !host ||
    !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/.test(host) ||
    (site !== "same-origin" && site !== "none") ||
    (origin && !simulationRequestAllowed(request))
  )
    return false;
  return true;
}

/** Shared receipt predicates for generation and download. Alias p is the ledger,
 * o the order. A synthetic receipt never satisfies the real-payment branch. */
export const localPrintReceipt = `
  DATABASE()='mishop' AND p.order_id=o.id AND p.active_order_id=o.id
  AND p.state='simulated' AND LEFT(o.payment_order_number,10)='SIMULATED-'
  AND p.merchant_trade_no=o.payment_order_number AND p.provider=o.payment_method
  AND p.verified_at IS NULL AND p.provider_transaction_id IS NULL AND p.paid_at IS NULL
  AND o.payment_time IS NOT NULL AND p.amount_minor=o.payable_amount*100 AND p.currency='CNY'
`;
export const verifiedPrintReceipt = `
  p.order_id=o.id AND p.verified_at IS NOT NULL AND p.paid_at IS NOT NULL
  AND p.provider_transaction_id=o.payment_order_number
  AND p.amount_minor=o.payable_amount*100 AND p.currency='CNY'
  AND LEFT(o.payment_order_number,10)<>'SIMULATED-'
`;

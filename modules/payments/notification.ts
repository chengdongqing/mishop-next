import type { PaymentAdapter, PaymentNotice } from "./protocol";
/** The callback decoding/verification boundary shared by the provider HTTP
 * handler and the isolated, in-process signed simulator. No settlement here. */
export async function verifyPaymentNotification(
  adapter: PaymentAdapter,
  request: Request,
): Promise<PaymentNotice> {
  return adapter.paymentNotice(request);
}

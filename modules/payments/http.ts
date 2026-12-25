import { getDatabase } from "@/infrastructure/database";
import { configuredPaymentAdapter } from "./adapters";
import { verifyPaymentNotification } from "./notification";
import { applyVerifiedPayment } from "./repository";
import { PaymentError, type PaymentProvider } from "./protocol";

export function paymentFailure(error: unknown) {
  const code = error instanceof PaymentError ? error.code : "payment_processing_failed";
  // Return only known symbolic codes; never log/return provider bodies, keys,
  // form signatures, or private buyer information.
  return Response.json(
    { error: code },
    {
      status: error instanceof PaymentError ? error.status : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
export async function paymentNotify(provider: PaymentProvider, request: Request) {
  try {
    const notice = await verifyPaymentNotification(configuredPaymentAdapter(provider), request);
    await applyVerifiedPayment(getDatabase(), provider, notice.result, notice);
    return provider === "wechat_pay"
      ? new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } })
      : new Response("success", {
          status: 200,
          headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
        });
  } catch (error) {
    const status = error instanceof PaymentError ? error.status : 503;
    return provider === "wechat_pay"
      ? Response.json(
          { code: "FAIL", message: "Notification not processed" },
          { status, headers: { "Cache-Control": "no-store" } },
        )
      : new Response("failure", {
          status,
          headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
        });
  }
}

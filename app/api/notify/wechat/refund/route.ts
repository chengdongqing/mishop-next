import { getDatabase } from "@/infrastructure/database";
import { configuredPaymentAdapter } from "@/modules/payments/adapters";
import { applyVerifiedRefund } from "@/modules/payments/refunds";
import { PaymentError, requirePayment } from "@/modules/payments/protocol";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const adapter = configuredPaymentAdapter("wechat_pay");
    requirePayment(adapter.refundNotice);
    const notice = await adapter.refundNotice(request);
    await applyVerifiedRefund(getDatabase(), "wechat_pay", notice.result, notice);
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json(
      { code: "FAIL", message: "Notification not processed" },
      {
        status: error instanceof PaymentError ? error.status : 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}

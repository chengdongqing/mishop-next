import { paymentNotify } from "@/modules/payments/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return paymentNotify("alipay", request);
}

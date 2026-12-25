import { randomUUID } from "node:crypto";

export const paymentProviders = ["wechat_pay", "alipay"] as const;
export type PaymentProvider = (typeof paymentProviders)[number];
export type PaymentCurrency = "CNY";

export class PaymentError extends Error {
  constructor(
    public readonly code: string,
    public readonly status = 409,
  ) {
    // This message is safe to expose; do not include provider bodies/credentials.
    super(code);
  }
}

export function requirePayment(
  condition: unknown,
  code = "payment_verification_failed",
): asserts condition {
  if (!condition) throw new PaymentError(code, 400);
}

/** Convert decimal currency strings without floating point arithmetic. */
export function toMinor(value: string) {
  requirePayment(/^\d{1,15}(?:\.\d{1,2})?$/.test(value), "invalid_payment_amount");
  const [whole, fraction = ""] = value.split(".");
  const integer = BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
  requirePayment(
    integer > BigInt(0) && integer <= BigInt(Number.MAX_SAFE_INTEGER),
    "invalid_payment_amount",
  );
  return Number(integer);
}
export function fromMinor(value: number) {
  requirePayment(Number.isSafeInteger(value) && value > 0, "invalid_payment_amount");
  return Math.floor(value / 100) + "." + String(value % 100).padStart(2, "0");
}
export function validMinor(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}
export function paymentReference(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value);
}
export function providerReference(value: unknown): value is string {
  // Provider identifiers are opaque identifiers, not tokens or callback content.
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}
export function newMerchantReference() {
  return randomUUID().replaceAll("-", "");
}
export function providerTime(value: unknown): Date {
  requirePayment(
    typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value),
  );
  const date = new Date(value);
  requirePayment(Number.isFinite(date.getTime()) && date.getTime() <= Date.now() + 5 * 60_000);
  return date;
}
export function shanghaiTimestamp(date: Date) {
  // Alipay's API uses Asia/Shanghai wall-clock time, independent of server TZ.
  const shifted = new Date(date.getTime() + 8 * 3600_000);
  return shifted.toISOString().slice(0, 19).replace("T", " ");
}
export function alipayTime(value: unknown) {
  requirePayment(typeof value === "string" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value));
  const result = providerTime(value.replace(" ", "T") + "+08:00");
  requirePayment(shanghaiTimestamp(result) === value);
  return result;
}
export function object(value: unknown): Record<string, unknown> {
  requirePayment(value !== null && typeof value === "object" && !Array.isArray(value));
  return value as Record<string, unknown>;
}
export function parseJson(raw: string) {
  try {
    return object(JSON.parse(raw));
  } catch {
    throw new PaymentError("invalid_provider_message", 400);
  }
}
export async function boundedText(message: Request | Response, limit = 256 * 1024) {
  const length = message.headers.get("content-length");
  requirePayment(
    !length || (/^\d+$/.test(length) && Number(length) <= limit),
    "provider_message_too_large",
  );
  if (!message.body) return "";
  const reader = message.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      requirePayment(size <= limit, "provider_message_too_large");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(Buffer.concat(chunks));
  } catch {
    throw new PaymentError("invalid_provider_message", 400);
  }
}
export type PaymentTransport = (url: string, options: RequestInit) => Promise<Response>;
export const paymentTransport: PaymentTransport = (url, options) => fetch(url, options);

export type PaymentCreateInput = {
  merchantTradeNo: string;
  orderId: number;
  amountMinor: number;
  currency: PaymentCurrency;
  expiresAt: Date;
};
export type PaymentPresentation = { kind: "qr" | "redirect"; value: string };
export type PaymentQueryResult =
  | { status: "waiting" | "closed" | "not_found" | "unknown"; merchantTradeNo: string }
  | {
      status: "paid";
      merchantTradeNo: string;
      transactionId: string;
      amountMinor: number;
      currency: PaymentCurrency;
      paidAt: Date;
    };
export type RefundInput = {
  merchantTradeNo: string;
  merchantRefundNo: string;
  transactionId: string;
  totalMinor: number;
  refundMinor: number;
  currency: PaymentCurrency;
};
export type RefundResult =
  | { status: "not_found"; merchantRefundNo: string }
  | { status: "unknown"; merchantRefundNo: string }
  | {
      status: "pending" | "succeeded" | "failed";
      merchantRefundNo: string;
      merchantTradeNo: string;
      transactionId: string;
      providerRefundId: string | null;
      totalMinor: number;
      refundMinor: number;
      currency: PaymentCurrency;
      refundedAt: Date | null;
    };
export type PaymentNotice = { notificationId: string; result: PaymentQueryResult };
export type RefundNotice = { notificationId: string; result: RefundResult };
export interface PaymentAdapter {
  provider: PaymentProvider;
  create(input: PaymentCreateInput): Promise<PaymentPresentation>;
  query(merchantTradeNo: string): Promise<PaymentQueryResult>;
  close(merchantTradeNo: string): Promise<boolean>;
  refund(input: RefundInput): Promise<RefundResult>;
  queryRefund(input: RefundInput): Promise<RefundResult>;
  paymentNotice(request: Request): Promise<PaymentNotice>;
  refundNotice?(request: Request): Promise<RefundNotice>;
}

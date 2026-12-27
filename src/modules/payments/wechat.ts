import { createDecipheriv, randomBytes, sign, verify } from "node:crypto";
import type { WechatPayConfig } from "./config";
import {
  boundedText,
  object,
  parseJson,
  paymentReference,
  paymentTransport,
  PaymentError,
  providerReference,
  providerTime,
  requirePayment,
  validMinor,
  type PaymentAdapter,
  type PaymentQueryResult,
  type PaymentTransport,
  type RefundInput,
  type RefundResult,
} from "./protocol";

const gateway = "https://api.mch.weixin.qq.com";
const maxSkew = 5 * 60;
const base64 = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  /^[A-Za-z0-9+/]+={0,2}$/.test(value) &&
  value.length % 4 === 0;

/** WeChat v3 signs timestamp, nonce, and the original response/notify body. */
export function verifyWechatSignature(
  config: WechatPayConfig,
  headers: Headers,
  raw: string,
  now = Math.floor(Date.now() / 1000),
) {
  const timestamp = headers.get("Wechatpay-Timestamp"),
    nonce = headers.get("Wechatpay-Nonce"),
    serial = headers.get("Wechatpay-Serial"),
    signature = headers.get("Wechatpay-Signature");
  requirePayment(
    timestamp &&
      /^\d{10}$/.test(timestamp) &&
      Math.abs(Number(timestamp) - now) <= maxSkew &&
      nonce &&
      /^[A-Za-z0-9_-]{1,128}$/.test(nonce) &&
      serial === config.platformSerial &&
      base64(signature) &&
      signature.length <= 1024,
  );
  const message = timestamp + "\n" + nonce + "\n" + raw + "\n";
  requirePayment(
    verify(
      "RSA-SHA256",
      Buffer.from(message),
      config.platformKey,
      Buffer.from(signature, "base64"),
    ),
  );
}
/** AES-GCM authenticated decryption is performed only after RSA verification. */
export function decryptWechatResource(config: WechatPayConfig, value: unknown) {
  const resource = object(value);
  requirePayment(
    resource.algorithm === "AEAD_AES_256_GCM" &&
      typeof resource.nonce === "string" &&
      Buffer.byteLength(resource.nonce) === 12 &&
      typeof resource.associated_data === "string" &&
      Buffer.byteLength(resource.associated_data) <= 1024 &&
      base64(resource.ciphertext) &&
      resource.ciphertext.length <= 256 * 1024,
  );
  const encrypted = Buffer.from(resource.ciphertext, "base64");
  requirePayment(encrypted.length > 16);
  try {
    const decipher = createDecipheriv("aes-256-gcm", config.apiV3Key, resource.nonce);
    decipher.setAAD(Buffer.from(resource.associated_data));
    decipher.setAuthTag(encrypted.subarray(-16));
    const plaintext = Buffer.concat([
      decipher.update(encrypted.subarray(0, -16)),
      decipher.final(),
    ]);
    return parseJson(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(plaintext));
  } catch {
    throw new PaymentError("payment_verification_failed", 400);
  }
}
export function wechatAuthorization(
  config: WechatPayConfig,
  method: "GET" | "POST",
  path: string,
  body: string,
  timestamp = Math.floor(Date.now() / 1000),
  nonce = randomBytes(16).toString("hex"),
) {
  const plaintext = [method, path, String(timestamp), nonce, body, ""].join("\n");
  const signature = sign("RSA-SHA256", Buffer.from(plaintext), config.signingKey).toString(
    "base64",
  );
  return `WECHATPAY2-SHA256-RSA2048 mchid="${config.merchantId}",nonce_str="${nonce}",timestamp="${timestamp}",serial_no="${config.merchantSerial}",signature="${signature}"`;
}
async function call(
  config: WechatPayConfig,
  transport: PaymentTransport,
  method: "GET" | "POST",
  path: string,
  value?: Record<string, unknown>,
) {
  // Only this constant provider origin is reachable; no redirects or caller URL.
  requirePayment(path.startsWith("/v3/") && !path.includes("\\") && !path.includes("#"));
  const body = value ? JSON.stringify(value) : "";
  let response: Response;
  try {
    response = await transport(gateway + path, {
      method,
      headers: {
        Authorization: wechatAuthorization(config, method, path, body),
        Accept: "application/json",
        "Content-Type": "application/json",
        "Wechatpay-Serial": config.platformSerial,
      },
      body: method === "POST" ? body : undefined,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new PaymentError("payment_provider_unavailable", 503);
  }
  const raw = await boundedText(response);
  // Signed responses are mandatory, including 204 close acknowledgements.
  verifyWechatSignature(config, response.headers, raw);
  const data = raw ? parseJson(raw) : {};
  return { status: response.status, ok: response.ok, data };
}
function paymentResult(
  config: WechatPayConfig,
  result: Record<string, unknown>,
  expected?: string,
): PaymentQueryResult {
  requirePayment(
    result.appid === config.appId &&
      result.mchid === config.merchantId &&
      result.trade_type === "NATIVE" &&
      paymentReference(result.out_trade_no) &&
      (!expected || result.out_trade_no === expected),
  );
  const merchantTradeNo = result.out_trade_no;
  if (result.trade_state === "SUCCESS") {
    const amount = object(result.amount);
    requirePayment(
      providerReference(result.transaction_id) &&
        validMinor(amount.total) &&
        amount.currency === "CNY",
    );
    return {
      status: "paid",
      merchantTradeNo,
      transactionId: result.transaction_id,
      amountMinor: amount.total,
      currency: "CNY",
      paidAt: providerTime(result.success_time),
    };
  }
  if (result.trade_state === "NOTPAY" || result.trade_state === "USERPAYING")
    return { status: "waiting", merchantTradeNo };
  if (result.trade_state === "CLOSED") return { status: "closed", merchantTradeNo };
  // REFUND etc. must not be confused with a never-paid order.
  return { status: "unknown", merchantTradeNo };
}
function refundResult(
  config: WechatPayConfig,
  result: Record<string, unknown>,
  notice: boolean,
  expected?: RefundInput,
): RefundResult {
  // Domestic refund notification includes mchid, but query/creation may omit it.
  requirePayment(
    (notice
      ? result.mchid === config.merchantId
      : result.mchid === undefined || result.mchid === config.merchantId) &&
      paymentReference(result.out_refund_no) &&
      paymentReference(result.out_trade_no) &&
      providerReference(result.transaction_id) &&
      providerReference(result.refund_id),
  );
  const amount = object(result.amount);
  // Domestic refund notification omits currency; query/creation provides CNY.
  requirePayment(
    validMinor(amount.total) &&
      validMinor(amount.refund) &&
      amount.refund <= amount.total &&
      (notice
        ? amount.currency === undefined || amount.currency === "CNY"
        : amount.currency === "CNY"),
  );
  if (expected)
    requirePayment(
      result.out_refund_no === expected.merchantRefundNo &&
        result.out_trade_no === expected.merchantTradeNo &&
        result.transaction_id === expected.transactionId &&
        amount.total === expected.totalMinor &&
        amount.refund === expected.refundMinor,
    );
  const state = notice ? result.refund_status : result.status;
  requirePayment(["SUCCESS", "PROCESSING", "CLOSED", "ABNORMAL"].includes(String(state)));
  return {
    status: state === "SUCCESS" ? "succeeded" : state === "PROCESSING" ? "pending" : "failed",
    merchantRefundNo: result.out_refund_no,
    merchantTradeNo: result.out_trade_no,
    transactionId: result.transaction_id,
    providerRefundId: result.refund_id,
    totalMinor: amount.total,
    refundMinor: amount.refund,
    currency: "CNY",
    refundedAt: state === "SUCCESS" ? providerTime(result.success_time) : null,
  };
}
async function notification(config: WechatPayConfig, request: Request) {
  requirePayment(request.headers.get("content-type")?.toLowerCase().startsWith("application/json"));
  const raw = await boundedText(request);
  verifyWechatSignature(config, request.headers, raw);
  const envelope = parseJson(raw);
  requirePayment(providerReference(envelope.id) && envelope.resource_type === "encrypt-resource");
  return {
    id: envelope.id,
    event: envelope.event_type,
    resource: decryptWechatResource(config, envelope.resource),
  };
}

export function wechatAdapter(
  config: WechatPayConfig,
  transport: PaymentTransport = paymentTransport,
): PaymentAdapter {
  return {
    provider: "wechat_pay",
    async create(input) {
      requirePayment(
        paymentReference(input.merchantTradeNo) &&
          validMinor(input.amountMinor) &&
          input.amountMinor <= 2_147_483_647 &&
          input.currency === "CNY" &&
          input.expiresAt.getTime() > Date.now(),
      );
      const response = await call(config, transport, "POST", "/v3/pay/transactions/native", {
        appid: config.appId,
        mchid: config.merchantId,
        description: "MiShop order " + input.orderId,
        out_trade_no: input.merchantTradeNo,
        time_expire: input.expiresAt.toISOString().replace(/\.\d{3}Z$/, "+00:00"),
        notify_url: config.origin + "/api/notify/wechat",
        amount: { total: input.amountMinor, currency: "CNY" },
      });
      requirePayment(
        response.ok &&
          typeof response.data.code_url === "string" &&
          /^weixin:\/\/wxpay\/bizpayurl\?[^\s<>]{1,1024}$/.test(response.data.code_url),
        "payment_creation_unconfirmed",
      );
      return { kind: "qr", value: response.data.code_url };
    },
    async query(merchantTradeNo) {
      requirePayment(paymentReference(merchantTradeNo));
      const response = await call(
        config,
        transport,
        "GET",
        `/v3/pay/transactions/out-trade-no/${encodeURIComponent(merchantTradeNo)}?mchid=${config.merchantId}`,
      );
      if (response.status === 404 && response.data.code === "ORDER_NOT_EXIST")
        return { status: "not_found", merchantTradeNo };
      requirePayment(response.ok, "payment_query_unconfirmed");
      return paymentResult(config, response.data, merchantTradeNo);
    },
    async close(merchantTradeNo) {
      requirePayment(paymentReference(merchantTradeNo));
      const response = await call(
        config,
        transport,
        "POST",
        `/v3/pay/transactions/out-trade-no/${encodeURIComponent(merchantTradeNo)}/close`,
        { mchid: config.merchantId },
      );
      return response.status === 204;
    },
    async refund(input) {
      requirePayment(
        paymentReference(input.merchantTradeNo) &&
          paymentReference(input.merchantRefundNo) &&
          providerReference(input.transactionId) &&
          validMinor(input.totalMinor) &&
          validMinor(input.refundMinor) &&
          input.refundMinor <= input.totalMinor &&
          input.currency === "CNY",
      );
      const response = await call(config, transport, "POST", "/v3/refund/domestic/refunds", {
        transaction_id: input.transactionId,
        out_refund_no: input.merchantRefundNo,
        reason: "Order refund",
        notify_url: config.origin + "/api/notify/wechat/refund",
        amount: { refund: input.refundMinor, total: input.totalMinor, currency: "CNY" },
      });
      requirePayment(response.ok, "refund_submission_unconfirmed");
      return refundResult(config, response.data, false, input);
    },
    async queryRefund(input) {
      requirePayment(paymentReference(input.merchantRefundNo));
      const response = await call(
        config,
        transport,
        "GET",
        `/v3/refund/domestic/refunds/${encodeURIComponent(input.merchantRefundNo)}`,
      );
      if (response.status === 404 && response.data.code === "RESOURCE_NOT_EXISTS")
        return { status: "not_found", merchantRefundNo: input.merchantRefundNo };
      requirePayment(response.ok, "refund_query_unconfirmed");
      return refundResult(config, response.data, false, input);
    },
    async paymentNotice(request) {
      const verified = await notification(config, request);
      requirePayment(verified.event === "TRANSACTION.SUCCESS");
      const result = paymentResult(config, verified.resource);
      requirePayment(result.status === "paid");
      return { notificationId: verified.id, result };
    },
    async refundNotice(request) {
      const verified = await notification(config, request);
      requirePayment(
        ["REFUND.SUCCESS", "REFUND.ABNORMAL", "REFUND.CLOSED"].includes(String(verified.event)),
      );
      const result = refundResult(config, verified.resource, true);
      requirePayment(
        verified.event === "REFUND.SUCCESS"
          ? result.status === "succeeded"
          : result.status === "failed",
      );
      return { notificationId: verified.id, result };
    },
  };
}

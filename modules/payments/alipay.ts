import { sign, verify } from "node:crypto";
import type { AlipayConfig } from "./config";
import {
  alipayTime,
  boundedText,
  fromMinor,
  object,
  paymentReference,
  paymentTransport,
  PaymentError,
  providerReference,
  requirePayment,
  shanghaiTimestamp,
  toMinor,
  validMinor,
  type PaymentAdapter,
  type PaymentQueryResult,
  type PaymentTransport,
  type RefundInput,
  type RefundResult,
} from "./protocol";

const gateway = "https://openapi.alipay.com/gateway.do";
type Parameters = Record<string, string>;
const base64 = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= 1024 &&
  value.length % 4 === 0 &&
  /^[A-Za-z0-9+/]+={0,2}$/.test(value);

export function alipayCanonical(params: Parameters, notification = false) {
  return Object.keys(params)
    .sort()
    .filter((key) => key !== "sign" && (!notification || key !== "sign_type") && params[key] !== "")
    .map((key) => key + "=" + params[key])
    .join("&");
}
export function signAlipayRequest(
  config: AlipayConfig,
  method: string,
  content: Record<string, unknown>,
  extra: Parameters = {},
  now = new Date(),
) {
  const params: Parameters = {
    app_id: config.appId,
    method,
    format: "JSON",
    charset: "utf-8",
    sign_type: "RSA2",
    timestamp: shanghaiTimestamp(now),
    version: "1.0",
    ...extra,
    biz_content: JSON.stringify(content),
  };
  return {
    ...params,
    sign: sign("RSA-SHA256", Buffer.from(alipayCanonical(params)), config.signingKey).toString(
      "base64",
    ),
  };
}

/** URL-encoded notifications are parsed exactly once. Ambiguous duplicate keys
 * and malformed UTF-8 escapes are rejected rather than canonicalized silently. */
export function parseAlipayForm(raw: string): Parameters {
  const params: Parameters = Object.create(null);
  try {
    for (const pair of raw.split("&")) {
      const index = pair.indexOf("=");
      requirePayment(index > 0);
      const decode = (value: string) => decodeURIComponent(value.replaceAll("+", " "));
      const key = decode(pair.slice(0, index)),
        value = decode(pair.slice(index + 1));
      requirePayment(/^[A-Za-z0-9_]{1,64}$/.test(key) && !Object.hasOwn(params, key));
      params[key] = value;
    }
  } catch {
    throw new PaymentError("invalid_provider_message", 400);
  }
  return params;
}
export function verifyAlipayNotification(config: AlipayConfig, raw: string): Parameters {
  const params = parseAlipayForm(raw);
  requirePayment(params.sign_type === "RSA2" && base64(params.sign));
  requirePayment(
    verify(
      "RSA-SHA256",
      Buffer.from(alipayCanonical(params, true)),
      config.platformKey,
      Buffer.from(params.sign, "base64"),
    ),
  );
  requirePayment(params.app_id === config.appId && params.seller_id === config.sellerId);
  requirePayment(params.currency === undefined || params.currency === "CNY");
  requirePayment(params.trans_currency === undefined || params.trans_currency === "CNY");
  return params;
}

/** Extract exact signed top-level JSON value bytes; never sign JSON.stringify
 * of a parsed gateway response. Reject duplicate envelope fields. */
function envelopeValues(raw: string) {
  const values: Record<string, { raw: string; value: unknown }> = Object.create(null);
  let i = 0;
  const skip = () => {
    while (i < raw.length && /[ \t\r\n]/.test(raw[i])) i++;
  };
  const string = () => {
    requirePayment(raw[i] === '"');
    const start = i++;
    for (; i < raw.length; i++) {
      if (raw[i] === "\\") {
        i++;
        continue;
      }
      if (raw[i] === '"') {
        i++;
        return raw.slice(start, i);
      }
    }
    throw new PaymentError("invalid_provider_message", 400);
  };
  const value = () => {
    const start = i;
    if (raw[i] === '"') {
      string();
      return raw.slice(start, i);
    }
    let braces = 0,
      brackets = 0;
    for (; i < raw.length;) {
      const char = raw[i];
      if (char === '"') {
        string();
        continue;
      }
      if (char === "{") braces++;
      else if (char === "[") brackets++;
      else if (char === "}") {
        if (braces === 0 && brackets === 0) break;
        braces--;
      } else if (char === "]") brackets--;
      else if (char === "," && braces === 0 && brackets === 0) break;
      requirePayment(braces >= 0 && brackets >= 0);
      i++;
    }
    requirePayment(braces === 0 && brackets === 0 && i > start);
    return raw.slice(start, i).trimEnd();
  };
  try {
    skip();
    requirePayment(raw[i++] === "{");
    skip();
    while (raw[i] !== "}") {
      const key = JSON.parse(string()) as string;
      requirePayment(!Object.hasOwn(values, key));
      skip();
      requirePayment(raw[i++] === ":");
      skip();
      const rawValue = value();
      values[key] = { raw: rawValue, value: JSON.parse(rawValue) };
      skip();
      if (raw[i] === "}") break;
      requirePayment(raw[i++] === ",");
      skip();
      requirePayment(raw[i] !== "}");
    }
    requirePayment(raw[i++] === "}");
    skip();
    requirePayment(i === raw.length);
    return values;
  } catch {
    throw new PaymentError("invalid_provider_message", 400);
  }
}
export function verifyAlipayResponse(
  config: Pick<AlipayConfig, "platformKey">,
  method: string,
  raw: string,
) {
  const values = envelopeValues(raw),
    name = method.replaceAll(".", "_") + "_response";
  // An authenticated business error is useful for safe retry decisions.
  requirePayment(!(Object.hasOwn(values, name) && Object.hasOwn(values, "error_response")));
  const response = values[name] ?? values.error_response;
  const signature = values.sign?.value;
  requirePayment(
    response && base64(signature) && (!values.sign_type || values.sign_type.value === "RSA2"),
  );
  requirePayment(
    verify(
      "RSA-SHA256",
      Buffer.from(response.raw),
      config.platformKey,
      Buffer.from(signature, "base64"),
    ),
  );
  return object(response.value);
}
async function call(
  config: AlipayConfig,
  transport: PaymentTransport,
  method: string,
  content: Record<string, unknown>,
) {
  const params = signAlipayRequest(config, method, content);
  let response: Response;
  try {
    response = await transport(gateway, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
        Accept: "application/json",
      },
      body: new URLSearchParams(params).toString(),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new PaymentError("payment_provider_unavailable", 503);
  }
  const result = verifyAlipayResponse(config, method, await boundedText(response));
  requirePayment(response.ok, "payment_provider_unavailable");
  // The gateway response is verified in the context of the signed app_id request.
  // Some v2 API response types omit these fields; if present, enforce both.
  requirePayment(result.app_id === undefined || result.app_id === config.appId);
  requirePayment(result.seller_id === undefined || result.seller_id === config.sellerId);
  requirePayment(result.currency === undefined || result.currency === "CNY");
  requirePayment(result.trans_currency === undefined || result.trans_currency === "CNY");
  return result;
}
function paymentResult(data: Record<string, unknown>, expected?: string): PaymentQueryResult {
  requirePayment(
    paymentReference(data.out_trade_no) && (!expected || data.out_trade_no === expected),
  );
  const merchantTradeNo = data.out_trade_no;
  if (data.trade_status === "TRADE_SUCCESS" || data.trade_status === "TRADE_FINISHED") {
    requirePayment(providerReference(data.trade_no) && typeof data.total_amount === "string");
    return {
      status: "paid",
      merchantTradeNo,
      transactionId: data.trade_no,
      amountMinor: toMinor(data.total_amount),
      currency: "CNY",
      paidAt: alipayTime(data.gmt_payment ?? data.send_pay_date),
    };
  }
  if (data.trade_status === "WAIT_BUYER_PAY") return { status: "waiting", merchantTradeNo };
  // TRADE_CLOSED can also mean a paid transaction was subsequently refunded;
  // never interpret this status alone as proven unpaid.
  return { status: "unknown", merchantTradeNo };
}
function refundResult(
  input: RefundInput,
  data: Record<string, unknown>,
  isQuery: boolean,
): RefundResult {
  requirePayment(
    data.code === "10000" &&
      data.out_trade_no === input.merchantTradeNo &&
      data.trade_no === input.transactionId,
  );
  // A successful refund submit is followed by a signed query. No immediate
  // success from a fund_change or ambiguous return code.
  if (!isQuery) return { status: "unknown", merchantRefundNo: input.merchantRefundNo };
  requirePayment(
    data.out_request_no === input.merchantRefundNo &&
      typeof data.total_amount === "string" &&
      typeof data.refund_amount === "string",
  );
  requirePayment(
    toMinor(data.total_amount) === input.totalMinor &&
      toMinor(data.refund_amount) === input.refundMinor,
  );
  const status = data.refund_status === "REFUND_SUCCESS" ? "succeeded" : "pending";
  return {
    status,
    merchantRefundNo: input.merchantRefundNo,
    merchantTradeNo: input.merchantTradeNo,
    transactionId: input.transactionId,
    // The Alipay query response does not expose a separate verified refund id.
    providerRefundId: null,
    totalMinor: input.totalMinor,
    refundMinor: input.refundMinor,
    currency: "CNY",
    refundedAt:
      status === "succeeded" && data.gmt_refund_pay ? alipayTime(data.gmt_refund_pay) : null,
  };
}

export function alipayAdapter(
  config: AlipayConfig,
  transport: PaymentTransport = paymentTransport,
): PaymentAdapter {
  return {
    provider: "alipay",
    async create(input) {
      requirePayment(
        paymentReference(input.merchantTradeNo) &&
          validMinor(input.amountMinor) &&
          input.amountMinor <= 10_000_000_000 &&
          input.currency === "CNY" &&
          input.expiresAt.getTime() > Date.now(),
      );
      // PC website payment uses Alipay's own cashier. No external QR generator
      // or fake notification, and return_url is never trusted as payment proof.
      const params = signAlipayRequest(
        config,
        "alipay.trade.page.pay",
        {
          out_trade_no: input.merchantTradeNo,
          total_amount: fromMinor(input.amountMinor),
          subject: "MiShop order " + input.orderId,
          product_code: "FAST_INSTANT_TRADE_PAY",
          seller_id: config.sellerId,
          time_expire: shanghaiTimestamp(input.expiresAt),
        },
        {
          notify_url: config.origin + "/api/notify/alipay",
          return_url: config.origin + "/orders/pay?id=" + input.orderId,
        },
      );
      return { kind: "redirect", value: gateway + "?" + new URLSearchParams(params).toString() };
    },
    async query(merchantTradeNo) {
      requirePayment(paymentReference(merchantTradeNo));
      const data = await call(config, transport, "alipay.trade.query", {
        out_trade_no: merchantTradeNo,
      });
      if (data.code === "40004" && data.sub_code === "ACQ.TRADE_NOT_EXIST")
        return { status: "not_found", merchantTradeNo };
      requirePayment(data.code === "10000", "payment_query_unconfirmed");
      return paymentResult(data, merchantTradeNo);
    },
    async close(merchantTradeNo) {
      requirePayment(paymentReference(merchantTradeNo));
      const result = await call(config, transport, "alipay.trade.close", {
        out_trade_no: merchantTradeNo,
      });
      return result.code === "10000" && result.out_trade_no === merchantTradeNo;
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
      const data = await call(config, transport, "alipay.trade.refund", {
        trade_no: input.transactionId,
        refund_amount: fromMinor(input.refundMinor),
        out_request_no: input.merchantRefundNo,
        refund_reason: "Order refund",
      });
      return refundResult(input, data, false);
    },
    async queryRefund(input) {
      requirePayment(
        paymentReference(input.merchantRefundNo) && providerReference(input.transactionId),
      );
      const data = await call(config, transport, "alipay.trade.fastpay.refund.query", {
        trade_no: input.transactionId,
        out_request_no: input.merchantRefundNo,
      });
      if (
        data.code === "40004" &&
        ["TRADE_NOT_EXIST", "ACQ.TRADE_NOT_EXIST"].includes(String(data.sub_code))
      )
        return { status: "not_found", merchantRefundNo: input.merchantRefundNo };
      return refundResult(input, data, true);
    },
    async paymentNotice(request) {
      requirePayment(
        request.headers
          .get("content-type")
          ?.toLowerCase()
          .startsWith("application/x-www-form-urlencoded"),
      );
      const data = verifyAlipayNotification(config, await boundedText(request));
      requirePayment(providerReference(data.notify_id));
      return { notificationId: data.notify_id, result: paymentResult(data) };
    },
  };
}

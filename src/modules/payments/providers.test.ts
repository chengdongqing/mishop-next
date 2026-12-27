import { describe, expect, it, vi } from "vite-plus/test";
import { createCipheriv, generateKeyPairSync, sign, verify } from "node:crypto";
import { wechatAdapter, verifyWechatSignature } from "./wechat";
import { alipayAdapter, verifyAlipayResponse } from "./alipay";
import { alipayCanonical, shanghaiTimestamp } from "@/infrastructure/alipay-wire";
import { paymentConfig, type WechatPayConfig, type AlipayConfig } from "./config";
import { toMinor, fromMinor } from "./protocol";
const merchant = generateKeyPairSync("rsa", { modulusLength: 2048 });
const platform = generateKeyPairSync("rsa", { modulusLength: 2048 });
const wx: WechatPayConfig = {
  provider: "wechat_pay",
  origin: "https://merchant.example.com",
  appId: "wxsynthetic1234",
  merchantId: "1234567890",
  merchantSerial: "AABBCCDDEEFF0011",
  platformSerial: "112233445566AABB",
  signingKey: merchant.privateKey,
  platformKey: platform.publicKey,
  apiV3Key: Buffer.alloc(32, 7),
};
const ali: AlipayConfig = {
  provider: "alipay",
  origin: wx.origin,
  appId: "123456789000",
  sellerId: "123456789001",
  signingKey: merchant.privateKey,
  platformKey: platform.publicKey,
};
const payment = {
  appid: wx.appId,
  mchid: wx.merchantId,
  trade_type: "NATIVE",
  out_trade_no: "synthetic-order",
  trade_state: "SUCCESS",
  transaction_id: "synthetic-receipt",
  amount: { total: 1200, currency: "CNY" },
  success_time: new Date().toISOString(),
};
function wxHeaders(raw: string, delta = 0) {
  const stamp = String(Math.floor(Date.now() / 1000) + delta),
    nonce = "synthetic-nonce";
  return new Headers({
    "Wechatpay-Timestamp": stamp,
    "Wechatpay-Nonce": nonce,
    "Wechatpay-Serial": wx.platformSerial,
    "Wechatpay-Signature": sign(
      "RSA-SHA256",
      Buffer.from(`${stamp}\n${nonce}\n${raw}\n`),
      platform.privateKey,
    ).toString("base64"),
    "content-type": "application/json",
  });
}
function wxBody(value: unknown, event = "TRANSACTION.SUCCESS") {
  const nonce = "abcdefghijkl",
    associated_data = "synthetic";
  const cipher = createCipheriv("aes-256-gcm", wx.apiV3Key, nonce);
  cipher.setAAD(Buffer.from(associated_data));
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(value)),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
  return JSON.stringify({
    id: "fixture-notice",
    event_type: event,
    resource_type: "encrypt-resource",
    resource: { algorithm: "AEAD_AES_256_GCM", nonce, associated_data, ciphertext },
  });
}
function request(raw: string, headers = wxHeaders(raw)) {
  return new Request("https://merchant.example.com/api/notify/wechat", {
    method: "POST",
    headers,
    body: raw,
  });
}
function aliForm(extra: Record<string, string> = {}) {
  const params = {
    app_id: ali.appId,
    seller_id: ali.sellerId,
    notify_id: "synthetic-notify",
    out_trade_no: "synthetic-order",
    trade_no: "synthetic-receipt",
    trade_status: "TRADE_SUCCESS",
    total_amount: "12.00",
    gmt_payment: shanghaiTimestamp(new Date()),
    sign_type: "RSA2",
    ...extra,
  };
  return new URLSearchParams({
    ...params,
    sign: sign(
      "RSA-SHA256",
      Buffer.from(alipayCanonical(params, true)),
      platform.privateKey,
    ).toString("base64"),
  }).toString();
}
function aliRequest(raw: string) {
  return new Request("https://merchant.example.com/api/notify/alipay", {
    method: "POST",
    body: raw,
    headers: { "content-type": "application/x-www-form-urlencoded" },
  });
}
const denied = vi.fn(async () => {
  throw new Error("offline test transport");
});
describe("verified provider protocols, no network", () => {
  it("uses exact minor units and fails closed without keys", () => {
    expect(toMinor("12.01")).toBe(1201);
    expect(fromMinor(1201)).toBe("12.01");
    for (const value of ["0", "0.001", "-1", "1e3", "999999999999999.99"])
      expect(() => toMinor(value)).toThrow();
    expect(paymentConfig("wechat_pay", {})).toBeNull();
    expect(
      paymentConfig("alipay", {
        MISHOP_PAYMENT_ENABLED: "true",
        MISHOP_PAYMENT_SCHEMA_READY: "true",
      }),
    ).toBeNull();
  });
  it("verifies/decrypts WeChat callback and rejects modified or stale signature", async () => {
    const raw = wxBody(payment);
    expect((await wechatAdapter(wx, denied).paymentNotice(request(raw))).result).toMatchObject({
      status: "paid",
      amountMinor: 1200,
    });
    expect(() => verifyWechatSignature(wx, wxHeaders(raw), raw + " ")).toThrow();
    expect(() => verifyWechatSignature(wx, wxHeaders(raw, -301), raw)).toThrow();
    const h = wxHeaders(raw);
    h.set("Wechatpay-Serial", "wrong");
    await expect(wechatAdapter(wx, denied).paymentNotice(request(raw, h))).rejects.toThrow();
  });
  it.each([
    { mchid: "wrong" },
    { appid: "wrong" },
    { amount: { total: 1200, currency: "USD" } },
    { trade_state: "NOTPAY" },
    { amount: { total: 1.2, currency: "CNY" } },
  ])("rejects authenticated but mismatched WeChat notification %j", async (extra) => {
    await expect(
      wechatAdapter(wx, denied).paymentNotice(request(wxBody({ ...payment, ...extra }))),
    ).rejects.toThrow();
  });
  it("verifies signed merchant creation and uses local QR payload only", async () => {
    const transport = vi.fn(async (url: string, options: RequestInit) => {
      expect(url).toBe("https://api.mch.weixin.qq.com/v3/pay/transactions/native");
      const body = options.body;
      if (typeof body !== "string") throw new Error("Expected a JSON request body");
      expect(JSON.parse(body)).toMatchObject({ amount: { total: 1200, currency: "CNY" } });
      const auth = new Headers(options.headers).get("Authorization")!;
      const fields = Object.fromEntries(
        [...auth.matchAll(/(\w+)="([^"]+)"/g)].map((m) => [m[1], m[2]]),
      );
      expect(
        verify(
          "RSA-SHA256",
          Buffer.from(
            `POST\n/v3/pay/transactions/native\n${fields.timestamp}\n${fields.nonce_str}\n${body}\n`,
          ),
          merchant.publicKey,
          Buffer.from(fields.signature, "base64"),
        ),
      ).toBe(true);
      const raw = JSON.stringify({ code_url: "weixin://wxpay/bizpayurl?fixture=1" });
      return new Response(raw, { headers: wxHeaders(raw) });
    });
    expect(
      await wechatAdapter(wx, transport).create({
        merchantTradeNo: "fixture",
        orderId: 1,
        amountMinor: 1200,
        currency: "CNY",
        expiresAt: new Date(Date.now() + 60000),
      }),
    ).toEqual({ kind: "qr", value: "weixin://wxpay/bizpayurl?fixture=1" });
  });
  it("Alipay signed checkout links and notification verification", async () => {
    const adapter = alipayAdapter(ali, denied);
    const checkout = await adapter.create({
      merchantTradeNo: "fixture",
      orderId: 1,
      amountMinor: 1200,
      currency: "CNY",
      expiresAt: new Date(Date.now() + 60000),
    });
    const url = new URL(checkout.value),
      params = Object.fromEntries(url.searchParams);
    expect(url.origin).toBe("https://openapi.alipay.com");
    expect(
      verify(
        "RSA-SHA256",
        Buffer.from(alipayCanonical(params)),
        merchant.publicKey,
        Buffer.from(params.sign, "base64"),
      ),
    ).toBe(true);
    expect((await adapter.paymentNotice(aliRequest(aliForm()))).result).toMatchObject({
      status: "paid",
      amountMinor: 1200,
    });
    await expect(
      adapter.paymentNotice(aliRequest(aliForm().replace("12.00", "99.00"))),
    ).rejects.toThrow();
    await expect(
      adapter.paymentNotice(aliRequest(aliForm({ seller_id: "wrong" }))),
    ).rejects.toThrow();
    await expect(adapter.paymentNotice(aliRequest(aliForm({ currency: "USD" })))).rejects.toThrow();
    await expect(
      adapter.paymentNotice(aliRequest(aliForm() + "&total_amount=12.00")),
    ).rejects.toThrow();
    expect(denied).not.toHaveBeenCalled();
  });
  it("checks exact signed Alipay gateway bytes (not reserialized JSON)", () => {
    const raw = '{ "code": "10000", "out_trade_no": "fixture" }';
    const signature = sign("RSA-SHA256", Buffer.from(raw), platform.privateKey).toString("base64");
    const body = `{"alipay_trade_query_response":${raw},"sign":"${signature}"}`;
    expect(verifyAlipayResponse(ali, "alipay.trade.query", body)).toMatchObject({ code: "10000" });
    expect(() =>
      verifyAlipayResponse(ali, "alipay.trade.query", body.replace("fixture", "other")),
    ).toThrow();
    expect(() =>
      verifyAlipayResponse(
        ali,
        "alipay.trade.query",
        body.replace('"sign"', '"sign":"duplicate","sign"'),
      ),
    ).toThrow();
  });
});

import { createCipheriv, generateKeyPair, randomBytes, sign, type KeyObject } from "node:crypto";
import { alipayAdapter, alipayCanonical } from "./alipay";
import { wechatAdapter } from "./wechat";
import type { AlipayConfig, WechatPayConfig } from "./config";
import {
  fromMinor,
  newMerchantReference,
  requirePayment,
  shanghaiTimestamp,
  type PaymentAdapter,
  type PaymentProvider,
} from "./protocol";
import { verifyPaymentNotification } from "./notification";

type KeyPair = { publicKey: KeyObject; privateKey: KeyObject };
function generate() {
  return new Promise<KeyPair>((resolve, reject) =>
    generateKeyPair("rsa", { modulusLength: 2048 }, (error, publicKey, privateKey) =>
      error ? reject(error) : resolve({ publicKey, privateKey }),
    ),
  );
}
// Ephemeral process-local keys, never written to disk, config, network or DB.
let syntheticKeys: Promise<{ platform: KeyPair; merchant: KeyPair; apiKey: Buffer }> | undefined;
function keys() {
  return (syntheticKeys ??= Promise.all([generate(), generate()])
    .then(([platform, merchant]) => ({ platform, merchant, apiKey: randomBytes(32) }))
    .catch((error) => {
      syntheticKeys = undefined;
      throw error;
    }));
}
const origin = "http://localhost";
const noNetwork = async (): Promise<Response> => {
  throw new Error("Simulation transport is offline");
};

/** Construct a provider-shaped synthetic callback for the existing production
 * verifier. This is internal-only; neither a real merchant nor platform key is
 * used. The caller cannot supply the signed payload or signing configuration. */
export async function createSyntheticPaymentCallback(
  provider: PaymentProvider,
  merchantTradeNo: string,
  amountMinor: number,
  paidAt: Date,
): Promise<{ adapter: PaymentAdapter; request: Request; syntheticTransaction: string }> {
  requirePayment(merchantTradeNo.startsWith("SIMULATED-"), "payment_verification_failed");
  const { platform, merchant, apiKey } = await keys();
  const syntheticTransaction = "SIMULATED-" + newMerchantReference();
  if (provider === "wechat_pay") {
    const config: WechatPayConfig = {
      provider,
      origin,
      appId: "wxsimulated00001",
      merchantId: "1000000000",
      merchantSerial: "0011223344556677",
      platformSerial: "1122334455667788",
      signingKey: merchant.privateKey,
      platformKey: platform.publicKey,
      apiV3Key: apiKey,
    };
    const data = {
      appid: config.appId,
      mchid: config.merchantId,
      trade_type: "NATIVE",
      out_trade_no: merchantTradeNo,
      trade_state: "SUCCESS",
      transaction_id: syntheticTransaction,
      amount: { total: amountMinor, currency: "CNY" },
      success_time: paidAt.toISOString(),
    };
    // WeChat v3 encrypted resource: 12-byte nonce, authenticated associated data,
    // ciphertext appended with the AES-GCM tag, then RSA-SHA256 signed envelope.
    const resourceNonce = randomBytes(6).toString("hex"),
      associatedData = "synthetic-transaction";
    const cipher = createCipheriv("aes-256-gcm", apiKey, resourceNonce);
    cipher.setAAD(Buffer.from(associatedData));
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify(data)),
      cipher.final(),
      cipher.getAuthTag(),
    ]).toString("base64");
    const raw = JSON.stringify({
      id: "SIMULATED-" + newMerchantReference(),
      resource_type: "encrypt-resource",
      event_type: "TRANSACTION.SUCCESS",
      resource: {
        algorithm: "AEAD_AES_256_GCM",
        nonce: resourceNonce,
        associated_data: associatedData,
        ciphertext: encrypted,
      },
    });
    const timestamp = String(Math.floor(Date.now() / 1000)),
      nonce = newMerchantReference();
    const signature = sign(
      "RSA-SHA256",
      Buffer.from(`${timestamp}\n${nonce}\n${raw}\n`),
      platform.privateKey,
    ).toString("base64");
    return {
      adapter: wechatAdapter(config, noNetwork),
      syntheticTransaction,
      request: new Request(origin + "/api/notify/wechat", {
        method: "POST",
        body: raw,
        headers: {
          "Content-Type": "application/json",
          "Wechatpay-Timestamp": timestamp,
          "Wechatpay-Nonce": nonce,
          "Wechatpay-Serial": config.platformSerial,
          "Wechatpay-Signature": signature,
        },
      }),
    };
  }
  requirePayment(provider === "alipay");
  const config: AlipayConfig = {
    provider,
    origin,
    appId: "1000000000000001",
    sellerId: "1000000000000002",
    signingKey: merchant.privateKey,
    platformKey: platform.publicKey,
  };
  const params = {
    app_id: config.appId,
    seller_id: config.sellerId,
    notify_id: "SIMULATED-" + newMerchantReference(),
    out_trade_no: merchantTradeNo,
    trade_no: syntheticTransaction,
    trade_status: "TRADE_SUCCESS",
    total_amount: fromMinor(amountMinor),
    gmt_payment: shanghaiTimestamp(paidAt),
    sign_type: "RSA2",
  };
  const signature = sign(
    "RSA-SHA256",
    Buffer.from(alipayCanonical(params, true)),
    platform.privateKey,
  ).toString("base64");
  return {
    adapter: alipayAdapter(config, noNetwork),
    syntheticTransaction,
    request: new Request(origin + "/api/notify/alipay", {
      method: "POST",
      body: new URLSearchParams({ ...params, sign: signature }),
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
    }),
  };
}

/** Same verification entry point as the real HTTP callback, but synthetic
 * trust is isolated in the adapter; results may only enter simulated ledger. */
export async function dispatchSyntheticPaymentCallback(
  provider: PaymentProvider,
  reference: string,
  amountMinor: number,
  paidAt: Date,
) {
  const callback = await createSyntheticPaymentCallback(provider, reference, amountMinor, paidAt);
  const notice = await verifyPaymentNotification(callback.adapter, callback.request);
  const result = notice.result;
  requirePayment(
    notice.notificationId.startsWith("SIMULATED-") &&
      result.status === "paid" &&
      result.merchantTradeNo === reference &&
      result.transactionId === callback.syntheticTransaction &&
      result.amountMinor === amountMinor &&
      result.currency === "CNY",
    "payment_verification_failed",
  );
  return result.paidAt;
}

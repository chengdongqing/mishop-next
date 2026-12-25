import { createPrivateKey, createPublicKey, type KeyObject } from "node:crypto";
import type { PaymentProvider } from "./protocol";

type Env = Record<string, string | undefined>;
export type WechatPayConfig = {
  provider: "wechat_pay";
  origin: string;
  appId: string;
  merchantId: string;
  merchantSerial: string;
  signingKey: KeyObject;
  platformSerial: string;
  platformKey: KeyObject;
  apiV3Key: Uint8Array;
};
export type AlipayConfig = {
  provider: "alipay";
  origin: string;
  appId: string;
  sellerId: string;
  signingKey: KeyObject;
  platformKey: KeyObject;
};
export type ProviderConfig = WechatPayConfig | AlipayConfig;

function privateKey(value: string | undefined) {
  if (!value) return null;
  try {
    const key = createPrivateKey(value.replaceAll("\\n", "\n"));
    return key.asymmetricKeyType === "rsa" && (key.asymmetricKeyDetails?.modulusLength ?? 0) >= 2048
      ? key
      : null;
  } catch {
    return null;
  }
}
function publicKey(value: string | undefined) {
  if (!value) return null;
  try {
    const key = createPublicKey(value.replaceAll("\\n", "\n"));
    return key.asymmetricKeyType === "rsa" && (key.asymmetricKeyDetails?.modulusLength ?? 0) >= 2048
      ? key
      : null;
  } catch {
    return null;
  }
}
/** Fixed merchant-controlled HTTPS public origin; never derived from Host/header. */
function publicOrigin(value: string | undefined) {
  try {
    const url = new URL(value ?? "");
    if (
      url.protocol !== "https:" ||
      url.origin !== value ||
      url.port ||
      url.username ||
      url.password ||
      !url.hostname.includes(".") ||
      /^\d|\.(?:local|localhost|test|internal)$/.test(url.hostname) ||
      url.hostname === "localhost"
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}
function matches(value: string | undefined, pattern: RegExp): value is string {
  return !!value && pattern.test(value);
}
export function paymentConfig(provider: "wechat_pay", env?: Env): WechatPayConfig | null;
export function paymentConfig(provider: "alipay", env?: Env): AlipayConfig | null;
export function paymentConfig(provider: PaymentProvider, env?: Env): ProviderConfig | null;
export function paymentConfig(
  provider: PaymentProvider,
  env: Env = process.env,
): ProviderConfig | null {
  if (env.MISHOP_PAYMENT_ENABLED !== "true" || env.MISHOP_PAYMENT_SCHEMA_READY !== "true")
    return null;
  const origin = publicOrigin(env.MISHOP_PAYMENT_PUBLIC_ORIGIN);
  if (!origin) return null;
  if (provider === "wechat_pay" && env.MISHOP_WECHAT_PAY_ENABLED === "true") {
    const appId = env.WECHAT_PAY_APP_ID,
      merchantId = env.WECHAT_PAY_MCH_ID,
      merchantSerial = env.WECHAT_PAY_MERCHANT_SERIAL,
      platformSerial = env.WECHAT_PAY_PLATFORM_SERIAL;
    const signingKey = privateKey(env.WECHAT_PAY_PRIVATE_KEY);
    const platformKey = publicKey(env.WECHAT_PAY_PLATFORM_PUBLIC_KEY);
    const apiV3Key = Buffer.from(env.WECHAT_PAY_API_V3_KEY ?? "", "utf8");
    if (
      !matches(appId, /^wx[A-Za-z0-9]{8,30}$/) ||
      !matches(merchantId, /^\d{6,32}$/) ||
      !matches(merchantSerial, /^[A-Fa-f0-9]{16,64}$/) ||
      !matches(platformSerial, /^(?:[A-Fa-f0-9]{16,64}|PUB_KEY_ID_[A-Za-z0-9_-]{8,100})$/) ||
      !signingKey ||
      !platformKey ||
      apiV3Key.byteLength !== 32
    )
      return null;
    // Do not allow the merchant's signing private key to serve as platform trust.
    if (
      createPublicKey(signingKey)
        .export({ format: "der", type: "spki" })
        .equals(platformKey.export({ format: "der", type: "spki" }) as Buffer)
    )
      return null;
    return {
      provider,
      origin,
      appId,
      merchantId,
      merchantSerial,
      signingKey,
      platformSerial,
      platformKey,
      apiV3Key,
    };
  }
  if (provider === "alipay" && env.MISHOP_ALIPAY_ENABLED === "true") {
    const appId = env.ALIPAY_APP_ID,
      sellerId = env.ALIPAY_SELLER_ID;
    const signingKey = privateKey(env.ALIPAY_APP_PRIVATE_KEY),
      platformKey = publicKey(env.ALIPAY_PUBLIC_KEY);
    if (
      !matches(appId, /^\d{8,32}$/) ||
      !matches(sellerId, /^\d{8,32}$/) ||
      !signingKey ||
      !platformKey
    )
      return null;
    if (
      createPublicKey(signingKey)
        .export({ format: "der", type: "spki" })
        .equals(platformKey.export({ format: "der", type: "spki" }) as Buffer)
    )
      return null;
    return { provider, origin, appId, sellerId, signingKey, platformKey };
  }
  return null;
}

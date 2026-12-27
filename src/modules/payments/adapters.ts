import { paymentConfig } from "./config";
import { alipayAdapter } from "./alipay";
import { wechatAdapter } from "./wechat";
import {
  type PaymentAdapter,
  type PaymentProvider,
  type PaymentTransport,
  PaymentError,
} from "./protocol";

export function configuredPaymentAdapter(
  provider: PaymentProvider,
  transport?: PaymentTransport,
): PaymentAdapter {
  const config = paymentConfig(provider);
  if (!config) throw new PaymentError("payment_unavailable", 503);
  return config.provider === "wechat_pay"
    ? wechatAdapter(config, transport)
    : alipayAdapter(config, transport);
}
export function availablePaymentProviders(): PaymentProvider[] {
  return (["wechat_pay", "alipay"] as const).filter((provider) => !!paymentConfig(provider));
}

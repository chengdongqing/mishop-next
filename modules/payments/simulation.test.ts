import { expect, it } from "vite-plus/test";
import { localPaymentSimulationEnabled } from "./simulation";
const env = {
  NODE_ENV: "development",
  MISHOP_PAYMENT_SIMULATION_ENABLED: "true",
  DATABASE_URL: "mysql://fixture:unused@127.0.0.1:3306/mishop",
} as const;
it("strict development-only local gate", () => {
  expect(localPaymentSimulationEnabled(env)).toBe(true);
  for (const extra of [
    { NODE_ENV: "production" },
    { MISHOP_PAYMENT_SIMULATION_ENABLED: "false" },
    { DATABASE_URL: "mysql://fixture:unused@remote.example.com/mishop" },
    { DATABASE_URL: "mysql://fixture:unused@127.0.0.1/other" },
    { MISHOP_PAYMENT_ENABLED: "true" },
    { MISHOP_WECHAT_PAY_ENABLED: "true" },
    { MISHOP_ALIPAY_ENABLED: "true" },
  ] as const)
    expect(localPaymentSimulationEnabled({ ...env, ...extra })).toBe(false);
});
it("automated gate requires opt-in and non-default disposable port", () => {
  const test = {
    ...env,
    NODE_ENV: "test" as const,
    MISHOP_PAYMENT_SIMULATION_TEST: "1",
    DATABASE_URL: "mysql://fixture:unused@127.0.0.1:33333/mishop_test",
  };
  expect(localPaymentSimulationEnabled(test)).toBe(true);
  expect(localPaymentSimulationEnabled({ ...test, MISHOP_PAYMENT_SIMULATION_TEST: "0" })).toBe(
    false,
  );
  expect(localPaymentSimulationEnabled({ ...test, DATABASE_URL: env.DATABASE_URL })).toBe(false);
});

import {
  createSyntheticPaymentCallback,
  dispatchSyntheticPaymentCallback,
} from "./simulation-callback";
import { verifyPaymentNotification } from "./notification";
it.each(["wechat_pay", "alipay"] as const)(
  "%s simulation passes actual adapter callback verification and rejects tampering",
  async (provider) => {
    const reference = "SIMULATED-000001",
      amount = 725,
      paidAt = new Date();
    const fixture = await createSyntheticPaymentCallback(provider, reference, amount, paidAt);
    const raw = await fixture.request.clone().text();
    expect(
      (await verifyPaymentNotification(fixture.adapter, fixture.request)).result,
    ).toMatchObject({
      status: "paid",
      merchantTradeNo: reference,
      amountMinor: amount,
      currency: "CNY",
    });
    const tampered =
      provider === "wechat_pay"
        ? raw.replace("TRANSACTION.SUCCESS", "TRANSACTION.CLOSED")
        : raw.replace("total_amount=7.25", "total_amount=8.25");
    expect(tampered).not.toBe(raw);
    await expect(
      verifyPaymentNotification(
        fixture.adapter,
        new Request("http://localhost", {
          method: "POST",
          headers: fixture.request.headers,
          body: tampered,
        }),
      ),
    ).rejects.toThrow();
    expect(
      await dispatchSyntheticPaymentCallback(provider, reference, amount, paidAt),
    ).toBeInstanceOf(Date);
  },
);

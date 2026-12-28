import { expect, it, vi } from "vite-plus/test";
vi.mock("server-only", () => ({}));
import { nativeCheckoutTestConfig } from "./checkout-mode";
const safe = {
  NODE_ENV: "development",
  MISHOP_NATIVE_CHECKOUT_TEST: "1",
  DATABASE_URL: "mysql://fixture:synthetic@127.0.0.1:53123/mishop_test",
  MISHOP_NATIVE_CHECKOUT_PROFILE_FILE: "/tmp/mishop-native-fixture/profile.json",
  MISHOP_NATIVE_TEST_ORIGIN: "http://127.0.0.1:53124",
  MISHOP_NATIVE_TEST_RENDER_SECRET: "a".repeat(32),
};
it("allows explicit isolated smoke only, denies user dev DB and deployment", () => {
  expect(nativeCheckoutTestConfig(safe)).toMatchObject({ origin: safe.MISHOP_NATIVE_TEST_ORIGIN });
  for (const change of [
    { NODE_ENV: "production" },
    { MISHOP_NATIVE_CHECKOUT_TEST: undefined },
    { DATABASE_URL: "mysql://root@127.0.0.1:3306/mishop" },
    { DATABASE_URL: "mysql://fixture@remote.invalid:53123/mishop_test" },
    { MISHOP_NATIVE_CHECKOUT_PROFILE_FILE: "/Users/lu/profile.json" },
    { MISHOP_NATIVE_TEST_ORIGIN: "https://example.com" },
    { AUTH_SECRET: safe.MISHOP_NATIVE_TEST_RENDER_SECRET },
  ])
    expect(nativeCheckoutTestConfig({ ...safe, ...change })).toBeNull();
});

import { nativeCheckoutConfig, nativeCheckoutRequestAllowed } from "./checkout-mode";
const local = {
  NODE_ENV: "development",
  DATABASE_URL: "mysql://fixture:synthetic@localhost:3306/mishop",
  MISHOP_NATIVE_CHECKOUT_LOCAL: "1",
  MISHOP_PAYMENT_SIMULATION_ENABLED: "true",
};
it("explicit loopback checkout works in next dev and next start without real payment", () => {
  expect(nativeCheckoutConfig(local)).toEqual({ mode: "local_development" });
  expect(nativeCheckoutConfig({ ...local, NODE_ENV: "production" })).toEqual({
    mode: "local_development",
  });
  for (const change of [
    { NODE_ENV: "test" },
    { VERCEL: "1" },
    { MISHOP_NATIVE_CHECKOUT_LOCAL: "0" },
    { MISHOP_PAYMENT_SIMULATION_ENABLED: "false" },
    { MISHOP_PAYMENT_ENABLED: "true" },
    { MISHOP_WECHAT_PAY_ENABLED: "true" },
    { MISHOP_ALIPAY_ENABLED: "true" },
    { MISHOP_NATIVE_CHECKOUT_TEST: "1" },
    { DATABASE_URL: "mysql://fixture@remote.invalid/mishop" },
    { DATABASE_URL: "mysql://fixture@localhost/other" },
  ])
    for (const NODE_ENV of ["development", "production"])
      expect(nativeCheckoutConfig({ ...local, NODE_ENV, ...change })).toBeNull();
  expect(nativeCheckoutConfig(safe)?.mode).toBe("isolated_fixture");
});
it("local native mutations require exact loopback origin and authenticated action host", () => {
  const config = nativeCheckoutConfig(local);
  expect(
    nativeCheckoutRequestAllowed(
      config,
      new Headers({
        host: "localhost:3000",
        origin: "http://localhost:3000",
        "sec-fetch-site": "same-origin",
      }),
    ),
  ).toBe(true);
  for (const headers of [
    { host: "localhost:3000" },
    { host: "localhost:3000", origin: "http://localhost:4000" },
    { host: "lan.test:3000", origin: "http://lan.test:3000" },
    { host: "localhost:3000", origin: "http://localhost:3000", "sec-fetch-site": "cross-site" },
  ])
    expect(
      nativeCheckoutRequestAllowed(config, new Headers(headers as Record<string, string>)),
    ).toBe(false);
});

it("opens real manual checkout only on the configured HTTPS origin, without opening simulation", () => {
  const env = {
    NODE_ENV: "production",
    AUTH_URL: "https://shop.example.invalid",
    MISHOP_NATIVE_CHECKOUT_ENABLED: "true",
    MISHOP_PAYMENT_ENABLED: "true",
  };
  const config = nativeCheckoutConfig(env);
  expect(config).toEqual({ mode: "manual", origin: env.AUTH_URL });
  expect(nativeCheckoutTestConfig(env)).toBeNull();
  expect(nativeCheckoutConfig({ ...env, MISHOP_PAYMENT_SIMULATION_ENABLED: "true" })).toBeNull();
  expect(nativeCheckoutConfig({ ...env, MISHOP_NATIVE_CHECKOUT_ENABLED: "false" })).toBeNull();
  expect(nativeCheckoutConfig({ ...env, AUTH_URL: "http://shop.example.invalid" })).toBeNull();
  const same = { host: "shop.example.invalid", origin: env.AUTH_URL };
  expect(nativeCheckoutRequestAllowed(config, new Headers(same))).toBe(true);
  for (const request of [
    { host: "shop.example.invalid" },
    { ...same, origin: "https://other.example.invalid" },
    { ...same, host: "other.example.invalid", "x-forwarded-host": "shop.example.invalid" },
    { ...same, "sec-fetch-site": "cross-site" },
  ]) {
    expect(
      nativeCheckoutRequestAllowed(config, new Headers(request as Record<string, string>)),
    ).toBe(false);
  }
});

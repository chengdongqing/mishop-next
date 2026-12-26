import { expect, it, vi } from "vite-plus/test";
vi.mock("server-only", () => ({}));
import { nativeCheckoutTestConfig } from "./checkout-readiness";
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

import { nativeCheckoutConfig, nativeCheckoutRequestAllowed } from "./checkout-readiness";
const local = {
  NODE_ENV: "development",
  DATABASE_URL: "mysql://fixture:synthetic@localhost:3306/mishop",
  MISHOP_NATIVE_CHECKOUT_LOCAL: "1",
  MISHOP_PAYMENT_SIMULATION_ENABLED: "true",
};
it("local mode allows explicit development+simulation only, never real provider or production", () => {
  expect(nativeCheckoutConfig(local)).toEqual({ mode: "local_development" });
  for (const change of [
    { NODE_ENV: "production" },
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
    expect(nativeCheckoutConfig({ ...local, ...change })).toBeNull();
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

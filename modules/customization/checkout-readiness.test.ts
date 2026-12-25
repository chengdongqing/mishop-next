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

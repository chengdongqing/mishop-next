import { expect, it, vi } from "vite-plus/test";
import { nativeCheckoutUiMode } from "./checkout-ui-readiness";
import { readNativeCheckoutStatus } from "@/services/native-checkout-status";
const mocks = vi.hoisted(() => ({ config: vi.fn(), host: "localhost:3000", actual: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => ({ get: (key: string) => (key === "host" ? mocks.host : null) }),
}));
vi.mock("./checkout-readiness", () => ({ nativeCheckoutConfig: mocks.config }));
vi.mock("./native-checkout-selection", () => ({ nativeCheckoutReady: mocks.actual }));
it("exposes simulation UI only on authorized local host and actual-ready SKU", async () => {
  mocks.config.mockReturnValue({ mode: "local_development" });
  mocks.actual.mockResolvedValue(true);
  expect(await nativeCheckoutUiMode()).toBe("local_development");
  expect(await readNativeCheckoutStatus(5, 8)).toBe(true);
  expect(mocks.actual).toHaveBeenCalledWith(5, 8);
  mocks.actual.mockResolvedValue(false);
  expect(await readNativeCheckoutStatus(5, 8)).toBe(false);
  mocks.actual.mockClear();
  mocks.host = "example.com";
  expect(await nativeCheckoutUiMode()).toBeNull();
  expect(await readNativeCheckoutStatus(5, 8)).toBe(false);
  expect(mocks.actual).not.toHaveBeenCalled();
  mocks.host = "localhost:3000";
  mocks.config.mockReturnValue(null);
  expect(await readNativeCheckoutStatus(5, 8)).toBe(false);
  expect(mocks.actual).not.toHaveBeenCalled();
});

import { expect, it, vi } from "vite-plus/test";
import { nativeCheckoutUiMode } from "./checkout-ui-mode";
import { readNativePurchase } from "@/services/customization-purchase";
const mocks = vi.hoisted(() => ({ config: vi.fn(), host: "localhost:3000", actual: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => ({ get: (key: string) => (key === "host" ? mocks.host : null) }),
}));
vi.mock("./checkout-mode", () => ({ nativeCheckoutConfig: mocks.config }));
vi.mock("./customization-checkout", () => ({ nativeCheckoutBlockReason: mocks.actual }));
vi.mock("./published-preview-access", () => ({ validatePreviewSku: vi.fn() }));
vi.mock("./published-customization", () => ({
  nativeCustomizationOffer: vi.fn(async () => ({
    required: true,
    available: true,
    kind: "native",
    data: { revision: 2 },
  })),
}));
it("exposes simulation UI only on authorized local host and actual-ready SKU", async () => {
  mocks.config.mockReturnValue({ mode: "local_development" });
  mocks.actual.mockResolvedValue(null);
  expect(await nativeCheckoutUiMode()).toBe("local_development");
  expect((await readNativePurchase(5, 8))?.checkout).toBe(true);
  expect(mocks.actual).toHaveBeenCalledWith(5, 8);
  mocks.actual.mockResolvedValue("checkout_off");
  expect((await readNativePurchase(5, 8))?.checkout).toBe(false);
  mocks.actual.mockClear();
  mocks.host = "example.com";
  expect(await nativeCheckoutUiMode()).toBeNull();
  expect((await readNativePurchase(5, 8))?.checkout).toBe(false);
  expect(mocks.actual).not.toHaveBeenCalled();
  mocks.host = "localhost:3000";
  mocks.config.mockReturnValue(null);
  expect((await readNativePurchase(5, 8))?.checkout).toBe(false);
  expect(mocks.actual).not.toHaveBeenCalled();
});

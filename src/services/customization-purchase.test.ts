import { beforeEach, expect, it, vi } from "vite-plus/test";
import { readNativePurchase } from "./customization-purchase";
import { validatePreviewSku } from "@/modules/customization/published-preview-access";
import { nativeCustomizationOffer } from "@/modules/customization/published-customization";
import { nativeCheckoutUiMode } from "@/modules/customization/checkout-ui-mode";
import { nativeCheckoutBlockReason } from "@/modules/customization/customization-checkout";
vi.mock("@/modules/customization/published-preview-access", () => ({
  validatePreviewSku: vi.fn(),
}));
vi.mock("@/modules/customization/published-customization", () => ({
  nativeCustomizationOffer: vi.fn(),
}));
vi.mock("@/modules/customization/checkout-ui-mode", () => ({ nativeCheckoutUiMode: vi.fn() }));
vi.mock("@/modules/customization/customization-checkout", () => ({
  nativeCheckoutBlockReason: vi.fn(),
}));
beforeEach(() => vi.resetAllMocks());
it("rejects invalid product and SKU before loading any design", async () => {
  expect(await readNativePurchase(1, 0)).toBeNull();
  expect(validatePreviewSku).not.toHaveBeenCalled();
  vi.mocked(validatePreviewSku).mockRejectedValueOnce(new Error("SKU not owned"));
  expect(await readNativePurchase(1, 9)).toBeNull();
  expect(nativeCustomizationOffer).not.toHaveBeenCalled();
});
it("loads only the selected published SKU and keeps checkout gated", async () => {
  const offer = {
    kind: "native",
    required: true,
    available: true,
    data: { revision: 2 },
  } as Awaited<ReturnType<typeof nativeCustomizationOffer>>;
  vi.mocked(nativeCustomizationOffer).mockResolvedValue(offer);
  vi.mocked(nativeCheckoutUiMode).mockResolvedValue(null);
  expect(await readNativePurchase(1, 2)).toEqual({
    offer,
    checkout: false,
    checkoutReason: "checkout_off",
  });
  expect(validatePreviewSku).toHaveBeenCalledExactlyOnceWith(1, 2);
  expect(nativeCustomizationOffer).toHaveBeenCalledExactlyOnceWith(1, 2);
  expect(nativeCheckoutBlockReason).not.toHaveBeenCalled();
  vi.mocked(nativeCheckoutUiMode).mockResolvedValue("local_development");
  vi.mocked(nativeCheckoutBlockReason).mockResolvedValue(null);
  expect(await readNativePurchase(1, 2)).toEqual({ offer, checkout: true });
  vi.mocked(nativeCustomizationOffer).mockResolvedValue({ required: true, available: false });
  expect(await readNativePurchase(1, 3)).toBeNull();
});

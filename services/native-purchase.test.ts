import { beforeEach, expect, it, vi } from "vite-plus/test";
import { readNativePurchase } from "./native-purchase";
import { validatePreviewSku } from "@/modules/customization/native-preview-public";
import { nativeCustomizationOffer } from "@/modules/customization/public-product";
import { nativeCheckoutUiMode } from "@/modules/customization/checkout-ui-readiness";
import { nativeCheckoutReady } from "@/modules/customization/native-checkout-selection";
vi.mock("@/modules/customization/native-preview-public", () => ({ validatePreviewSku: vi.fn() }));
vi.mock("@/modules/customization/public-product", () => ({ nativeCustomizationOffer: vi.fn() }));
vi.mock("@/modules/customization/checkout-ui-readiness", () => ({ nativeCheckoutUiMode: vi.fn() }));
vi.mock("@/modules/customization/native-checkout-selection", () => ({
  nativeCheckoutReady: vi.fn(),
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
  expect(await readNativePurchase(1, 2)).toEqual({ offer, checkout: false });
  expect(validatePreviewSku).toHaveBeenCalledExactlyOnceWith(1, 2);
  expect(nativeCustomizationOffer).toHaveBeenCalledExactlyOnceWith(1, 2);
  expect(nativeCheckoutReady).not.toHaveBeenCalled();
  vi.mocked(nativeCheckoutUiMode).mockResolvedValue("local_development");
  vi.mocked(nativeCheckoutReady).mockResolvedValue(true);
  expect(await readNativePurchase(1, 2)).toEqual({ offer, checkout: true });
  vi.mocked(nativeCustomizationOffer).mockResolvedValue({ required: true, available: false });
  expect(await readNativePurchase(1, 3)).toBeNull();
});

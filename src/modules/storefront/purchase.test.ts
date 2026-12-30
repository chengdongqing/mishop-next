import { expect, it, vi } from "vite-plus/test";
import { readStorefrontPurchase } from "./purchase";

const calls = vi.hoisted(() => ({
  details: vi.fn(),
  launch: vi.fn(),
  flash: vi.fn(),
  native: vi.fn(),
}));
vi.mock("@/modules/products/read", () => ({ findProductDetails: calls.details }));
vi.mock("@/modules/product-launch/read", () => ({ readProductLaunch: calls.launch }));
vi.mock("@/modules/customization/published-customization", () => ({
  nativeCustomizationStatus: calls.native,
}));
vi.mock("@/infrastructure/database", () => ({ getDatabase: () => ({}) }));
vi.mock("@/modules/flash-sale/read", () => ({ readFlashOffers: calls.flash }));
vi.mock("@/modules/flash-sale/public-cache", () => ({
  coalescedFlashOffers: (_: string, load: () => unknown) => load(),
}));

it("gates live terms on publication and starts mobile flash before launch resolves", async () => {
  expect(await readStorefrontPurchase(0)).toBeNull();
  expect(calls.details).not.toHaveBeenCalled();
  expect(await readStorefrontPurchase(3, { includeFlash: true })).toBeNull();
  expect(calls.launch).not.toHaveBeenCalled();
  expect(calls.flash).not.toHaveBeenCalled();
  const product = { id: 3, skus: [{ price: "1.00" }] };
  calls.details.mockResolvedValue(product);
  calls.native.mockResolvedValue({ required: true, available: true });
  calls.launch.mockResolvedValue(null);
  const web = await readStorefrontPurchase(3, { locale: "en" });
  expect(calls.details).toHaveBeenLastCalledWith("3", "en");
  expect(web).toEqual({ product, nativeAvailable: true, nativeRequired: true, launch: null });
  expect(calls.flash).not.toHaveBeenCalled();
  const pending = Promise.withResolvers<null>();
  calls.launch.mockReturnValueOnce(pending.promise);
  calls.flash.mockResolvedValue([]);
  const mobile = readStorefrontPurchase(3, { includeFlash: true });
  await vi.waitFor(() => expect(calls.flash).toHaveBeenCalledWith({}, { productId: 3 }, "zh-CN"));
  pending.resolve(null);
  expect(await mobile).toEqual({ ...web, flashOffers: [] });
});

import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { CartProduct } from "@/types/product";
import type { CustomizationSnapshot } from "@/types/customization";
import { approveCartCustomization } from "./checkout-policy";
import { requiresNativeCustomization } from "@/modules/customization/public-product";
import { nativeCheckoutTestConfig } from "@/modules/customization/checkout-readiness";
import { revalidateNativeCheckoutSnapshot } from "@/modules/customization/native-checkout-selection";

vi.mock("@/modules/customization/public-product", () => ({
  requiresNativeCustomization: vi.fn(async () => false),
}));
vi.mock("@/modules/customization/checkout-readiness", () => ({
  nativeCheckoutTestConfig: vi.fn(() => null),
}));
vi.mock("@/modules/customization/native-checkout-selection", () => ({
  revalidateNativeCheckoutSnapshot: vi.fn(async () => true),
}));
const normal: CartProduct = {
  id: 1,
  skuId: 3,
  productId: 2,
  productName: "Cup",
  skuName: "Blue",
  fullName: "Cup Blue",
  pictureUrl: "/cup.png",
  quantity: 1,
  price: "10.00",
  checked: true,
};
const snapshot: CustomizationSnapshot = {
  version: 1,
  campaignId: 5,
  podProductId: 6,
  designRevision: "fixture-v1",
  selections: { name: "Ada" },
  display: [{ label: "Name", value: "Ada" }],
  production: { kind: "mishop.native-checkout", layers: [{ text: "Ada" }] },
};
const personalized: CartProduct = {
  ...normal,
  id: 2,
  lineKey: "a".repeat(64),
  customization: snapshot,
};
beforeEach(() => {
  vi.mocked(nativeCheckoutTestConfig).mockReturnValue(null);
  vi.mocked(requiresNativeCustomization).mockResolvedValue(false);
  vi.mocked(revalidateNativeCheckoutSnapshot).mockResolvedValue(true);
  vi.clearAllMocks();
});
describe("内置定制结算边界", () => {
  it.each(["disabled", "uninstalled", "preview"])(
    "%s 不允许旧定制行进入新订单，保留原快照和普通商品结算",
    async () => {
      const before = JSON.stringify(personalized);
      await expect(approveCartCustomization([normal, personalized])).rejects.toThrow("暂未开放");
      expect(revalidateNativeCheckoutSnapshot).not.toHaveBeenCalled();
      expect(JSON.stringify(personalized)).toBe(before);
      expect(await approveCartCustomization([normal])).toEqual(new Map());
    },
  );
  it("仅可信启用状态 + 当前绑定校验才能通过定制结算", async () => {
    vi.mocked(nativeCheckoutTestConfig).mockReturnValue({
      profileFile: "fixture",
      origin: "http://127.0.0.1:1234",
      renderSecret: "synthetic",
    });
    vi.mocked(revalidateNativeCheckoutSnapshot).mockResolvedValue(false);
    await expect(approveCartCustomization([personalized])).rejects.toThrow("重新设计");
    vi.mocked(revalidateNativeCheckoutSnapshot).mockResolvedValue(true);
    expect((await approveCartCustomization([normal, personalized])).has(personalized.id!)).toBe(
      true,
    );
    expect(revalidateNativeCheckoutSnapshot).toHaveBeenCalledWith({
      productId: personalized.productId,
      skuId: personalized.skuId,
      lineKey: personalized.lineKey,
      snapshot,
    });
  });
  it("旧插件历史快照即使测试结算启用也不得通过", async () => {
    vi.mocked(nativeCheckoutTestConfig).mockReturnValue({
      profileFile: "fixture",
      origin: "http://127.0.0.1:1234",
      renderSecret: "synthetic",
    });
    const legacy = {
      ...personalized,
      customization: { ...snapshot, production: { kind: "old-plugin" } },
    };
    await expect(approveCartCustomization([legacy])).rejects.toThrow("暂未开放");
    expect(revalidateNativeCheckoutSnapshot).not.toHaveBeenCalled();
  });
  it("普通绑定需要定制时，不允许绕过设计直接下单", async () => {
    vi.mocked(requiresNativeCustomization).mockResolvedValue(true);
    await expect(approveCartCustomization([normal])).rejects.toThrow("需要先完成个性化设计");
  });
});

import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { CartProduct } from "@/types/product";
import type { CustomizationSnapshot } from "@/types/customization";
import { approveCartCustomization } from "./checkout-policy";
import { requiresNativeCustomization } from "@/modules/customization/published-customization";
import { nativeCheckoutConfig } from "@/modules/customization/checkout-mode";
import { revalidateNativeCheckoutSnapshotDetailed } from "@/modules/customization/customization-checkout";

vi.mock("@/modules/customization/published-customization", () => ({
  requiresNativeCustomization: vi.fn(async () => false),
}));
vi.mock("@/modules/customization/checkout-mode", () => ({
  nativeCheckoutConfig: vi.fn(() => null),
}));
vi.mock("@/modules/customization/customization-checkout", () => ({
  revalidateNativeCheckoutSnapshotDetailed: vi.fn(async () => ({ ok: true })),
  nativeCheckoutErrorMessages: {
    version: "个性化设计版本已更新，请刷新重试",
    print_resolution: "设计图片分辨率不足，无法满足印刷尺寸，请调整图片或联系商家",
  },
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
  vi.mocked(nativeCheckoutConfig).mockReturnValue(null);
  vi.mocked(requiresNativeCustomization).mockResolvedValue(false);
  vi.mocked(revalidateNativeCheckoutSnapshotDetailed).mockResolvedValue({ ok: true });
  vi.clearAllMocks();
});
describe("内置定制结算边界", () => {
  it.each(["disabled", "uninstalled", "preview"])(
    "%s 不允许旧定制行进入新订单，保留原快照和普通商品结算",
    async () => {
      const before = JSON.stringify(personalized);
      await expect(approveCartCustomization([normal, personalized])).rejects.toThrow("暂未开放");
      expect(revalidateNativeCheckoutSnapshotDetailed).not.toHaveBeenCalled();
      expect(JSON.stringify(personalized)).toBe(before);
      expect(await approveCartCustomization([normal])).toEqual(new Map());
    },
  );
  it("仅可信启用状态 + 当前绑定校验才能通过定制结算", async () => {
    vi.mocked(nativeCheckoutConfig).mockReturnValue({
      mode: "isolated_fixture",
      profileFile: "fixture",
      origin: "http://127.0.0.1:1234",
      renderSecret: "synthetic",
    });
    vi.mocked(revalidateNativeCheckoutSnapshotDetailed).mockResolvedValue({
      ok: false,
      reason: "version",
    });
    await expect(approveCartCustomization([personalized])).rejects.toThrow("版本已更新");
    vi.mocked(revalidateNativeCheckoutSnapshotDetailed).mockResolvedValue({ ok: true });
    expect((await approveCartCustomization([normal, personalized])).has(personalized.id!)).toBe(
      true,
    );
    expect(revalidateNativeCheckoutSnapshotDetailed).toHaveBeenCalledWith({
      productId: personalized.productId,
      skuId: personalized.skuId,
      lineKey: personalized.lineKey,
      snapshot,
    });
  });
  it("旧插件历史快照即使测试结算启用也不得通过", async () => {
    vi.mocked(nativeCheckoutConfig).mockReturnValue({
      mode: "isolated_fixture",
      profileFile: "fixture",
      origin: "http://127.0.0.1:1234",
      renderSecret: "synthetic",
    });
    const legacy = {
      ...personalized,
      customization: { ...snapshot, production: { kind: "old-plugin" } },
    };
    await expect(approveCartCustomization([legacy])).rejects.toThrow("暂未开放");
    expect(revalidateNativeCheckoutSnapshotDetailed).not.toHaveBeenCalled();
  });
  it("普通绑定需要定制时，不允许绕过设计直接下单", async () => {
    vi.mocked(requiresNativeCustomization).mockResolvedValue(true);
    await expect(approveCartCustomization([normal])).rejects.toThrow("需要先完成个性化设计");
  });
});

import { beforeEach, expect, it, vi } from "vite-plus/test";
import {
  addCustomizedToCart,
  addNativeCustomizedToCart,
  findCartItems,
  getCheckoutData,
  removeFromCart,
} from "@/services/cart";
import { nativeCheckoutConfig } from "@/modules/customization/checkout-mode";
import {
  resolveNativeCheckoutSnapshotDetailed,
  revalidateNativeCheckoutSnapshotDetailed,
} from "@/modules/customization/customization-checkout";
import { readCart, readCheckoutDetailed } from "./read";
import { calcOrderSummary } from "../orders/summary";
import { requiresNativeCustomization } from "@/modules/customization/published-customization";
import { cartCustomizationDisplayIssues } from "./customization-display";
import { deleteCartItems, writeCart } from "./write";
import type { CartProduct } from "@/types/product";
vi.mock("@/modules/customization/effect-preview-repository", () => ({
  admitEffectPreview: vi.fn(async () => true),
  effectPreviewUnavailable: "preview invalid",
  effectPreviewRateLimited: "preview rate",
  effectPreviewUrls: vi.fn(async () => new Map()),
  attachEffectPreview: (line: unknown) => line,
}));
const image = vi.hoisted(() => ({
  bytes: Buffer.from("image"),
  sha256: "fixture",
  width: 10,
  height: 10,
}));
vi.mock("@/modules/customization/effect-preview-image", () => ({
  readEffectPreviewForm: vi.fn(async (form: FormData | undefined) => {
    if (!form) throw Error("missing");
    return image;
  }),
}));
vi.mock("@/modules/auth/session", () => ({ requireUserId: vi.fn(async () => 7) }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn(() => ({})) }));
vi.mock("@/modules/analytics/behavior", () => ({ recordCartAddition: vi.fn(async () => {}) }));
vi.mock("@/modules/customization/published-customization", () => ({
  requiresNativeCustomization: vi.fn(async () => false),
}));
vi.mock("@/modules/customization/checkout-mode", () => ({
  nativeCheckoutConfig: vi.fn(() => null),
}));
vi.mock("@/modules/customization/customization-checkout", () => ({
  resolveNativeCheckoutSnapshotDetailed: vi.fn(async () => ({ ok: false, reason: "selection" })),
  nativeCheckoutErrorMessages: {
    version: "个性化设计版本已更新，请刷新重试",
    selection: "请核对必填项、文字长度或可选资源",
    print_resolution: "设计图片分辨率不足，无法满足印刷尺寸，请调整图片或联系商家",
  },
  revalidateNativeCheckoutSnapshotDetailed: vi.fn(async () => ({ ok: false, reason: "version" })),
}));
vi.mock("./customization-display", () => ({
  cartCustomizationDisplayIssues: vi.fn(
    async (_db, lines: CartProduct[]) =>
      new Map(
        lines
          .filter((line) => line.lineKey)
          .map((line) => [line, "个性化结算暂未开放，请取消选择或删除"]),
      ),
  ),
}));
vi.mock("./read", () => ({
  readCart: vi.fn(async () => []),
  readCheckout: vi.fn(async () => null),
  readCheckoutDetailed: vi.fn(),
}));
vi.mock("./write", () => ({
  writeCart: vi.fn(async () => {}),
  deleteCartItems: vi.fn(async () => {}),
  patchCart: vi.fn(),
  checkCart: vi.fn(),
}));
const ordinary: CartProduct = {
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
const custom: CartProduct = {
  ...ordinary,
  id: 2,
  lineKey: "a".repeat(64),
  customization: {
    version: 1,
    campaignId: 4,
    podProductId: 5,
    designRevision: "v1",
    selections: { name: "Ada" },
    display: [{ label: "Name", value: "Ada" }],
  },
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(nativeCheckoutConfig).mockReturnValue(null);
  vi.mocked(requiresNativeCustomization).mockResolvedValue(false);
  vi.mocked(cartCustomizationDisplayIssues).mockImplementation(
    async (_db, lines) =>
      new Map(
        lines
          .filter((line) => line.lineKey)
          .map((line) => [line, "个性化结算暂未开放，请取消选择或删除"]),
      ),
  );
});
it("纯预览入口不能写入定制购物车", async () => {
  const result = await addCustomizedToCart({
    productId: 2,
    skuId: 3,
    revision: "v1",
    selections: { name: "Ada" },
    quantity: 1,
  });
  expect(result.ok).toBe(false);
  expect(writeCart).not.toHaveBeenCalled();
});
it("既有定制购物车行显示阻止结算原因，但普通行不受影响，仍可单行删除", async () => {
  vi.mocked(readCart).mockResolvedValue([ordinary, custom]);
  const rows = await findCartItems();
  expect(rows[0].customizationIssue).toBeUndefined();
  expect(rows[1].customizationIssue).toContain("暂未开放");
  expect(rows[1].customization).toEqual(custom.customization);
  expect(deleteCartItems).not.toHaveBeenCalled();
  await removeFromCart(custom.id!);
  expect(deleteCartItems).toHaveBeenCalledWith(expect.anything(), 7, 2);
});
it("普通购物车读取不依赖历史定制配置", async () => {
  vi.mocked(readCart).mockResolvedValue([ordinary]);
  expect(await findCartItems()).toEqual([ordinary]);
});

const native = {
  ...custom,
  customization: {
    ...custom.customization!,
    production: { kind: "mishop.native-checkout", privatePlan: { synthetic: true } },
  },
};
const nativeRequest = {
  productId: 2,
  skuId: 3,
  revision: "a".repeat(64),
  selection: { designs: [] },
  quantity: 2,
};
it("native checkout default off and invalid/forged request cannot write cart", async () => {
  expect((await addNativeCustomizedToCart(nativeRequest)).ok).toBe(false);
  expect(resolveNativeCheckoutSnapshotDetailed).not.toHaveBeenCalled();
  vi.mocked(nativeCheckoutConfig).mockReturnValue({
    mode: "isolated_fixture",
    profileFile: "fixture",
    origin: "http://127.0.0.1:1234",
    renderSecret: "synthetic",
  });
  expect(
    (await addNativeCustomizedToCart({ ...nativeRequest, price: "0.01" } as typeof nativeRequest))
      .ok,
  ).toBe(false);
  expect(resolveNativeCheckoutSnapshotDetailed).not.toHaveBeenCalled();
  expect(writeCart).not.toHaveBeenCalled();
});
it("native add trusts only server line and host product/SKU, strips production for buyer", async () => {
  vi.mocked(nativeCheckoutConfig).mockReturnValue({
    mode: "isolated_fixture",
    profileFile: "fixture",
    origin: "http://127.0.0.1:1234",
    renderSecret: "synthetic",
  });
  vi.mocked(resolveNativeCheckoutSnapshotDetailed).mockResolvedValue({
    ok: true,
    line: {
      lineKey: native.lineKey!,
      snapshot: native.customization,
    },
  });
  expect((await addNativeCustomizedToCart(nativeRequest)).ok).toBe(false);
  expect(writeCart).not.toHaveBeenCalled();
  expect((await addNativeCustomizedToCart(nativeRequest, new FormData())).ok).toBe(true);
  expect(resolveNativeCheckoutSnapshotDetailed).toHaveBeenCalledWith({
    productId: 2,
    skuId: 3,
    revision: "a".repeat(64),
    selection: { designs: [] },
    userId: 7,
  });
  expect(writeCart).toHaveBeenCalledWith(
    expect.anything(),
    7,
    [
      {
        skuId: 3,
        quantity: 2,
        trustedProductId: 2,
        trustedCustomization: { lineKey: native.lineKey, snapshot: native.customization },
        trustedExpectedUnitPrice: undefined,
        trustedEffectPreview: image,
      },
    ],
    "add",
  );
  vi.mocked(readCart).mockResolvedValue([ordinary, native]);
  vi.mocked(cartCustomizationDisplayIssues).mockResolvedValue(new Map());
  const rows = await findCartItems();
  expect(cartCustomizationDisplayIssues).toHaveBeenCalledOnce();
  expect(revalidateNativeCheckoutSnapshotDetailed).not.toHaveBeenCalled();
  expect(rows[1].customizationIssue).toBeUndefined();
  expect(rows[1].customization?.production).toBeUndefined();
  expect(native.customization.production.privatePlan.synthetic).toBe(true);
  vi.mocked(cartCustomizationDisplayIssues).mockResolvedValue(
    new Map([[native, "个性化设计版本已更新，请刷新重试"]]),
  );
  expect((await findCartItems())[1].customizationIssue).toContain("版本已更新");
  expect(revalidateNativeCheckoutSnapshotDetailed).not.toHaveBeenCalled();
});

it("native add exposes safe printer quality reason without writing cart", async () => {
  vi.mocked(nativeCheckoutConfig).mockReturnValue({
    mode: "isolated_fixture",
    profileFile: "fixture",
    origin: "http://127.0.0.1:1234",
    renderSecret: "synthetic",
  });
  vi.mocked(resolveNativeCheckoutSnapshotDetailed).mockResolvedValue({
    ok: false,
    reason: "print_resolution",
  });
  expect(await addNativeCustomizedToCart(nativeRequest)).toEqual({
    ok: false,
    error: "设计图片分辨率不足，无法满足印刷尺寸，请调整图片或联系商家",
  });
  expect(writeCart).not.toHaveBeenCalled();
});

it("confirmation reads cheap cart metadata and previews but leaves native print preflight to submit", async () => {
  const items = [ordinary, native];
  vi.mocked(readCheckoutDetailed).mockResolvedValue({
    ok: true,
    data: { products: items, summary: calcOrderSummary(items) },
  });
  vi.mocked(cartCustomizationDisplayIssues).mockResolvedValue(new Map());
  const result = await getCheckoutData();
  expect(result.ok).toBe(true);
  if (!result.ok) throw Error("Expected checkout confirmation");
  expect(result.data.products[1].customization?.production).toBeUndefined();
  expect(cartCustomizationDisplayIssues).toHaveBeenCalledOnce();
  expect(cartCustomizationDisplayIssues).toHaveBeenCalledWith(expect.anything(), items);
  expect(requiresNativeCustomization).toHaveBeenCalledExactlyOnceWith(
    ordinary.productId,
    ordinary.skuId,
  );
  expect(revalidateNativeCheckoutSnapshotDetailed).not.toHaveBeenCalled();

  vi.mocked(cartCustomizationDisplayIssues).mockResolvedValue(
    new Map([[native, "个性化设计版本已更新，请刷新重试"]]),
  );
  const stale = await getCheckoutData();
  expect(stale).toMatchObject({
    ok: false,
    issues: [{ lineId: native.id, reason: "个性化设计版本已更新，请刷新重试" }],
  });
  expect(revalidateNativeCheckoutSnapshotDetailed).not.toHaveBeenCalled();
});
it("confirmation preserves cheap ordinary design requirement and live checkout errors", async () => {
  vi.mocked(readCheckoutDetailed).mockResolvedValue({
    ok: false,
    issues: [{ reason: "该规格暂时缺货" }],
  });
  expect(await getCheckoutData()).toEqual({ ok: false, issues: [{ reason: "该规格暂时缺货" }] });
  expect(cartCustomizationDisplayIssues).not.toHaveBeenCalled();
  vi.mocked(readCheckoutDetailed).mockResolvedValue({
    ok: true,
    data: { products: [ordinary], summary: calcOrderSummary([ordinary]) },
  });
  vi.mocked(cartCustomizationDisplayIssues).mockResolvedValue(new Map());
  vi.mocked(requiresNativeCustomization).mockResolvedValue(true);
  expect(await getCheckoutData()).toMatchObject({
    ok: false,
    issues: [{ lineId: ordinary.id, reason: "该商品需要先完成个性化设计" }],
  });
  expect(revalidateNativeCheckoutSnapshotDetailed).not.toHaveBeenCalled();
});

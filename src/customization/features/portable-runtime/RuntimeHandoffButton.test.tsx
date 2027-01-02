// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import {
  RuntimeHandoffButton,
  RuntimeHandoffContext,
  NativeCheckoutContext,
} from "./RuntimeHandoffButton";
import {
  InlineNativePurchaseContext,
  type InlineNativeQuote,
} from "@pod/features/native-product-preview/InlineNativePurchaseContext";

const mocks = vi.hoisted(() => ({
  notes: vi.fn(),
  validate: vi.fn(),
  quote: vi.fn(),
  checkout: vi.fn(),
  watched: {},
  locale: "zh-CN",
  artwork: { id: 7 },
  templates: { current: { 7: { tid: 8 } } },
  groups: { current: { 7: [] } },
}));
vi.mock("next-intl", () => ({ useLocale: () => mocks.locale }));
vi.mock("antd", () => ({
  Form: { useWatch: () => mocks.watched },
  Button: "button",
  Alert: "div",
}));
vi.mock("@pod/contexts/front/FrontContext", () => {
  const context = {
    form: { validateFields: mocks.validate },
    filteredArtworks: [mocks.artwork],
    templatesRef: mocks.templates,
    filteredGroupsRef: mocks.groups,
    skuId: null,
  };
  return { useFrontContext: () => context };
});
vi.mock("@pod/hooks/front/usePreviewJson", () => ({ createCustomizationForm: mocks.notes }));
vi.mock("@/services/customization-quote", () => ({
  quoteNativeCustomizationPrice: mocks.quote,
}));

const binding = { version: 1 as const, campaignId: 1, podProductId: 1, designRevision: "fixture" };
const result = (unitPrice: string) => ({
  ok: true,
  data: {
    baseUnit: "5.00",
    feePerUnit: "0.00",
    baseTotal: "5.00",
    feeTotal: "0.00",
    total: unitPrice,
    unitPrice,
  },
});
let host: HTMLDivElement, target: HTMLDivElement, root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  vi.clearAllMocks();
  mocks.locale = "zh-CN";
  mocks.notes.mockReturnValue([]);
  mocks.validate.mockResolvedValue(undefined);
  mocks.checkout.mockResolvedValue(undefined);
  mocks.quote.mockResolvedValue(result("5.00"));
  host = document.body.appendChild(document.createElement("div"));
  target = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  target.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
function Harness({
  canBuy = true,
  checkout = true,
  formReady = true,
}: {
  canBuy?: boolean;
  checkout?: boolean;
  formReady?: boolean;
}) {
  const [quote, onQuote] = useState<InlineNativeQuote | null>(null);
  return (
    <RuntimeHandoffContext.Provider value={binding}>
      <NativeCheckoutContext.Provider value={checkout ? mocks.checkout : null}>
        <InlineNativePurchaseContext.Provider
          value={{
            actionTarget: target,
            productId: 1,
            skuId: 9,
            revision: "fixture",
            quantity: 1,
            basePrice: "5.00",
            estimate: 0,
            quote,
            canBuy,
            onEstimate: () => {},
            onQuote,
          }}
        >
          <RuntimeHandoffButton formReady={formReady} />
        </InlineNativePurchaseContext.Provider>
      </NativeCheckoutContext.Provider>
    </RuntimeHandoffContext.Provider>
  );
}
const button = () => target.querySelector("button")!;
it("allows a valid ready purchase before a background quote resolves, and sends only the verified matching price", async () => {
  await act(async () => root.render(<Harness />));
  expect(button().disabled).toBe(false);
  await act(async () => button().click());
  expect(mocks.validate).toHaveBeenCalled();
  expect(mocks.quote).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ quantity: 1, productId: 1, skuId: 9 }),
  );
  expect(mocks.checkout).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ designs: [{ artworkId: 7, templateId: 8, answers: [] }] }),
    "5.00",
    expect.any(Function),
  );
});
it("focuses the required field without duplicate summary and still shows backend errors", async () => {
  const field = document.createElement("div");
  field.dataset.nativeFormField = "field";
  field.tabIndex = -1;
  const input = document.createElement("input");
  field.append(input);
  document.body.append(field);
  Object.defineProperty(field, "getClientRects", { value: () => [new DOMRect(0, 100, 100, 40)] });
  Object.defineProperty(input, "getClientRects", { value: () => [new DOMRect(0, 100, 100, 40)] });
  field.scrollIntoView = vi.fn();
  mocks.validate.mockRejectedValueOnce({ errorFields: [{ name: ["field"] }] });
  await act(async () => root.render(<Harness />));
  await act(async () => button().click());
  expect(target.querySelector("[role=alert]")).toBeNull();
  expect(document.activeElement).toBe(input);
  expect(field.scrollIntoView).toHaveBeenCalled();
  field.remove();
  expect(mocks.quote).not.toHaveBeenCalled();
  mocks.validate.mockRejectedValueOnce({ errorFields: [{ name: ["missing-field"] }] });
  await act(async () => button().click());
  expect(target.querySelector("[role=alert]")?.textContent).toContain("请完成必填项");
  expect(mocks.quote).not.toHaveBeenCalled();
  mocks.quote.mockResolvedValueOnce({ ok: false, error: "定制报价暂不可用，请重新选择" });
  await act(async () => button().click());
  expect(target.querySelector("[role=alert]")?.textContent).toContain("定制报价暂不可用");
  expect(mocks.checkout).not.toHaveBeenCalled();
});
it("requires a second explicit click after a changed authoritative quote", async () => {
  mocks.quote.mockResolvedValue(result("7.00"));
  await act(async () => root.render(<Harness />));
  await act(async () => button().click());
  expect(target.querySelector("[role=alert]")?.textContent).toContain("定制价格已更新");
  expect(mocks.checkout).not.toHaveBeenCalled();
  await act(async () => button().click());
  expect(mocks.checkout).toHaveBeenCalledExactlyOnceWith(
    expect.anything(),
    "7.00",
    expect.any(Function),
  );
});
it("still disables genuinely unavailable checkout and stock", async () => {
  await act(async () => root.render(<Harness canBuy={false} />));
  expect(button().disabled).toBe(true);
  await act(async () => root.render(<Harness checkout={false} />));
  expect(button().disabled).toBe(true);
  expect(mocks.checkout).not.toHaveBeenCalled();
});

it("shows the precise localized print rejection from the real checkout call, without leaking unknown errors", async () => {
  mocks.locale = "en";
  mocks.checkout.mockRejectedValueOnce(
    Error("设计图片分辨率不足，无法满足印刷尺寸，请调整图片或联系商家"),
  );
  await act(async () => root.render(<Harness />));
  await act(async () => button().click());
  expect(target.querySelector("[role=alert]")?.textContent).toContain(
    "resolution is too low for the print size",
  );
  mocks.checkout.mockRejectedValueOnce(Error("SQL private fixture /files/private.png"));
  await act(async () => button().click());
  expect(target.querySelector("[role=alert]")?.textContent).toBe(
    "Customization is temporarily unavailable. Try again later.",
  );
});

it("suppresses a synchronous duplicate purchase click while the first request is pending", async () => {
  await act(async () => root.render(<Harness />));
  await act(async () => {
    button().click();
    button().click();
  });
  expect(mocks.checkout).toHaveBeenCalledTimes(1);
});

it("does not show or quote a purchase action before the actual current personalization form is ready", async () => {
  await act(async () => root.render(<Harness formReady={false} />));
  expect(target.querySelector("[data-native-purchase-action-ready]")).toBeNull();
  expect(mocks.quote).not.toHaveBeenCalled();
  expect(mocks.checkout).not.toHaveBeenCalled();
  await act(async () => root.render(<Harness formReady />));
  expect(target.querySelector("[data-native-purchase-action-ready] button")).not.toBeNull();
});

it("quotes and submits only the upload identity and committed artwork placement", async () => {
  const uploadId = "ab".repeat(16),
    placement = { left: -13.125, top: 4, width: 300, height: 200, angle: -21.75 };
  mocks.notes.mockReturnValue([
    {
      layer_type: "image",
      layer_id: 3,
      write: {
        uploadId,
        placement,
        valueImageUrl: "data:image/png;base64,AA",
        original_img_url: "https://example.invalid",
      },
    },
  ]);
  await act(async () => root.render(<Harness />));
  await act(async () => button().click());
  const answer = { layerId: 3, layerType: "image", value: { uploadId, placement } };
  expect(mocks.quote.mock.calls[0][0].selection.designs[0].answers).toEqual([answer]);
  expect(mocks.checkout.mock.calls[0][0].designs[0].answers).toEqual([answer]);
});

import { renderToStaticMarkup as render } from "react-dom/server";
import { it, expect, vi } from "vite-plus/test";
import CheckoutAddresses from "./addresses";
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/services/shipping-address", () => ({}));
vi.mock("@/app/(shop)/(account-center)/user/addresses/form", () => ({ default: vi.fn() }));
const addresses = Array.from({ length: 5 }, (_, i) => ({
  id: i + 1,
  userId: 1,
  recipientName: "收件人" + (i + 1),
  recipientPhone: "13900000000",
  address: "一号",
  city: [],
}));
function markup(count: number, selected?: number) {
  return render(
    <CheckoutAddresses
      addresses={addresses.slice(0, count)}
      value={addresses.find((a) => a.id === selected) ?? null}
      onChange={() => {}}
    />,
  );
}
it("地址不足一行时直接显示新增按钮", () => {
  expect(markup(3)).toContain("添加新地址");
  expect(markup(3)).not.toContain("aria-expanded");
});
it("恰好四个地址时提供展开入口，收起状态不渲染第五张卡片", () => {
  const html = markup(4);
  expect(html).toContain('aria-expanded="false"');
  expect(html).toContain('aria-controls="checkout-addresses"');
  expect(html).toContain("显示更多地址或添加新地址");
  expect(html.match(/<li\b/g)).toHaveLength(4);
});
it("收起后仍能看到已选的第五个地址且只有一个选中状态", () => {
  const html = markup(5, 5);
  expect(html).toContain("收件人5");
  expect(html).not.toContain("收件人4");
  expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  expect(html.match(/<li\b/g)).toHaveLength(4);
});

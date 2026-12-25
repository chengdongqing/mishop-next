import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vite-plus/test";
import type { CustomizationSnapshot } from "@/types/customization";
import OrderCustomizationDetails from "./customization-details";

const snapshot: CustomizationSnapshot = {
  version: 1,
  campaignId: 11,
  podProductId: 12,
  designRevision: "saved-revision",
  selections: { name: "<script>测试</script>" },
  display: [
    { label: "姓名", value: "<script>测试</script>" },
    { label: "图案", value: "圆形" },
  ],
  production: { asset: "DO_NOT_RENDER_RAW_PROJECTION" },
};
it("普通订单不显示定制区，已定制订单读取持久快照并安全显示可读字段", () => {
  expect(renderToStaticMarkup(<OrderCustomizationDetails customization={null} lineKey="" />)).toBe(
    "",
  );
  const html = renderToStaticMarkup(
    <OrderCustomizationDetails customization={snapshot} lineKey={"a".repeat(64)} />,
  );
  expect(html).toContain("个性化定制");
  expect(html).toContain("姓名");
  expect(html).toContain("&lt;script&gt;测试&lt;/script&gt;");
  expect(html).toContain("圆形");
  expect(html).toContain("saved-revision");
  expect(html).not.toContain("DO_NOT_RENDER_RAW_PROJECTION");
  expect(html).not.toContain("<script>");
});
it("定制快照缺失或无效时不伪造定制明细", () => {
  expect(
    renderToStaticMarkup(
      <OrderCustomizationDetails customization={null} lineKey={"a".repeat(64)} />,
    ),
  ).toContain("定制记录不可用");
  expect(
    renderToStaticMarkup(<OrderCustomizationDetails customization={snapshot} lineKey="invalid" />),
  ).not.toContain("saved-revision");
});

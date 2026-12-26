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
  expect(html).toContain("定制信息");
  expect(html).toContain("姓名");
  expect(html).toContain("&lt;script&gt;测试&lt;/script&gt;");
  expect(html).toContain("圆形");
  expect(html).not.toContain("saved-revision");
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

it("only fulfillment-authorized staff receive independently validated, deduplicated original downloads", () => {
  const id = "a".repeat(32);
  const descriptor = {
    uploadId: id,
    productId: 11,
    skuId: 3,
    designRevision: "b".repeat(64),
    artworkId: 6,
    templateId: 7,
    layerId: 8,
    originalSha256: "c".repeat(64),
    printSha256: "d".repeat(64),
    width: 600,
    height: 900,
  };
  const saved = {
    ...snapshot,
    production: { uploads: [descriptor, descriptor, { ...descriptor, uploadId: "invalid" }] },
  };
  const props = { customization: saved, lineKey: "a".repeat(64), orderId: 9, locale: "en" };
  expect(renderToStaticMarkup(<OrderCustomizationDetails {...props} />)).not.toContain(id);
  const html = renderToStaticMarkup(<OrderCustomizationDetails {...props} canDownloadOriginals />);
  expect(html).toContain("Download buyer original 1");
  expect(html).not.toContain("Download buyer original 2");
  expect(html).toContain(`/api/admin/orders/9/buyer-uploads/${id}`);
  expect(html).not.toContain("invalid");
  expect(html).not.toContain(descriptor.originalSha256);
});

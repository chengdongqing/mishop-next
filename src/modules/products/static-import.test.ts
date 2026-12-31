import { expect, it } from "vite-plus/test";
import { parseStaticImport } from "./static-import";
it("导入身份只接受合法的官方数字商品 ID", () => {
  const draft = { name: "测试", categoryId: 3, source: "mi:1234" };
  expect(parseStaticImport(draft)).toMatchObject({ ok: true, data: { importSource: "mi:1234" } });
  for (const source of [
    "mi:0",
    "mi:-1",
    "mi:1234abc",
    "https://www.mi.com/shop/buy/detail?product_id=1",
    "mi:12345678901234567",
  ])
    expect(parseStaticImport({ ...draft, source }).ok).toBe(false);
});

it("审核时可使用后台已上传的图片，并且不导入来源库存或成本", () => {
  const result = parseStaticImport({
    source: "mi:22422",
    name: "测试商品",
    categoryId: 3,
    pictureUrl: "/files/valid-photo.webp",
    variants: [
      {
        name: "黑色",
        attributes: [{ name: "颜色", value: "黑色" }],
        price: "100",
        stocks: 99,
        costPrice: "50",
        pictureUrl: "/files/valid-photo.webp",
      },
    ],
  });
  expect(result.ok).toBe(true);
  if (result.ok) {
    expect(result.data.variants[0].stocks).toBe(0);
    expect(result.data.variants[0].costPrice).toBeUndefined();
  }
});
it("首次保存只使用审核填写的初始库存，外部预览忽略库存", () => {
  const input = (initialStock: number) => ({
    source: "mi:1234",
    categoryId: 1,
    name: "测试",
    variants: [
      { name: "黑色", attributes: [{ name: "颜色", value: "黑色" }], price: "99", initialStock },
    ],
  });
  for (const n of [0, 7])
    expect(parseStaticImport(input(n))).toMatchObject({
      ok: true,
      data: { variants: [{ stocks: n }] },
    });
  expect(parseStaticImport(input(7), true)).toMatchObject({
    ok: true,
    data: { variants: [{ stocks: 0 }] },
  });
  for (const n of [-1, 1.1, 2147483648]) expect(parseStaticImport(input(n)).ok).toBe(false);
});

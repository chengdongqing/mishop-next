import { afterEach, expect, it, vi } from "vite-plus/test";
import { readMiProductLink } from "./mi-product-link";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("只将合法购买页和接口链接的商品 ID 带入固定地址", async () => {
  const response = {
    code: 200,
    data: {
      product_info: { product_id: 25526, name: "测试商品" },
      goods_list: [
        { goods_info: { product_id: 25526, price: "199", img_url: "//i1.mifile.cn/a.png" } },
      ],
    },
  };
  const request = vi.fn(async () => Response.json(response));
  vi.stubGlobal("fetch", request);
  for (const url of [
    "https://www.mi.com/shop/buy/detail?product_id=25526&from=shop",
    "https://api2.order.mi.com/product/view?product_id=25526&version=1&t=10",
  ]) {
    expect(await readMiProductLink(url)).toMatchObject({ ok: true, data: { source: "mi:25526" } });
  }
  expect(request).toHaveBeenCalledTimes(2);
  for (const [url, options] of vi.mocked(fetch).mock.calls) {
    expect(url instanceof URL && url.href).toMatch(
      /^https:\/\/api2\.order\.mi\.com\/product\/view\?product_id=25526&version=2&t=\d{10}$/,
    );
    expect(options?.redirect).toBe("error");
  }
  expect((await readMiProductLink("https://www.mi.com/shop/buy/detail?product_id=123")).ok).toBe(
    false,
  );
});

it("拒绝其他站点、重复 ID 和非法 ID，且不发起请求", async () => {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  for (const link of [
    "https://www.mi.com.example.com/shop/buy/detail?product_id=1",
    "https://www.mi.com/shop/buy/detail?product_id=1&product_id=2",
    "https://www.mi.com/shop/buy/detail?product_id=0",
    "https://www.mi.com/shop/buy/detail?product_id=1x",
  ])
    expect((await readMiProductLink(link)).ok).toBe(false);
  expect(request).not.toHaveBeenCalled();
});

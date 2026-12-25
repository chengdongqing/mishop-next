import { expect, it } from "vite-plus/test";
import { parseMiProductResponse } from "./mi-product-response";
import { parseStaticImport } from "./static-import";

it("通过规格 ID 映射真实属性，排除不同 SPU 的套装和赠品", () => {
  const source = "mi:25526";
  const goods = {
    product_id: 25526,
    price: "7999",
    market_price: "7999",
    img_url: "//cdn.cnbj1.fds.api.mi-img.com/test.png",
    imgs: [],
    buy_limit: 2,
    prop_list: [
      { prop_cfg_id: 8, prop_value_id: 886 },
      { prop_cfg_id: 2, prop_value_id: 3 },
    ],
  };
  const fixture = {
    code: 200,
    data: {
      product_info: { product_id: 25526, name: "测试商品" },
      buy_option: [
        { name: "版本", prop_cfg_id: 8, list: [{ prop_value_id: 886, name: "12GB+512GB" }] },
        { name: "颜色", prop_cfg_id: 2, list: [{ prop_value_id: 3, name: "黑色" }] },
      ],
      goods_list: [
        { goods_info: goods },
        { goods_info: { ...goods, product_id: 25699, price: "11598" } },
        { goods_info: [{ goods_info: goods }] },
      ],
    },
  };
  const mapped = parseMiProductResponse(fixture);
  expect(mapped.ok).toBe(true);
  if (!mapped.ok) return;
  expect(mapped.data.source).toBe(source);
  const draft = parseStaticImport(mapped.data, true);
  expect(draft).toMatchObject({
    ok: true,
    data: {
      variants: [
        {
          name: "12GB+512GB 黑色",
          price: "7999.00",
          originalPrice: null,
          stocks: 0,
          pictureUrl: "https://cdn.cnbj1.fds.api.mi-img.com/test.png",
          attributes: [
            { name: "版本", value: "12GB+512GB" },
            { name: "颜色", value: "黑色" },
          ],
        },
      ],
    },
  });
  expect(parseMiProductResponse({ ...fixture, code: 406 }).ok).toBe(false);
});

it("17 个模拟规格的价格、图片和库存可完整导入", () => {
  const prices = ["6999", "7999", "8999", "9999", "10999"];
  const fixture = {
    code: 200,
    data: {
      product_info: { product_id: 25526, name: "测试商品" },
      buy_option: [
        {
          name: "规格",
          prop_cfg_id: 1,
          list: Array.from({ length: 17 }, (_, i) => ({
            prop_value_id: i + 1,
            name: "规格 " + (i + 1),
          })),
        },
      ],
      goods_list: Array.from({ length: 17 }, (_, i) => ({
        goods_info: {
          product_id: 25526,
          price: prices[i % prices.length],
          img_url: "//cdn.cnbj1.fds.api.mi-img.com/test.png",
          imgs: ["//cdn.cnbj1.fds.api.mi-img.com/test.png"],
          prop_list: [{ prop_cfg_id: 1, prop_value_id: i + 1 }],
        },
      })),
    },
  };
  const response = parseMiProductResponse(fixture);
  expect(response.ok).toBe(true);
  if (!response.ok) return;
  const draft = parseStaticImport(response.data, true);
  expect(draft.ok).toBe(true);
  if (!draft.ok) return;
  expect(draft.data.variants).toHaveLength(17);
  expect(
    [...new Set(draft.data.variants.map((v) => v.price))].sort((a, b) => Number(a) - Number(b)),
  ).toEqual(["6999.00", "7999.00", "8999.00", "9999.00", "10999.00"]);
  expect(
    draft.data.variants.every((v) => v.stocks === 0 && !!v.pictureUrl && !!v.gallery?.length),
  ).toBe(true);
  expect(draft.data.importSource).toBe("mi:25526");
});

it("单SKU空调无buy_option可导入完整套装、真实售价与独立静态详情", () => {
  const main =
    "https://cdn.cnbj0.fds.api.mi-img.com/b2c-shopapi-pms/5C40F0FD163611818CB6389AE94FE147.png";
  const details = [
    "462c7cc558c6517b0d00a28158f5f350.jpg",
    "4d2293262b0bd7a7fce6d027e61ac4b3.jpg",
    "01f7278392de4ceb059614b7b2beedd4.jpg",
    "99940e0e6759385392ff0e35c11760cf.jpg",
    "9e14e633333e57c738202224a9d2122a.jpg",
    "21ed680369c0d1359a58a4b0ccd37d0a.jpg",
    "078acfcd3ecb242965372991cf243a81.jpg",
    "a4f95a4ff09af879793e8c1fd0f42bf7.jpg",
    "e978adb9b84d23ac3db8a15b7b4c84ec.jpg",
    "018242f9da90028195a078eb0882cf1f.jpg",
    "e8792011d0aab06f156998fef5499c86.jpg",
    "282a8d22efc744876760b3a4dc7d0827.jpg",
    "1883095340a19846e0f44389a440a8fe.png",
    "5527b2cf5b3662cfe8540407cc02990b.jpg",
    "016e7e8a36bc8b3b868e2492b1a567ba.png",
    "047332fadefd57c7e2571055c87e71e8.png",
    "76996a41b63ba58dde6287d6752711c1.png",
    "http://i8.mifile.cn/b2c-mimall-media/1a84b2b629512205bf528aae91361efb.jpg",
    "43e2954feb6d1b108438481f1d5b0bd3.png",
  ];
  const tab = (name: string, files: string[]) => ({
    name,
    show_type: "config",
    view_type: "desc_tabs_view",
    tab_content: files.map((file) => ({
      view_type: "plain_view",
      plain_view: {
        img: file.startsWith("http")
          ? file
          : "https://cdn.cnbj1.fds.api.mi-img.com/mi-mall/" + file,
      },
    })),
  });
  const gallery = [
    "https://cdn.cnbj1.fds.api.mi-img.com/nr-pub/202612231100_cddc167858307e967a2147d056d344e9.png",
    "https://cdn.cnbj1.fds.api.mi-img.com/mi-mall/8a9d9f79b4f36fd005d58ee471fc02e1.jpg",
  ];
  const fixture = {
    code: 200,
    data: {
      product_info: {
        product_id: 13143,
        name: "巨省电 1.5匹新一级能效 小米空调",
        product_desc: "强劲制冷 | 高效节能 | 智能互联",
        is_batched: true,
      },
      goods_list: [
        {
          goods_info: {
            product_id: 13143,
            goods_id: 1204700007,
            price: "2199",
            market_price: "2499",
            buy_limit: 1,
            img_url: main,
            imgs: [main],
            class_parameters: { list: [{ name: "匹数", value: "1.5匹" }] },
            gallery_v3: gallery.map((img_url) => ({ type: "img", img_url })),
          },
        },
      ],
      batch_info: [{ goods_info: [{ product_id: 13139, price: "1489" }] }],
      extend_info: {
        desc_tabs_view: [
          tab("商品详情", details),
          tab("规格参数", [
            "cc43efbbe5b01cd5380d5a2312bb86ec.jpg",
            "bd66292b5bd2b20d321495fed2dafa39.jpg",
            "2a266bccbf566e6724791379e7b52c27.jpg",
          ]),
          tab("安装费用", ["8e16e066d4fb91b499ac91ab974fd3ce.jpg"]),
        ],
      },
    },
  };
  const mapped = parseMiProductResponse(fixture);
  expect(mapped.ok).toBe(true);
  if (!mapped.ok) return;
  expect(mapped.data.source).toBe("mi:13143");
  expect(mapped.data.variants).toEqual([
    expect.objectContaining({
      price: "2199",
      originalPrice: "2499",
      attributes: [{ name: "匹数", value: "1.5匹" }],
      gallery,
    }),
  ]);
  expect(mapped.data.staticDetails?.map((t) => [t.name, t.children.length])).toEqual([
    ["商品详情", 19],
    ["规格参数", 3],
    ["安装费用", 1],
  ]);
  const parsed = parseStaticImport(mapped.data, true);
  expect(parsed.ok).toBe(true);
  if (parsed.ok)
    expect(parsed.data.variants[0]).toMatchObject({
      stocks: 0,
      price: "2199.00",
      originalPrice: "2499.00",
    });
});

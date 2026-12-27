import { Result } from "@/lib/result";

type Obj = Record<string, unknown>;
const object = (value: unknown): Obj =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Obj) : {};
const rows = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const id = (value: unknown) =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? String(value)
    : /^\d+$/.test(str(value))
      ? str(value)
      : "";
function picture(value: unknown) {
  const raw = str(value);
  const url = raw.startsWith("//") ? "https:" + raw : raw.replace(/^http:\/\//i, "https://");
  return /^https:\/\/(?:[a-z0-9-]+\.)*(?:mi\.com|mi-img\.com|mifile\.cn)\//i.test(url) &&
    url.length <= 200
    ? url
    : "";
}
export function parseMiProductResponse(input: unknown) {
  const root = object(input);
  const data = object(root.data);
  const product = object(data.product_info);
  const productId = id(product.product_id),
    name = str(product.name);
  const canonical = `mi:${productId}`;
  if (root.code !== 200 || !/^mi:[1-9]\d{0,15}$/.test(canonical) || !name)
    return Result.fail("商品响应没有有效的小米产品资料");
  const axes = rows(data.buy_option)
    .map((option) => {
      const axis = object(option);
      return {
        key: id(axis.prop_cfg_id),
        name: str(axis.name),
        values: new Map(
          rows(axis.list).map((v) => [id(object(v).prop_value_id), str(object(v).name)]),
        ),
      };
    })
    .filter((axis) => axis.key && axis.name && axis.values.size);
  const primaryGoods = rows(data.goods_list)
    .map((item) => object(object(item).goods_info))
    .filter((goods) => id(goods.product_id) === productId);
  const variants = [];
  const seen = new Set<string>();
  for (const goods of primaryGoods) {
    const props = new Map(
      rows(goods.prop_list).map((p) => [id(object(p).prop_cfg_id), id(object(p).prop_value_id)]),
    );
    let attributes = axes.map((axis) => ({
      name: axis.name,
      value: axis.values.get(props.get(axis.key) ?? "") ?? "",
    }));
    // A product with precisely one saleable goods record may not have buy_option at all.
    if (!axes.length && primaryGoods.length === 1) {
      const parameter = rows(object(goods.class_parameters).list)
        .map(object)
        .find(
          (p) =>
            ["型号", "匹数", "规格"].includes(str(p.name)) &&
            str(p.value) &&
            str(p.value).length <= 32,
        );
      attributes = parameter
        ? [{ name: str(parameter.name), value: str(parameter.value) }]
        : [{ name: "规格", value: "默认规格" }];
    }
    const price = str(goods.price),
      marketPrice = str(goods.market_price);
    if (
      !attributes.length ||
      attributes.some((a) => !a.value) ||
      !/^\d{1,8}(?:\.\d{1,2})?$/.test(price) ||
      Number(price) <= 0
    )
      return Result.fail("存在未能核对规格或价格的商品条目，请检查来源数据");
    const key = JSON.stringify(attributes);
    if (seen.has(key)) return Result.fail("来源含重复的销售规格组合");
    seen.add(key);
    const richGallery = rows(goods.gallery_v3)
      .map(object)
      .filter((entry) => entry.type === "img")
      .map((entry) => picture(entry.img_url))
      .filter(Boolean);
    const gallery = [
      ...new Set(richGallery.length ? richGallery : rows(goods.imgs).map(picture).filter(Boolean)),
    ].slice(0, 30);
    const pictureUrl = picture(goods.img_url) || gallery[0] || "";
    variants.push({
      name: attributes.map((a) => a.value).join(" "),
      attributes,
      price,
      originalPrice:
        /^\d{1,8}(?:\.\d{1,2})?$/.test(marketPrice) && Number(marketPrice) > Number(price)
          ? marketPrice
          : null,
      limits:
        typeof goods.buy_limit === "number" &&
        Number.isSafeInteger(goods.buy_limit) &&
        goods.buy_limit > 0
          ? goods.buy_limit
          : null,
      pictureUrl,
      gallery,
    });
  }
  if (!variants.length) return Result.fail("来源没有可导入的同商品规格");
  // Only explicit static image blocks become static detail tabs. Never execute dynamic views or follow links.
  const staticDetails = rows(object(data.extend_info).desc_tabs_view)
    .map(object)
    .filter((tab) => tab.show_type === "config" && tab.view_type === "desc_tabs_view")
    .map((tab) => ({
      name: str(tab.name).slice(0, 50),
      children: [
        ...new Set(
          rows(tab.tab_content)
            .map(object)
            .filter((entry) => entry.view_type === "plain_view")
            .map((entry) => picture(object(entry.plain_view).img))
            .filter(Boolean),
        ),
      ].slice(0, 100),
    }))
    .filter((tab) => tab.name && tab.children.length)
    .slice(0, 20);
  return Result.ok({
    source: canonical,
    name,
    description: str(product.product_desc) || null,
    pictureUrl: variants[0].pictureUrl,
    categoryId: 0,
    staticDetails: staticDetails.length ? staticDetails : null,
    variants,
  });
}

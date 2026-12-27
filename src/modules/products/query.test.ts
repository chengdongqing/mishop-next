import { expect, it } from "vite-plus/test";
import { productQuery } from "./query";
it("商品查询与筛选栏使用相同的首值和子分类", () => {
  expect(
    productQuery({
      categoryId: "2",
      subCategoryId: ["3", "4"],
      q: ["电视", "手机"],
      onlyAvailable: "1",
      orderBy: "price_desc",
      page: "2",
    }).request,
  ).toEqual({
    categoryId: 3,
    keyword: "电视",
    onlyAvailable: true,
    orderBy: "price_desc",
    page: 2,
    size: 20,
  });
});
it.each(["0", "1.5", "NaN", "-1", "9007199254740991", "1e3"])("页码 %s 不传给 SQL", (page) => {
  expect(
    productQuery({ page, orderBy: "invalid", onlyAvailable: "-1", categoryId: "-1" }).request,
  ).toMatchObject({ categoryId: undefined, orderBy: undefined, onlyAvailable: false, page: 1 });
});

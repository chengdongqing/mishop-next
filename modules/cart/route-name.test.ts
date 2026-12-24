import { expect, it } from "vite-plus/test";
import { decodeCartProductName } from "./route-name";

it("成功页名称解码保留中文、空格、加号和百分号", () => {
  for (const name of [
    "小米空调 12GB+512GB",
    "Xiaomi 18 Pro Max 16GB+1TB 透明版",
    "100% 优惠",
    "编号 %20",
  ])
    expect(decodeCartProductName(encodeURIComponent(name))).toBe(name);
  expect(decodeCartProductName("非法%E5%ZZ")).toBe("非法%E5%ZZ");
});

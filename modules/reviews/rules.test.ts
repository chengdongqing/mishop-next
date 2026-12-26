import { expect, it } from "vite-plus/test";
import { orderReviewInput, productReviewInput, reviewAuthor } from "./rules";

it("评价表单不能指定身份、订单或商品", () => {
  const data = { rating: 5, isAnonymous: true, userId: 7, orderId: 12, productId: 10 };
  expect(productReviewInput.parse(data)).toEqual({ rating: 5, isAnonymous: true });
  expect(
    orderReviewInput.parse({ ...data, speedRating: 5, packagingRating: 4, serviceRating: 3 }),
  ).toEqual({ isAnonymous: true, speedRating: 5, packagingRating: 4, serviceRating: 3 });
});
it("商品评价不能把任意外部或私有链接作为晒单照片提交", () => {
  expect(
    productReviewInput.parse({
      rating: 5,
      isAnonymous: false,
      photoUrls: ["https://example.invalid/private", "/files/not-owned.webp"],
    }),
  ).toEqual({ rating: 5, isAnonymous: false });
});
it.each([0, 1.5, 6, NaN])("拒绝无效评分 %s", (rating) => {
  expect(productReviewInput.safeParse({ rating, isAnonymous: false }).success).toBe(false);
});
it("匿名评价不返回用户信息", () => {
  expect(
    reviewAuthor(true, { id: 5, name: "真实姓名", phone: "13900000000", avatarUrl: "/me.png" }),
  ).toEqual({ id: 0, name: "匿名用户", avatarUrl: "/avatar.webp", phone: "" });
});

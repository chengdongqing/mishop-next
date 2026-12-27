import { expect, it } from "vite-plus/test";
import { searchThumbnails } from "./discovery";

it("搜索结果每个颜色最多一张，地址去重，最多四张", () => {
  const sku = (color: string, pictureUrl: string) => ({
    pictureUrl,
    attributes: [{ name: "颜色", value: color }],
  });
  const result = searchThumbnails(
    [
      sku("黑色", "https://example.com/black.png"),
      sku("黑色", "https://example.com/black-other.png"),
      sku("白色", "https://example.com/white.png?f=webp"),
      sku("星河蓝", "https://example.com/white.png"),
      sku("蓝色", "https://example.com/blue.png"),
      sku("粉色", "https://example.com/pink.png"),
      sku("透明版", "https://example.com/transparent.png"),
    ],
    "fallback",
  );
  expect(result).toEqual([
    "https://example.com/black.png",
    "https://example.com/white.png?f=webp",
    "https://example.com/blue.png",
    "https://example.com/pink.png",
  ]);
  expect(
    searchThumbnails([{ pictureUrl: "a" }, { pictureUrl: "a" }, { pictureUrl: "b" }], "fallback"),
  ).toEqual(["a", "b"]);
  expect(searchThumbnails([], "fallback")).toEqual(["fallback"]);
});

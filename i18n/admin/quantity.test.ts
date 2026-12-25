import { describe, expect, it } from "vite-plus/test";
import { formatQuantity } from "./quantity";

describe("localized quantities", () => {
  it("uses locale-aware counts and singular/plural", () => {
    expect(formatQuantity("en", 58, "item")).toBe("58 items");
    expect(formatQuantity("en", 1, "item")).toBe("1 item");
    expect(formatQuantity("en", 1, "person")).toBe("1 person");
    expect(formatQuantity("zh-CN", 58, "item")).toBe("58件");
    expect(formatQuantity("zh-TW", 1, "order")).toBe("1筆");
    expect(formatQuantity("ar", 3, "item")).toBe(new Intl.NumberFormat("ar").format(3) + " عناصر");
    expect(formatQuantity("ar", 58, "item")).toBe(
      new Intl.NumberFormat("ar").format(58) + " عنصرًا",
    );
  });
});

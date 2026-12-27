import { expect, it } from "vite-plus/test";
import { createPaginationMeta, maskEmail } from "./utils";

it("defaults invalid or overflowing pagination and caps query size", () => {
  expect(createPaginationMeta({}, 51)).toEqual({ page: 1, size: 10, offset: 0, pages: 6 });
  for (const invalid of [0, -1, 1.5, NaN, Infinity]) {
    expect(createPaginationMeta({ page: invalid, size: invalid }, 51)).toEqual({
      page: 1,
      size: 10,
      offset: 0,
      pages: 6,
    });
  }
  expect(createPaginationMeta({ page: Number.MAX_SAFE_INTEGER, size: 100 }, 501)).toEqual({
    page: 1,
    size: 100,
    offset: 0,
    pages: 6,
  });
  expect(createPaginationMeta({ page: 2, size: 10000 }, 501)).toEqual({
    page: 2,
    size: 100,
    offset: 100,
    pages: 6,
  });
  expect(createPaginationMeta({ page: 2, size: 20 }, 0)).toEqual({
    page: 2,
    size: 20,
    offset: 20,
    pages: 0,
  });
});

it("does not disclose a short email local part or malformed stored address", () => {
  expect(maskEmail("ab@example.test")).toBe("****@example.test");
  expect(maskEmail("abcd@example.test")).toBe("****@example.test");
  expect(maskEmail("abcdef@example.test")).toBe("ab****ef@example.test");
  expect(maskEmail("invalid")).toBe("****");
});

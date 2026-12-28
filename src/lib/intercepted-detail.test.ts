import { expect, it } from "vite-plus/test";
import { normalizeInterceptedId } from "./intercepted-detail";

it.each([
  ["215", "215"],
  ["(.)215", "215"],
  ["(.)".repeat(36) + "25", "25"],
  ["(.)".repeat(330) + "207", "207"],
  ["(.)(..)(...)215", "215"],
  ["(.)".repeat(330) + "invalid", "(.)".repeat(330) + "invalid"],
  ["(..)215", "215"],
  ["(..)(..)215", "215"],
  ["(...)215", "215"],
  ["(.)abc", "(.)abc"],
  ["(.)0", "(.)0"],
  ["(.)-3", "(.)-3"],
  ["(.) (.)215", "(.) (.)215"],
  ["(.)215/1", "(.)215/1"],
  ["(.)215?unsafe", "(.)215?unsafe"],
  ["(.)0215", "(.)0215"],
  ["(.)", "(.)"],
])("normalizes only a known interception marker on a positive integer (%s)", (id, expected) => {
  expect(normalizeInterceptedId(id)).toBe(expected);
});

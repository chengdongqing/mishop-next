import { expect, it } from "vite-plus/test";
import {
  isDynamicPageId,
  parseDynamicPageId,
  dynamicDraftInput,
  MAX_DYNAMIC_PAGE_ID,
} from "./contracts";
const payload = {
  name: "New",
  source: "<p>Hi</p>",
  format: "html",
  tailwind: false,
  customCss: "",
};
it("strict positive signed int routes and server IDs; new drafts never have a client ID", () => {
  for (const bad of [
    "0",
    "-1",
    "01",
    "1e3",
    "+2",
    "2.0",
    " 1",
    "2147483648",
    "99240eaa-4938-4f62-9261-69fc06359314",
    0,
    -1,
    NaN,
    2.1,
    2147483648,
    null,
    undefined,
  ]) {
    expect(parseDynamicPageId(bad)).toBeUndefined();
    expect(isDynamicPageId(bad)).toBe(false);
  }
  expect(parseDynamicPageId("1")).toBe(1);
  expect(parseDynamicPageId(String(MAX_DYNAMIC_PAGE_ID))).toBe(MAX_DYNAMIC_PAGE_ID);
  expect(parseDynamicPageId(9)).toBe(9);
  expect(isDynamicPageId("9")).toBe(false);
  expect(dynamicDraftInput.safeParse(payload).success).toBe(true);
  expect(dynamicDraftInput.safeParse({ ...payload, id: 2 }).success).toBe(false);
  expect(dynamicDraftInput.safeParse({ ...payload, revision: 1 }).success).toBe(false);
  expect(dynamicDraftInput.safeParse({ ...payload, id: 2, revision: 1 }).success).toBe(true);
  expect(dynamicDraftInput.safeParse({ ...payload, id: "2", revision: 1 }).success).toBe(false);
});

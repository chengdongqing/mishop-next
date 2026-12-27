import { it, expect } from "vite-plus/test";
import { expiryPageSize, nextExpiryCursor } from "./expiry-sweep";
it("cycles through later expired orders even when the first 100 remain blocked", () => {
  const pending = Array.from({ length: 205 }, (_, i) => ({ id: i + 1 }));
  let cursor = 0;
  const visited: number[] = [];
  for (let i = 0; i < 3; i++) {
    const page = pending.filter((row) => row.id > cursor).slice(0, expiryPageSize);
    visited.push(...page.map((row) => row.id));
    cursor = nextExpiryCursor(page, cursor);
  }
  expect(visited).toEqual(pending.map((row) => row.id));
  expect(cursor).toBe(0);
});
it("wraps on an empty page after exact-limit tail", () => {
  const first = Array.from({ length: expiryPageSize }, (_, i) => ({ id: i + 1 }));
  expect(nextExpiryCursor(first, 0)).toBe(expiryPageSize);
  expect(nextExpiryCursor([], expiryPageSize)).toBe(0);
});

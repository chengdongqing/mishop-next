import { it, expect } from "vite-plus/test";
import { accountChange } from "./schemas";
it.each([
  ["phoneNumber", "13900000000", true],
  ["email", "test@example.com", true],
  ["email", "13900000000", false],
  ["phoneNumber", "test@example.com", false],
  ["unexpected", "test@example.com", false],
  [null, null, false],
])("账号换绑按渠道校验 %s %s", (type, account, valid) => {
  expect(accountChange.safeParse({ type, account }).success).toBe(valid);
});

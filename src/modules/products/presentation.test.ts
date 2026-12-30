import { it, expect } from "vite-plus/test";
import { isRegisteredTemplate, dynamicTemplateId, dynamicTemplateKey } from "./presentation";
it("仅识别配置且注册的动态模板，其他模式用静态详情", () => {
  expect(isRegisteredTemplate("dynamic", "dynamic:314")).toBe(true);
  expect(isRegisteredTemplate("static", "dynamic:314")).toBe(false);
  expect(isRegisteredTemplate("dynamic", "../../arbitrary")).toBe(false);
  expect(isRegisteredTemplate("dynamic", null)).toBe(false);
});

it("only accepts canonical positive integer resource IDs and keeps old UUIDs invalid", () => {
  expect(dynamicTemplateId("dynamic:2147483647")).toBe(2147483647);
  expect(dynamicTemplateKey(314)).toBe("dynamic:314");
  for (const input of [
    "dynamic:0",
    "dynamic:-1",
    "dynamic:01",
    "dynamic:1.5",
    "dynamic:1e2",
    "dynamic:2147483648",
    "dynamic:99240eaa-4938-4f62-9261-69fc06359314",
    " dynamic:1",
    "dynamic:1 ",
    "dynamic:1\n",
  ]) {
    expect(dynamicTemplateId(input)).toBeUndefined();
  }
  expect(() => dynamicTemplateKey(0)).toThrow();
});

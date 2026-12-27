import { it, expect } from "vite-plus/test";
import { isRegisteredTemplate } from "./presentation";
it("仅识别配置且注册的动态模板，其他模式用静态详情", () => {
  expect(isRegisteredTemplate("dynamic", "legacy-ultra")).toBe(true);
  expect(isRegisteredTemplate("static", "legacy-ultra")).toBe(false);
  expect(isRegisteredTemplate("dynamic", "../../arbitrary")).toBe(false);
  expect(isRegisteredTemplate("dynamic", null)).toBe(false);
});

import { expect, it } from "vite-plus/test";
import { localizeBindingError } from "./binding-errors";

const publication = "无法发布完整原生预览：设计含未授权资源或仍为导入占位图";
it("localizes actual campaign publication failures with their security reason", () => {
  expect(localizeBindingError("en", publication)).toBe(
    "Cannot publish the complete native preview: The artwork contains unauthorized resources or import placeholder images.",
  );
  expect(localizeBindingError("zh-CN", publication)).toBe(publication);
  for (const locale of ["zh-TW", "ar"]) {
    expect(localizeBindingError(locale, publication)).not.toBe(publication);
    expect(localizeBindingError(locale, publication)).not.toContain("未授权资源");
  }
  expect(localizeBindingError("en", "原生预览暂不可发布：本地资源缺失或过大")).toContain(
    "missing or exceeds the size limit",
  );
  expect(localizeBindingError("en", "配置已有更新，请刷新后重试")).toContain(
    "Refresh and try again",
  );
  expect(localizeBindingError("en", "仍有未完成的定制订单，暂不能删除")).toContain(
    "unfinished customized orders",
  );
});
it("preserves only allowlisted numeric resource context and does not expose arbitrary server details", () => {
  expect(
    localizeBindingError("en", publication + "（设计 1060，模板 1，图层 22，资源 42）"),
  ).toContain("(Artwork 1060, Template 1, Layer 22, Resource 42)");
  expect(localizeBindingError("zh-TW", publication + "（资源 42）")).toContain("（資源 42）");
  expect(
    localizeBindingError("en", publication + "（URL http://private.example/token）"),
  ).not.toContain("private.example");
  expect(localizeBindingError("en", "unknown SQL secret")).toBe("Action failed. Try again.");
  expect(localizeBindingError("en", "无法发布完整原生预览：设计模板 无效或超限")).toContain(
    "Artwork templates are invalid or exceed the limit",
  );
});

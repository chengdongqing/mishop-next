import { it, expect } from "vite-plus/test";
import { formatDynamicText } from "./format";
it("formats all supported languages using parsers while keeping HTML text whitespace", async () => {
  const tsx = await formatDynamicText("tsx", "export default function Story(){return <p>Hi</p>}");
  expect(tsx).toMatchObject({ ok: true, code: expect.stringContaining("function Story() {") });
  const jsx = await formatDynamicText("jsx", "export default ()=> <div>Hi</div>");
  expect(jsx).toMatchObject({ ok: true, code: expect.stringContaining("() =>") });
  const css = await formatDynamicText("css", "h1{color:red}");
  expect(css).toMatchObject({ ok: true, code: "h1 {\n  color: red;\n}\n" });
  const html = await formatDynamicText("html", "<span>a</span><span>b</span>");
  expect(html).toMatchObject({ ok: true, code: "<span>a</span><span>b</span>\n" });
  const block = await formatDynamicText(
    "html",
    "<section><h1>Title</h1><p>About <strong>this</strong> page.</p><style>h1{color:red}</style></section>",
  );
  expect(block).toMatchObject({
    ok: true,
    code: expect.stringContaining(
      "\n  <h1>Title</h1>\n  <p>About <strong>this</strong> page.</p>\n  <style>\n    h1 {\n      color: red;",
    ),
  });
  expect(await formatDynamicText("tsx", "export default function {")).toMatchObject({ ok: false });
  expect(await formatDynamicText("css", "h1 {color:")).toMatchObject({ ok: false });
});

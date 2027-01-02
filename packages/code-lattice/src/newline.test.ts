import { expect, it } from "vite-plus/test";
import { newlineCode } from "./newline";
it("preserves sibling indentation inside a section", () => {
  const code = "<section>\n  <h1>Title</h1>\n</section>";
  const pos = code.indexOf("\n</section>");
  expect(newlineCode(code, pos, pos, "html")).toMatchObject({
    replacement: "\n  ",
    start: pos + 3,
    end: pos + 3,
  });
});
it("expands paired tags and CSS braces with aligned closer", () => {
  expect(newlineCode("<section></section>", 9, 9, "html")).toEqual({
    from: 9,
    to: 9,
    replacement: "\n  \n",
    start: 12,
    end: 12,
  });
  expect(newlineCode("  <Card></Card>", 8, 8, "tsx")).toMatchObject({
    replacement: "\n    \n  ",
    start: 13,
  });
  expect(newlineCode(".box {}", 6, 6, "css")).toMatchObject({ replacement: "\n  \n", start: 9 });
});
it("increases opening indentation and returns to matching closing indentation", () => {
  expect(newlineCode("  <section>", 11, 11, "html")).toMatchObject({ replacement: "\n    " });
  const code = "<section>\n  <h1>Title</h1>\n  </section>";
  expect(newlineCode(code, code.length, code.length, "html")).toMatchObject({ replacement: "\n" });
  const css = ".box {\n  color: red;\n  }";
  expect(newlineCode(css, css.length, css.length, "css")).toMatchObject({ replacement: "\n" });
});

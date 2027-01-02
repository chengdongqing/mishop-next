import { expect, it } from "vite-plus/test";
import { expandTagAbbreviation } from "./abbreviations";
it("expands known standalone HTML tags and nested JSX with caret inside", () => {
  expect(expandTagAbbreviation("div", 3, "html")).toEqual({
    from: 0,
    to: 3,
    replacement: "<div></div>",
    start: 5,
    end: 5,
  });
  const html = "<section>\n  h1";
  expect(expandTagAbbreviation(html, html.length, "html")).toMatchObject({
    replacement: "<h1></h1>",
    start: html.length + 2,
  });
  const jsx = "return <section>\n  div";
  expect(expandTagAbbreviation(jsx, jsx.length, "tsx")).toMatchObject({
    replacement: "<div></div>",
  });
});
it("handles HTML/JSX void tags and leaves CSS/normal JS identifiers untouched", () => {
  expect(expandTagAbbreviation("img", 3, "html")).toMatchObject({ replacement: "<img>", start: 5 });
  expect(expandTagAbbreviation("return (\n  img", 14, "jsx")).toMatchObject({
    replacement: "<img />",
  });
  const js = "function f(){\n  div";
  expect(expandTagAbbreviation(js, js.length, "tsx")).toBeUndefined();
  expect(expandTagAbbreviation("const div", 9, "jsx")).toBeUndefined();
  expect(expandTagAbbreviation("div", 3, "css")).toBeUndefined();
  expect(expandTagAbbreviation("unknown", 7, "html")).toBeUndefined();
});

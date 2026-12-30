import { expect, it } from "vite-plus/test";
import { closingTag, pairDelimiter } from "./pairs";
const closer = (before: string, lang: "tsx" | "jsx" | "html" | "css", after = "") =>
  closingTag(before + after, before.length, lang);
it("closes normal, nested, custom, and fragment tags", () => {
  expect(closer("<section", "html")).toBe("</section>");
  expect(closer("return <Product.Card title={a > b ? 'x' : 'y'}", "tsx")).toBe("</Product.Card>");
  expect(closer("return <", "tsx")).toBe("</>");
  expect(closer("return <section>don't <p", "jsx")).toBe("</p>");
  expect(closer('<div data-x="a>b"', "html")).toBe("</div>");
});
it("skips self closing, void, existing closing, comments, strings and comparisons", () => {
  expect(closer("<img", "html")).toBeUndefined();
  expect(closer("return <input", "tsx")).toBeUndefined();
  expect(closer("return <Input", "tsx")).toBe("</Input>");
  expect(closer('<div title="<span', "html")).toBeUndefined();
  expect(closer("<Card /", "tsx")).toBeUndefined();
  expect(closer("<div", "html", "</div>")).toBeUndefined();
  expect(closer("<!-- <div", "html")).toBeUndefined();
  expect(closer('const s="<div', "tsx")).toBeUndefined();
  expect(closer("// <div", "tsx")).toBeUndefined();
  expect(closer("function fn<T", "tsx")).toBeUndefined();
  expect(closer("if(a < b", "tsx")).toBeUndefined();
  expect(closer("return <Comp value={x", "tsx")).toBeUndefined();
  expect(closer("<p", "css")).toBeUndefined();
});
it("pairs brackets/quotes only in code, not comments or strings", () => {
  expect(pairDelimiter("return ", 7, "(", "tsx")).toBe(")");
  expect(pairDelimiter("p ", 2, "{", "css")).toBe("}");
  expect(pairDelimiter('const s="a', 10, "(", "tsx")).toBeUndefined();
  expect(pairDelimiter("// comment", 10, "{", "jsx")).toBeUndefined();
});

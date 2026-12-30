import { expect, it } from "vite-plus/test";
import {
  attributeSuggestions,
  attributeCompletion,
  attributeEqualsEdit,
  htmlAttributeQuotePair,
  tagSuggestions,
  tagCompletion,
} from "./completion";
it("offers class or className only in opening markup attribute context, including cls alias", () => {
  expect(attributeSuggestions("<div cl", 7, "html")?.options).toEqual(["class"]);
  expect(attributeSuggestions("<div cls", 8, "html")?.options).toEqual(["class"]);
  expect(attributeSuggestions("return <div cl", 14, "tsx")?.options).toEqual(["className"]);
  expect(attributeSuggestions("return <div cls", 15, "jsx")?.options).toEqual(["className"]);
  expect(attributeSuggestions("<div>cl", 7, "html")).toBeUndefined();
  expect(attributeSuggestions("<!-- <div cl", 12, "html")).toBeUndefined();
  expect(attributeSuggestions("return <div className={cl", 25, "tsx")).toBeUndefined();
  expect(attributeSuggestions("const cl", 8, "tsx")).toBeUndefined();
  const suggestion = attributeSuggestions("<div cl", 7, "html")!;
  expect(attributeCompletion("<div cl", suggestion, "class", "html")).toMatchObject({
    replacement: 'class=""',
    start: 12,
    end: 12,
  });
});
it("typing equals inserts empty quoted string and exact caret only in literal attributes", () => {
  expect(attributeEqualsEdit("<div class", 10, "html")).toEqual({
    from: 10,
    to: 10,
    replacement: '=""',
    start: 12,
    end: 12,
  });
  const jsx = "return <div className";
  expect(attributeEqualsEdit(jsx, jsx.length, "tsx")).toMatchObject({
    replacement: '=""',
    start: jsx.length + 2,
  });
  expect(attributeEqualsEdit("return <button onClick", 22, "tsx")).toBeUndefined();
  expect(attributeEqualsEdit("const item", 10, "tsx")).toBeUndefined();
  expect(attributeEqualsEdit('<div id""', 7, "html")).toBeUndefined();
  expect(attributeEqualsEdit("color", 5, "css")).toBeUndefined();
  expect(htmlAttributeQuotePair("<div class=", 11, '"', "html")).toBe('"');
  expect(htmlAttributeQuotePair("<div class=", 11, "'", "html")).toBe("'");
});

it("opening < suggests common tags, filters h1 and excludes JS comparisons/comments", () => {
  expect(tagSuggestions("<", 1, "html")?.options.slice(0, 3)).toEqual(["div", "section", "h1"]);
  expect(tagSuggestions("<h", 2, "html")?.options).toContain("h1");
  expect(tagSuggestions("return <h", 9, "tsx")?.options).toContain("h1");
  expect(tagSuggestions("a <", 3, "tsx")).toBeUndefined();
  expect(tagSuggestions("<!-- <", 6, "html")).toBeUndefined();
  expect(tagSuggestions("<", 1, "css")).toBeUndefined();
  expect(tagCompletion("<", { from: 1, to: 1 }, "div", "html")).toEqual({
    from: 1,
    to: 1,
    replacement: "div></div>",
    start: 5,
    end: 5,
  });
  expect(tagCompletion("<h", { from: 1, to: 2 }, "h1", "tsx")).toMatchObject({
    replacement: "h1></h1>",
    start: 4,
  });
  expect(tagCompletion("<im", { from: 1, to: 3 }, "img", "tsx")).toMatchObject({
    replacement: "img />",
    start: 4,
  });
  expect(tagCompletion("<d></div>", { from: 1, to: 2 }, "div", "html")).toMatchObject({
    replacement: "div",
  });
});

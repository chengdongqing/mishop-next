import { expect, it } from "vite-plus/test";
import { indentCode } from "./indentation";
it("inserts two spaces at the caret without deleting code", () => {
  expect(indentCode("abc", 1, 1, false)).toEqual({
    from: 1,
    to: 1,
    replacement: "  ",
    start: 3,
    end: 3,
  });
});
it("indents all selected lines but excludes an unselected final line", () => {
  expect(indentCode("a\nb\nc", 0, 4, false)).toEqual({
    from: 0,
    to: 3,
    replacement: "  a\n  b",
    start: 0,
    end: 8,
  });
});
it("outdents selected lines with mixed tabs/spaces and maps selection", () => {
  expect(indentCode("  a\n\tb\nc", 2, 6, true)).toEqual({
    from: 0,
    to: 6,
    replacement: "a\nb",
    start: 0,
    end: 3,
  });
  expect(indentCode("  value", 1, 1, true)).toMatchObject({
    replacement: "value",
    start: 0,
    end: 0,
  });
});

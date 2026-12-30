import { expect, it } from "vite-plus/test";
import { navigateCodeLine } from "./selection";
it("selects actual code start excluding indentation and keeps original anchor", () => {
  const value = "<section>\n  <h1>Title</h1>\n</section>",
    caret = value.indexOf("</h1>") + 5;
  const selected = navigateCodeLine(value, caret, caret, "none", "left", true);
  expect(value.slice(selected.start, selected.end)).toBe("<h1>Title</h1>");
  expect(selected.direction).toBe("backward");
});
it("uses active focus line of a forward or backward multiline selection", () => {
  const value = "  first\n    second\n  third";
  expect(navigateCodeLine(value, 3, 18, "forward", "left", true)).toEqual({
    start: 3,
    end: 12,
    direction: "forward",
  });
  const selected = navigateCodeLine(value, 14, 25, "backward", "left", true);
  expect(selected).toEqual({ start: 12, end: 25, direction: "backward" });
  expect(value.slice(selected.start, selected.end)).toMatch(/^second/);
});

it("movement and extension target same content boundaries, excluding indentation and trailing whitespace", () => {
  const value = "  <h1>Title</h1>   \n    ";
  expect(navigateCodeLine(value, 8, 8, "none", "left", false)).toEqual({
    start: 2,
    end: 2,
    direction: "none",
  });
  expect(navigateCodeLine(value, 8, 8, "none", "right", false)).toEqual({
    start: 16,
    end: 16,
    direction: "none",
  });
  const right = navigateCodeLine(value, 8, 8, "none", "right", true);
  expect(right.end).toBe(16);
  expect(value.slice(right.start, right.end).endsWith("   ")).toBe(false);
  const left = navigateCodeLine(value, 16, 16, "none", "left", true);
  expect(value.slice(left.start, left.end)).toBe("<h1>Title</h1>");
  expect(right.direction).toBe("forward");
  const blank = value.length - 2;
  expect(navigateCodeLine(value, blank, blank, "none", "left", false).start).toBe(
    value.indexOf("\n") + 1,
  );
  expect(navigateCodeLine(value, blank, blank, "none", "right", false).start).toBe(value.length);
});

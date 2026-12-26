import { readFileSync } from "node:fs";
import { compile } from "tailwindcss";
import { expect, it } from "vite-plus/test";
import { editorSideClasses } from "./editor-side-classes";
it("generates both RTL directions of the existing collapsed preview handle and side panel", async () => {
  const compiler = await compile(readFileSync("node_modules/tailwindcss/index.css", "utf8"));
  const css = compiler.build(Object.values(editorSideClasses).flatMap((v) => v.split(/\s+/)));
  for (const rule of [
    "position: absolute !important",
    "width: 25vw",
    "height: 35px",
    "transform-origin: left bottom",
    "transform-origin: right bottom",
    "transform: rotate(-90deg)",
    "transform: rotate(90deg)",
    "inset-inline-start: calc(var(--spacing) * 0)",
    "inset-inline-end: calc(var(--spacing) * 0)",
    "background-color: var(--editor-subtle)",
  ])
    expect(css).toContain(rule);
  expect(css).toContain('dir="rtl"');
});

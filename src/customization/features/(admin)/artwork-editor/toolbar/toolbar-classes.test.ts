import { readFileSync } from "node:fs";
import { compile } from "tailwindcss";
import { expect, it } from "vite-plus/test";
import { toolbarClasses } from "./toolbar-classes";

it("generates the existing alignment mask, per-cell hover gap, compact number input and RTL spacing", async () => {
  const compiler = await compile(readFileSync("node_modules/tailwindcss/index.css", "utf8"));
  const css = compiler.build(Object.values(toolbarClasses).flatMap((v) => v.split(/\s+/)));
  for (const rule of [
    "background-color: currentcolor",
    "mask-size: contain",
    "mask-position: center",
    "mask-repeat: no-repeat",
    "-webkit-mask-size: contain",
    "forced-color-adjust: none",
    "width: 75px !important",
    "width: 24px",
    "gap: 4px !important",
    "padding: 2px",
    "justify-content: flex-start !important",
    "margin-inline-start: 4px",
    "text-overflow: ellipsis",
    "max-width: 6vw",
    "color: var(--editor-muted)",
  ])
    expect(css).toContain(rule);
  expect(css).toContain("ant-input-number-input");
  expect(css).toContain("ant-input-number-suffix");
});

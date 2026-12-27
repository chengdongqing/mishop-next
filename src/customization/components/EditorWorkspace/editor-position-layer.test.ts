import { readFileSync } from "node:fs";
import { compile } from "tailwindcss";
import { expect, it } from "vite-plus/test";
it("native editor reset belongs to the base cascade layer while explicit positioning utilities remain available", async () => {
  const native = readFileSync("src/customization/styles/native-admin.css", "utf8");
  expect(native).toMatch(
    /@layer base\s*\{\s*\.pod-native :where\(\*, \*::before, \*::after\)\s*\{\s*position: relative;\s*box-sizing: border-box;/,
  );
  const compiler = await compile(readFileSync("node_modules/tailwindcss/index.css", "utf8"));
  const css = compiler.build(["absolute", "absolute!", "fixed", "fixed!", "sticky", "sticky!"]);
  expect(css).toContain("position: absolute;");
  expect(css).toContain("position: fixed;");
  expect(css).toContain("position: sticky;");
  expect(css).toContain("position: absolute !important;");
});

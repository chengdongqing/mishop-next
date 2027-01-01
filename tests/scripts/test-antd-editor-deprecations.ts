/** Real development-mode Ant Design regression for the shared editor chrome.
 * Uses the exact JSX attributes from the production live-preview Spin (the
 * rest of PreviewPanel needs merchant/editor services, not this UI test). */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import ts from "typescript-compiler-api";

const sourcePath = "src/customization/features/(admin)/artwork-editor/preview-panel/index.tsx";
const source = ts.createSourceFile(
  sourcePath,
  readFileSync(sourcePath, "utf8"),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
let spinAttributes = "";
function inspect(node: ts.Node) {
  if (ts.isJsxOpeningElement(node) && node.tagName.getText(source) === "Spin")
    spinAttributes ||= node.attributes.getText(source);
  ts.forEachChild(node, inspect);
}
inspect(source);
assert.ok(spinAttributes.includes("classNames"), "live preview Spin must use semantic class names");
assert.ok(!spinAttributes.includes("wrapperClassName"), "deprecated Spin wrapper is still present");

const fixture = `
import React from "react";
import { createRoot } from "react-dom/client";
import { Spin } from "antd";
import { EditorToolbar } from "@pod/components/EditorWorkspace/EditorToolbar";
import { GridGuideControls } from "@pod/components/EditorWorkspace/GridGuideControls";
import overrides from "@pod/features/(admin)/artwork-editor/preview-panel/preview-overrides.module.css";
const refreshing = true;
function App() {
  return <>
   <EditorToolbar><span>First</span><span>Second</span></EditorToolbar>
   <GridGuideControls showGrid={false} smartGuides={true} onGridChange={()=>{}} onGuidesChange={()=>{}} labels={{grid:"Grid",guides:"Guide",title:"Grid menu"}} />
   <div id="spin"><Spin ${spinAttributes}><div data-preview-spin>Preview</div></Spin></div>
  </>;
}
createRoot(document.getElementById("app")!).render(<App/>);
`;
const work = mkdtempSync(join(tmpdir(), "mishop-antd-editor-"));
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const script = join(work, "app.js");
  execFileSync(
    "node_modules/.bin/esbuild",
    [
      "--bundle",
      "--platform=browser",
      "--loader=tsx",
      "--loader:.svg=dataurl",
      "--external:/pod-assets/*",
      "--sourcefile=tests/scripts/fixtures/antd-editor-deprecations.tsx",
      "--outfile=" + script,
      '--define:process.env.NODE_ENV="development"',
      "--define:process.env={}",
    ],
    { input: fixture },
  );
  const page = await browser.newPage();
  const warnings: string[] = [],
    errors: string[] = [];
  page.on("console", (entry) => {
    if (entry.type() === "warning" || entry.type() === "error") warnings.push(entry.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setContent('<!doctype html><div id="app"></div>');
  await page.addStyleTag({ path: join(work, "app.css") });
  await page.addScriptTag({ path: script });
  await page
    .locator("[data-editor-toolbar] .ant-space-item-separator .ant-divider-vertical")
    .waitFor();
  const spin = page.locator("#spin > .ant-spin");
  assert.ok((await spin.getAttribute("class"))?.includes("overflow-hidden"));
  assert.equal(await spin.locator(".ant-spin-container [data-preview-spin]").count(), 1);
  assert.equal(await spin.getAttribute("aria-busy"), "true");
  await page.getByRole("button", { name: "Grid menu" }).click();
  await page.getByRole("switch", { name: "Grid" }).waitFor();
  assert.ok(await page.locator(".ant-space-vertical").count());
  await page.waitForTimeout(120);
  const targeted = warnings.filter((message) =>
    /\[antd: (Space(?:\.Compact)?|Divider|Spin)\].*(split|direction|type|wrapperClassName).*deprecated/i.test(
      message,
    ),
  );
  assert.deepEqual(targeted, []);
  assert.deepEqual(errors, []);
  console.log({
    targetedWarnings: targeted.length,
    browserErrors: errors.length,
    allWarnings: warnings,
  });
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}

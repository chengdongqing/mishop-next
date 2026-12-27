import { readFileSync } from "node:fs";
import { compile } from "tailwindcss";
import { expect, it } from "vite-plus/test";
import { layerFormClasses, addOnChoiceClasses } from "./editor-layer-form-classes";
it("layer form utilities preserve themed panels, head/back position, clipart preview and selectable option dimensions", async () => {
  const compiler = await compile(readFileSync("node_modules/tailwindcss/index.css", "utf8"));
  const css = compiler.build(
    Object.values({ ...layerFormClasses, ...addOnChoiceClasses }).flatMap((v) => v.split(/\s+/)),
  );
  for (const rule of [
    "background-color: var(--editor-subtle)",
    "color: var(--editor-text)",
    "color: var(--pod-admin-warning)",
    "position: sticky !important",
    "position: absolute !important",
    "width: 40px",
    "height: 40px",
    "width: 17px",
    "height: 17px",
    "object-fit: scale-down",
    "border-radius: 6px",
    "overflow-wrap: break-word",
  ])
    expect(css).toContain(rule);
  expect(css).toContain("ant-space-item");
  const overrides = readFileSync(
    "src/customization/features/(admin)/artwork-editor/layers/layer-form-overrides.module.css",
    "utf8",
  );
  expect(overrides).toContain(".ant-collapse-item.ant-collapse-item-active");
  expect(overrides).toContain(".ant-select-tree-node-selected");
});

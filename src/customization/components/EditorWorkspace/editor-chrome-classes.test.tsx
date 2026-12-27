// @vitest-environment jsdom
import { expect, it, vi } from "vite-plus/test";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { compile } from "tailwindcss";
import { createRef } from "react";
import { editorChromeClasses as chrome, editorButtonClasses } from "./editor-chrome-classes";
import { EditorHeader } from "./EditorHeader";
import { EditorToolbar } from "./EditorToolbar";
import { EditorLayerRow } from "./EditorLayerRow";
import { EditorCanvasViewport } from "./EditorCanvasViewport";
import { EditorButton } from "../EditorButton/EditorButton";
vi.mock("antd", () => ({
  Row: ({ className, children }: { className: string; children: React.ReactNode }) => (
    <div className={className}>{children}</div>
  ),
  Space: ({ className, children }: { className: string; children: React.ReactNode }) => (
    <div className={className}>{children}</div>
  ),
  Tooltip: ({ children }: { children: React.ReactNode }) => children,
  Button: ({
    className,
    children,
    disabled,
  }: {
    className: string;
    children: React.ReactNode;
    disabled: boolean;
  }) => (
    <button className={className} disabled={disabled}>
      {children}
    </button>
  ),
}));
it("the actual shared editor components keep layout slots, real canvas dimensions and tooltip button state", () => {
  const ref = createRef<HTMLDivElement>();
  const html = renderToStaticMarkup(
    <>
      <EditorHeader>
        <span className={chrome.heading}>Editor</span>
      </EditorHeader>
      <EditorToolbar>
        <EditorButton small disabled title="undo">
          Undo
        </EditorButton>
      </EditorToolbar>
      <EditorLayerRow>
        <div className={chrome.layerBody}>Layer</div>
      </EditorLayerRow>
      <EditorCanvasViewport
        containerRef={ref}
        size={{ width: 640, height: 480 }}
        margin={{ left: 50, top: 50 }}
        controls={<i>Control</i>}
      >
        <svg aria-label="Design" />
      </EditorCanvasViewport>
    </>,
  );
  const host = document.createElement("div");
  host.innerHTML = html;
  expect(host.querySelector("button")?.disabled).toBe(true);
  expect(host.querySelector("button")?.className).toContain(editorButtonClasses.small);
  expect(host.querySelector("svg")?.parentElement?.style.width).toBe("640px");
  expect(host.querySelector("svg")?.parentElement?.style.height).toBe("480px");
  expect(host.querySelector("svg")?.parentElement?.style.left).toBe("50px");
  expect(host.querySelector("i")?.parentElement?.className).toContain(chrome.canvas);
});
it("Tailwind actually generates editor theme colors, fixed dimensions, logical RTL border and disabled/hover rules", async () => {
  const compiler = await compile(readFileSync("node_modules/tailwindcss/index.css", "utf8"));
  const candidates = Object.values({ ...chrome, ...editorButtonClasses }).flatMap((s) =>
    s.split(/\s+/),
  );
  const css = compiler.build(candidates);
  for (const property of [
    "height: 45px",
    "height: 40px",
    "width: 180px",
    "padding: 50px",
    "background-color: var(--editor-workspace)",
    "background-image: url('/pod-assets/transparent.png')",
    "border-inline-end-width: 1px",
    "border-block-end: 1px solid var(--editor-border)",
    "color: var(--editor-action)",
    "scrollbar-width: thin",
    "transform: scale(0.8)",
    "opacity: 50%",
  ])
    expect(css).toContain(property);
  expect(css).toContain("ant-btn-text");
  expect(css).toContain(":disabled");
  expect(css).toContain(":hover");
});

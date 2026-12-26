// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";
import {
  OperationMetric,
  OperationsHero,
  OperationsListToolbar,
  OperationsSummary,
} from "./operations-layout";

it("shared operations layout retains title, filter controls and accessible noninteractive flash statistics", () => {
  const html = renderToStaticMarkup(
    <>
      <OperationsHero
        variant="flash"
        title="Flash sales"
        eyebrow="Marketing"
        description="Edit sales"
        actions={<button>Create</button>}
      />
      <OperationsSummary variant="flash">
        <OperationMetric
          variant="flash"
          label="Active"
          value={2}
          icon={<span aria-hidden>*</span>}
        />
      </OperationsSummary>
      <OperationsListToolbar variant="flash" id="list" title="Sessions" notice="Latest">
        <select aria-label="State">
          <option>All</option>
        </select>
        <input aria-label="Search" />
      </OperationsListToolbar>
    </>,
  );
  expect(html).toContain("<article");
  expect(html).not.toContain("aria-pressed");
  expect(html).toContain('<h2 id="list"');
  expect(html).toContain('aria-label="State"');
  expect(html).toContain('aria-label="Search"');
  expect(html).toContain("Create");
});
it("launch metrics remain real selectable buttons and invoke their existing filter callback", async () => {
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host),
    select = vi.fn();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  try {
    await act(async () =>
      root.render(
        <OperationMetric
          variant="launch"
          label="All"
          value={5}
          icon={<span />}
          pressed
          onClick={select}
        />,
      ),
    );
    const button = host.querySelector("button")!;
    expect(button.type).toBe("button");
    expect(button.getAttribute("aria-pressed")).toBe("true");
    await act(async () => button.click());
    expect(select).toHaveBeenCalledOnce();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

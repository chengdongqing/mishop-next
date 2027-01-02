// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vite-plus/test";
import { createSelector } from "./index";
import { useSkuSelection } from "./react";

it("keeps manual choices within a request and honors the next requested ID", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const rows = ["A", "B", "C"].map((id) => ({
    id,
    stocks: 1,
    attributes: [{ name: "room", value: id }],
  }));
  const selector = createSelector<(typeof rows)[number]>((a, b) => a.id.localeCompare(b.id));
  const root = createRoot(document.createElement("div"));
  let state!: ReturnType<typeof useSkuSelection<(typeof rows)[number]>>;
  function Picker({ request }: { request: string }) {
    state = useSkuSelection(selector, rows, request, request);
    return null;
  }
  const render = (request: string) =>
    act(() => {
      root.render(createElement(Picker, { request }));
    });
  try {
    render("B");
    expect(state.activeSku).toBe(rows[1]);
    act(() => state.switchSku("room", "A"));
    render("B");
    expect(state.activeSku).toBe(rows[0]);
    expect(state.manualSelection).toBe(true);
    render("C");
    expect(state.activeSku).toBe(rows[2]);
    expect(state.manualSelection).toBe(false);
    render("missing");
    expect(state.activeSku).toBe(rows[0]);
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});

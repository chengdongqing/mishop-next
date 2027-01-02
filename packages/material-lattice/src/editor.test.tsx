// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { MaterialEditor } from "./editor.js";
import { defaultMaterial, type MaterialParameters } from "./model.js";
it("applies a preset as editable parameter data rather than a fixed rendering type", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div"),
    root = createRoot(host);
  let last: MaterialParameters = defaultMaterial();
  function Panel() {
    const [value, setValue] = useState(defaultMaterial);
    return (
      <MaterialEditor
        value={value}
        onChange={(next) => {
          last = next;
          setValue(next);
        }}
      />
    );
  }
  try {
    await act(async () => root.render(<Panel />));
    expect(host.querySelector("[data-material-lattice-editor]")).not.toBeNull();
    const details = host.querySelector("details")!;
    await act(async () => {
      details.open = true;
      details.dispatchEvent(new Event("toggle", { bubbles: true }));
    });
    const stone = [...host.querySelectorAll("button")].find(
      (button) => button.textContent === "stone",
    );
    expect(stone).toBeDefined();
    await act(async () => stone!.click());
    expect(last.surface.pattern).toBe("stone");
    expect(last.roughness).toBe(94);
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});

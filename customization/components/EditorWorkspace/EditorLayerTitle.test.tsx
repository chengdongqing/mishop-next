// @vitest-environment jsdom
import { act, useState, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { EditorLayerTitle } from "./EditorLayerTitle";
vi.mock("antd", async () => {
  const { forwardRef } = await import("react");
  return {
    Input: forwardRef<HTMLInputElement, ComponentProps<"input">>((props, ref) => (
      <input {...props} ref={ref} />
    )),
  };
});
it("inline edit stops dragging and commits at most once when Enter and blur occur together", async () => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host),
    rename = vi.fn(),
    down = vi.fn();
  function Harness() {
    const [editing, setEditing] = useState(true);
    return (
      <div onPointerDown={down}>
        <EditorLayerTitle
          title="Actual model print"
          isEditing={editing}
          onIsEditingChange={setEditing}
          placeholder="Name"
          onRename={rename}
        />
      </div>
    );
  }
  try {
    await act(async () => root.render(<Harness />));
    const input = host.querySelector("input")!;
    expect(input).toBeTruthy();
    await act(async () => input.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true })));
    expect(down).not.toHaveBeenCalled();
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });
    expect(rename).toHaveBeenCalledTimes(1);
    expect(rename).toHaveBeenCalledWith("Actual model print");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

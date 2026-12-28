// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Modal } from "antd";
import { expect, it, vi } from "vite-plus/test";
import { EditorDialog } from "./EditorDialog";

function escape(target: HTMLElement) {
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", keyCode: 27, bubbles: true, cancelable: true }),
  );
}
it("uses a real accessible full-screen AntD dialog, guards editable Escape, and restores host focus/inert on unmount", async () => {
  // rc-util uses the same hardcoded ID for every portal in test mode.
  vi.stubEnv("NODE_ENV", "development");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const header = document.createElement("header");
  header.dataset.adminHeader = "";
  header.inert = false;
  const opener = document.createElement("button");
  opener.textContent = "Open";
  header.append(opener);
  document.body.append(header);
  const portal = document.createElement("div");
  portal.id = "modal-root";
  document.body.append(portal);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  const close = vi.fn(),
    save = vi.fn(),
    nestedClose = vi.fn();
  try {
    opener.focus();
    await act(async () =>
      root.render(
        <EditorDialog open title="Model editor" onClose={close}>
          <input aria-label="Layer name" />
          <button onClick={save}>Save</button>
        </EditorDialog>,
      ),
    );
    const dialog = portal.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.className).toContain("ant-modal");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(document.getElementById(dialog.getAttribute("aria-labelledby")!)?.textContent).toBe(
      "Model editor",
    );
    expect(dialog.style.width).toBe("100vw");
    const body = dialog.querySelector<HTMLElement>(".ant-modal-container")!;
    expect(body.classList.contains("pod-editor-dialog-surface")).toBe(true);
    expect(body.style.height).toBe("100vh");
    expect(body.style.padding).toBe("0px");
    expect(header.inert).toBe(true);
    const input = dialog.querySelector<HTMLInputElement>("input")!;
    input.focus();
    await act(async () => escape(input));
    expect(close).not.toHaveBeenCalled();
    const button = Array.from(dialog.querySelectorAll("button")).find(
      (b) => b.textContent === "Save",
    )!;
    button.focus();
    await act(async () => escape(button));
    expect(close).toHaveBeenCalledTimes(1);
    await act(async () => button.click());
    expect(save).toHaveBeenCalledTimes(1);
    await act(async () =>
      root.render(
        <EditorDialog open title="Model editor" onClose={close}>
          <button>Parent</button>
          <Modal open title="Nested editor settings" onCancel={nestedClose} footer={null}>
            <button id="nested-control">Child</button>
          </Modal>
        </EditorDialog>,
      ),
    );
    const nested = document.getElementById("nested-control")!;
    nested.focus();
    await act(async () => escape(nested));
    expect(nestedClose).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
    await act(async () =>
      root.render(
        <EditorDialog
          open
          title="Artwork editor"
          contentProps={{ "data-artwork-editor-modal": "" }}
        >
          <button id="artwork-control">Existing header save</button>
        </EditorDialog>,
      ),
    );
    const artwork = document.getElementById("artwork-control")!;
    artwork.focus();
    await act(async () => escape(artwork));
    expect(close).toHaveBeenCalledTimes(1);
    expect(portal.querySelector("[data-artwork-editor-modal]")).not.toBeNull();
    await act(async () => root.render(null));
    expect(header.inert).toBe(false);
    expect(document.activeElement).toBe(opener);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    portal.remove();
    header.remove();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

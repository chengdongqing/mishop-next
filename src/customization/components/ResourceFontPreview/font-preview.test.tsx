// @vitest-environment jsdom
import { act, createRef } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { FontPreviewCard, FontPreviewSample } from "./index";
it("shared editable font preview forwards the real font ref and input for each original layout", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host),
    ref = createRef<HTMLDivElement>(),
    change = vi.fn();
  try {
    for (const variant of ["library", "uploaded"] as const) {
      await act(async () =>
        root.render(
          <FontPreviewCard variant={variant}>
            <FontPreviewSample
              variant={variant}
              ref={ref}
              contentEditable
              style={{ fontFamily: "Cookie" }}
              onInput={change}
            />
          </FontPreviewCard>,
        ),
      );
      expect(host.firstElementChild?.className).toContain("bg-[var(--pod-admin-surface)]");
      expect(ref.current?.className).toContain("bg-[var(--pod-admin-subtle)]");
      expect(ref.current).toBe(host.querySelector("[contenteditable]"));
      expect(ref.current?.style.fontFamily).toBe("Cookie");
      ref.current!.textContent = "Edited sample";
      await act(async () => ref.current!.dispatchEvent(new Event("input", { bubbles: true })));
      expect(ref.current?.textContent).toBe("Edited sample");
    }
    expect(change).toHaveBeenCalledTimes(2);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

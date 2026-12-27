// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import NativePurchaseDrawer from "./NativePurchaseDrawer";
vi.mock("antd", () => ({
  Drawer: ({
    children,
    styles,
    open,
  }: {
    children: ReactNode;
    styles: { body?: { overflow?: string } };
    open: boolean;
  }) => (
    <div data-test-drawer={String(open)} data-body-overflow={styles.body?.overflow}>
      {children}
    </div>
  ),
}));
it("keeps the live preview separate from scrollable fields and footer in one shared drawer", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <NativePurchaseDrawer
          open
          title="Customization"
          onClose={() => {}}
          previewAspect={3 / 4}
          preview={<figure id="live-proof" />}
          footer={<button>加入购物车</button>}
        >
          <input />
          <div style={{ height: 2200 }} />
        </NativePurchaseDrawer>,
      ),
    );
    const preview = host.querySelector<HTMLElement>("[data-native-drawer-preview]")!,
      fields = host.querySelector<HTMLElement>("[data-native-drawer-fields]")!,
      footer = host.querySelector<HTMLElement>("[data-native-drawer-footer]")!;
    expect(host.querySelector("[data-native-buyer-drawer]")).toBeNull();
    expect(preview.querySelector("#live-proof")).not.toBeNull();
    expect(preview.style.getPropertyValue("--native-drawer-preview-aspect")).toBe("0.75");
    expect(fields.querySelector("input")).not.toBeNull();
    expect(fields.contains(preview)).toBe(false);
    expect(fields.contains(footer)).toBe(false);
    expect(footer.querySelector("button")).not.toBeNull();
    expect(host.querySelector("[data-body-overflow]")?.getAttribute("data-body-overflow")).toBe(
      "hidden",
    );
    await act(async () =>
      root.render(
        <NativePurchaseDrawer
          open
          title="Buyer"
          onClose={() => {}}
          buyerAppearance
          preview={<figure />}
        >
          <input />
        </NativePurchaseDrawer>,
      ),
    );
    expect(host.querySelector("[data-native-buyer-drawer]")).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

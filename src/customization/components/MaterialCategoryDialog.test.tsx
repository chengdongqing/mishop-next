// @vitest-environment jsdom
import { act, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { LazyContainer } from "./LazyContainer/LazyContainer";
import { MaterialCategoryDialog } from "./MaterialCategoryDialog";
vi.mock("@/i18n/admin/editor-client", () => ({ useEditorT: () => (key: string) => key }));
vi.mock("@pod/components/ResourceWorkspace/CategoryDetails", () => ({
  ResourceCategoryDetails: ({ onChange }: { onChange(id: number): void }) => (
    <button onClick={() => onChange(12)}>Save</button>
  ),
}));
vi.mock("@pod/features/(admin)/(main)/materials/category-children", () => ({
  default: () => <div>Assets</div>,
}));
vi.mock("@pod/features/(admin)/artwork-editor/layers/resource-edits/form-modal", () => ({
  default: ({
    open,
    details,
    assets,
  }: {
    open: boolean;
    details: ReactNode;
    assets: ReactNode;
  }) => (
    <div data-modal-open={String(open)}>
      {details}
      {assets}
    </div>
  ),
}));
vi.mock("@pod/services/material-categories", () => ({
  fetchMaterialCategories: async () => ({ ok: true, data: [{ id: 12, list: [] }] }),
}));
it("closes an edited category through the open prop rather than unmounting immediately", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  const saved = vi.fn();
  function Panel() {
    const [open, setOpen] = useState(true);
    return (
      <LazyContainer open={open} destroyOnHidden>
        <MaterialCategoryDialog id={12} onClose={() => setOpen(false)} onSaved={saved} />
      </LazyContainer>
    );
  }
  try {
    await act(async () => root.render(<Panel />));
    expect(host.querySelector("[data-modal-open]")?.getAttribute("data-modal-open")).toBe("true");
    await act(async () => host.querySelector("button")!.click());
    expect(saved).toHaveBeenCalledWith({ id: 12, list: [] });
    expect(host.querySelector("[data-modal-open]")?.getAttribute("data-modal-open")).toBe("false");
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});

// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import PresentationEditor from "./presentation-editor";

vi.mock("next-intl", () => ({ useLocale: () => "en" }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "dark" }));

it("renders a themed, compact Add group button with one icon and keeps limits and permissions", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const change = vi.fn();
  const props = {
    mode: "static" as const,
    template: "",
    tabs: [],
    staticOnly: true,
    onChange: change,
  };
  const button = () =>
    Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => b.textContent === "Add group",
    )!;
  try {
    await act(async () => root.render(<PresentationEditor {...props} />));
    expect(button().className).toContain("ant-btn");
    expect(button().className).toContain("ant-btn-sm");
    expect(button().className).toContain("ant-btn-color-primary");
    expect(button().querySelector("svg")).not.toBeNull();
    expect(button().type).toBe("button");
    await act(async () => button().click());
    expect(change).toHaveBeenCalledOnce();
    expect(change.mock.calls[0][0].tabs).toHaveLength(1);
    expect(change.mock.calls[0][0].tabs[0].children).toEqual([]);
    await act(async () => root.render(<PresentationEditor {...props} disabled />));
    expect(button().disabled).toBe(true);
    await act(async () => button().click());
    expect(change).toHaveBeenCalledOnce();
    await act(async () =>
      root.render(
        <PresentationEditor
          {...props}
          tabs={Array.from({ length: 20 }, (_, i) => ({ name: `Group ${i}`, children: [] }))}
        />,
      ),
    );
    expect(button().disabled).toBe(true);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("static groups use themed remove and image controls, with a separate upload hint row", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const change = vi.fn();
  const props = {
    mode: "static" as const,
    template: "",
    tabs: [{ name: "Group", children: ["/image.png"] }],
    staticOnly: true,
    onChange: change,
  };
  const button = (name: string) =>
    Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => b.textContent === name,
    )!;
  try {
    await act(async () => root.render(<PresentationEditor {...props} />));
    const removeGroup = button("Remove group");
    expect(removeGroup.className).toContain("ant-btn-dangerous");
    expect(removeGroup.className).toContain("cursor-pointer");
    expect(removeGroup.querySelector("svg")?.classList.contains("pointer-events-none")).toBe(true);
    const add = button("Add image"),
      upload = button("Upload images");
    expect(add.className).toContain("ant-btn-lg");
    expect(upload.className).toContain("ant-btn-lg");
    const uploadActions = upload.closest("[data-admin-upload-actions]")!;
    const hint = document.getElementById(upload.getAttribute("aria-describedby")!)!;
    expect(uploadActions.contains(hint)).toBe(true);
    expect(upload.nextElementSibling).toBe(hint);
    expect(hint.textContent).toContain("max 8 MB");
    expect(add.closest("[data-detail-image-actions]")).toBe(
      upload.closest("[data-detail-image-actions]"),
    );
    const url = host.querySelector<HTMLInputElement>('input[aria-label="New image URL"]')!;
    expect(add.disabled).toBe(true);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        url,
        "/new.png",
      );
      url.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(add.disabled).toBe(false);
    await act(async () => add.click());
    expect(change).toHaveBeenLastCalledWith({
      mode: "static",
      template: "",
      tabs: [{ name: "Group", children: ["/image.png", "/new.png"] }],
    });
    await act(async () => removeGroup.click());
    expect(change).toHaveBeenLastCalledWith({ mode: "static", template: "", tabs: [] });
    await act(async () => root.render(<PresentationEditor {...props} disabled />));
    expect(button("Remove group").disabled).toBe(true);
    expect(button("Upload images").disabled).toBe(true);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("collapses only while dragging parent groups, restores every child and preserves its draft after drop or abort", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  function Controlled() {
    const [value, set] = useState({
      mode: "static" as const,
      template: "",
      tabs: [
        { name: "A", children: ["/a.png", "/b.png"] },
        { name: "B", children: ["/c.png"] },
      ],
    });
    return (
      <PresentationEditor
        {...value}
        staticOnly
        onChange={(next) => set({ ...next, mode: "static" })}
      />
    );
  }
  const groups = () => [
    ...host.querySelectorAll<HTMLButtonElement>('button[aria-label^="Reorder group"]'),
  ];
  const content = () => [...host.querySelectorAll<HTMLElement>("[data-detail-group-content]")];
  const dispatch = async (target: EventTarget, type: string, y: number) => {
    await act(async () => {
      const e = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: 20,
        clientY: y,
      });
      Object.defineProperties(e, {
        isPrimary: { value: true },
        pointerId: { value: 1 },
        pointerType: { value: "mouse" },
      });
      target.dispatchEvent(e);
    });
  };
  try {
    await act(async () => root.render(<Controlled />));
    const first = groups()[0].closest<HTMLElement>("[data-admin-sortable-id]")!;
    const second = groups()[1].closest<HTMLElement>("[data-admin-sortable-id]")!;
    first.getBoundingClientRect = () => new DOMRect(0, 0, 300, 60);
    second.getBoundingClientRect = () => new DOMRect(0, 64, 300, 60);
    const draft = content()[0].querySelector<HTMLInputElement>(
      'input[aria-label="New image URL"]',
    )!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        draft,
        "/unsaved.png",
      );
      draft.dispatchEvent(new Event("input", { bubbles: true }));
    });
    // Child handle never collapses parent groups.
    const child = content()[0].querySelector<HTMLButtonElement>(
      'button[aria-label^="Reorder image"]',
    )!;
    await dispatch(child, "pointerdown", 20);
    expect(content().every((x) => !x.hidden)).toBe(true);
    await dispatch(document, "pointerup", 20);
    // Parent pointer-down prepares and hides all children; release without
    // moving restores the original layout, including the unsaved input.
    await dispatch(groups()[0], "pointerdown", 20);
    expect(content().every((x) => x.hidden)).toBe(true);
    await dispatch(document, "pointerup", 20);
    expect(content().every((x) => !x.hidden)).toBe(true);
    expect(draft.value).toBe("/unsaved.png");
    // Real pointer drag: all contents stay hidden during the drag and reopen
    // after drop in new order, keeping the same DOM/input instances.
    await dispatch(groups()[0], "pointerdown", 20);
    expect(content().every((x) => x.hidden)).toBe(true);
    await dispatch(document, "pointermove", 32);
    await dispatch(document, "pointermove", 90);
    expect(content().every((x) => x.hidden)).toBe(true);
    await dispatch(document, "pointerup", 90);
    expect(content().every((x) => !x.hidden)).toBe(true);
    expect(groups()[1].closest("[data-admin-sortable-id]")).toBe(first);
    expect(content()[1].querySelector('input[aria-label="New image URL"]')).toBe(draft);
    expect(draft.value).toBe("/unsaved.png");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

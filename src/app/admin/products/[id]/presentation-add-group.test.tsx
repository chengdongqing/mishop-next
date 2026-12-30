// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import PresentationEditor from "./presentation-editor";
import ImageListEditor from "@/components/admin/image-list-editor";

vi.mock("next-intl", () => ({ useLocale: () => "en" }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "dark" }));

it("renders a square icon-only Add group button below the list and keeps limits and permissions", async () => {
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
  const button = () => host.querySelector<HTMLButtonElement>('button[aria-label="Add group"]')!;
  try {
    await act(async () => root.render(<PresentationEditor {...props} />));
    expect(button().className).toContain("ant-btn");
    expect(button().className).toContain("ant-btn-lg");
    expect(button().style.width).toBe("56px");
    expect(button().style.height).toBe("56px");
    expect(button().style.borderRadius).toBe("8px");
    expect(button().textContent).toBe("");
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

it("static groups use themed remove and image controls, with identical compact upload and add controls", async () => {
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
    const removeGroup = host.querySelector<HTMLButtonElement>('button[aria-label="Remove group"]')!;
    expect(removeGroup.textContent).toBe("");
    expect(removeGroup.className).toContain("ant-btn-dangerous");
    expect(removeGroup.className).toContain("cursor-pointer");
    expect(removeGroup.querySelector("svg")?.classList.contains("pointer-events-none")).toBe(true);
    const add = host.querySelector<HTMLButtonElement>('button[aria-label="Add image"]')!,
      upload = button("Upload");
    expect(add.className).toContain("ant-btn-sm");
    expect(add.textContent).toBe("");
    expect(add.querySelector("svg")).not.toBeNull();
    expect(upload.querySelector("svg")).not.toBeNull();
    expect(upload.className).toContain("ant-btn-sm");
    const uploadActions = upload.closest("[data-admin-upload-actions]")!;
    const hint = document.getElementById(upload.getAttribute("aria-describedby")!)!;
    expect(uploadActions.contains(hint)).toBe(true);
    expect(hint.className).toContain("sr-only");
    expect(hint.textContent).toContain("max 8 MB");
    expect(hint.textContent).toContain("JPG, PNG, WebP or GIF");
    expect(add.closest("[data-detail-image-actions]")).toBe(
      upload.closest("[data-detail-image-actions]"),
    );
    const url = host.querySelector<HTMLInputElement>('input[aria-label="New image URL"]')!;
    expect(url.compareDocumentPosition(upload) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(upload.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(uploadActions.querySelector<HTMLInputElement>('input[type="file"]')?.multiple).toBe(
      true,
    );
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
      dynamicTabs: [],
    });
    await act(async () => removeGroup.click());
    expect(change).toHaveBeenLastCalledWith({
      mode: "static",
      template: "",
      tabs: [],
      dynamicTabs: [],
    });
    await act(async () => root.render(<PresentationEditor {...props} disabled />));
    expect(button("Remove group").disabled).toBe(true);
    expect(button("Upload").disabled).toBe(true);
    const stableClasses = (el: HTMLElement) =>
      Array.from(el.classList).filter((c) => !c.startsWith("css-var-"));
    const staticAddClasses = stableClasses(add);
    const staticUploadClasses = stableClasses(upload);
    await act(async () => root.render(<ImageListEditor images={[]} onChange={change} disabled />));
    expect(
      stableClasses(host.querySelector<HTMLButtonElement>('button[aria-label="Add image"]')!),
    ).toEqual(staticAddClasses);
    expect(stableClasses(button("Upload"))).toEqual(staticUploadClasses);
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

it("uploads several selected images in order, keeps existing and successful images after a partial failure", async () => {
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
  const fetchMock = vi.fn(async (_url: string, init: { body: File }) => ({
    ok: init.body.name !== "bad.png",
    json: async () =>
      init.body.name === "bad.png"
        ? { error: "not uploaded" }
        : { url: `/uploaded/${init.body.name}` },
  }));
  vi.stubGlobal("fetch", fetchMock);
  try {
    await act(async () =>
      root.render(<ImageListEditor detailActions images={["/existing.png"]} onChange={change} />),
    );
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(input.multiple).toBe(true);
    Object.defineProperty(input, "files", {
      value: ["first.png", "bad.png", "last.png"].map(
        (name) => new File(["x"], name, { type: "image/png" }),
      ),
    });
    await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
    expect(fetchMock.mock.calls.map((call) => call[1].body.name)).toEqual([
      "first.png",
      "bad.png",
      "last.png",
    ]);
    expect(change).toHaveBeenCalledWith([
      "/existing.png",
      "/uploaded/first.png",
      "/uploaded/last.png",
    ]);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("bad.png: not uploaded");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

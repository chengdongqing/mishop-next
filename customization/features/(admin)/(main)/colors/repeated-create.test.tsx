// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { coreMessages } from "@/i18n/admin/core";
import SingleColor from "./category-children";
import Multicolor from "../multicolors/category-children";
import { createResourceRelation, fetchRelationResource } from "@pod/services/common";

vi.mock("@/i18n/admin/client", () => ({ useAdminT: () => (key: string) => key }));
vi.mock("@pod/components", async () => ({
  ResourceChildrenPanel: (
    await import("@pod/components/ResourceChildrenPanel/ResourceChildrenPanel")
  ).ResourceChildrenPanel,
}));
vi.mock("@pod/services/common", () => ({
  createResourceRelation: vi.fn(),
  fetchRelationResource: vi.fn(),
  deleteRelationResource: vi.fn(),
  modifyRelationResource: vi.fn(),
  orderRelationResource: vi.fn(),
  uploadFile: vi.fn(),
}));

function inputValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}
async function click(element: HTMLElement) {
  await act(async () => element.click());
}
const nameInput = (host: HTMLElement) =>
  host.querySelector<HTMLInputElement>("form input[required]")!;
const submit = (host: HTMLElement) =>
  host.querySelector<HTMLButtonElement>('form button[type="submit"]')!;
const openColors = (host: HTMLElement) =>
  host.querySelector<HTMLButtonElement>('form button[aria-label="nativeLibrary.colors"]')!;
const popupAdd = () =>
  Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(
    (button) => button.textContent === "nativeLibrary.addColor",
  )!;

async function setup(Component: typeof SingleColor) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.mocked(fetchRelationResource)
    .mockReset()
    .mockResolvedValue({ code: 1, data: { rows: [], total: 0 }, msg: "success", time: "" });
  vi.mocked(createResourceRelation)
    .mockReset()
    .mockResolvedValue({} as Awaited<ReturnType<typeof createResourceRelation>>);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  await act(async () => root.render(<Component categoryId={7} />));
  return {
    host,
    async cleanup() {
      await act(async () => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    },
  };
}

it("multicolor popover can add three colors naturally, save, and add again while refresh is outstanding", async () => {
  const { host, cleanup } = await setup(Multicolor);
  try {
    await click(openColors(host));
    await click(popupAdd());
    const firstRow = document.querySelector<HTMLElement>("[data-color-list-row]")!;
    expect(firstRow.classList.contains("relative")).toBe(true);
    expect(firstRow.querySelector("[data-color-drag-handle]")).not.toBeNull();
    expect(firstRow.contains(popupAdd())).toBe(false);
    await click(popupAdd());
    await click(popupAdd());
    expect(document.querySelectorAll("[data-color-list-row]")).toHaveLength(3);
    await act(async () => inputValue(nameInput(host), "Palette 1"));
    let completeRefresh!: (value: Awaited<ReturnType<typeof fetchRelationResource>>) => void;
    vi.mocked(fetchRelationResource).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          completeRefresh = resolve;
        }),
    );
    await click(submit(host));
    expect(createResourceRelation).toHaveBeenCalledWith(
      expect.objectContaining({
        relation_id: 7,
        name: "Palette 1",
        color: "#ffffff,#ffffff,#ffffff",
      }),
    );
    expect(nameInput(host).value).toBe("");
    expect(openColors(host).closest("[inert]")).toBeNull();
    await act(async () =>
      document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
    );
    await click(openColors(host));
    await click(popupAdd());
    await click(popupAdd());
    expect(document.querySelectorAll("[data-color-list-row]")).toHaveLength(2);
    await act(async () => inputValue(nameInput(host), "Palette 2"));
    await act(async () =>
      completeRefresh({ code: 1, data: { rows: [], total: 0 }, msg: "success", time: "" }),
    );
    await click(submit(host));
    expect(createResourceRelation).toHaveBeenCalledTimes(2);
    expect(createResourceRelation).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "Palette 2", color: "#ffffff,#ffffff" }),
    );
  } finally {
    await cleanup();
  }
});

it("single color picker resets and can submit a second chosen color", async () => {
  const { host, cleanup } = await setup(SingleColor);
  try {
    for (const hex of ["112233", "445566"]) {
      await click(openColors(host));
      const input = document.querySelector<HTMLInputElement>(".ant-color-picker-hex-input input")!;
      expect(input).not.toBeNull();
      await act(async () => inputValue(input, hex));
      expect(nameInput(host).value.toLowerCase()).toBe("#" + hex);
      await click(submit(host));
      expect(createResourceRelation).toHaveBeenLastCalledWith(
        expect.objectContaining({ color: "#" + hex, name: "#" + hex }),
      );
      expect(nameInput(host).value).toBe("");
      expect(openColors(host).closest("[inert]")).toBeNull();
      await act(async () =>
        document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
      );
    }
    expect(createResourceRelation).toHaveBeenCalledTimes(2);
  } finally {
    await cleanup();
  }
});

it("uses the requested simplified menu labels for both resource groups", () => {
  expect(coreMessages["nav.colors"][0]).toBe("颜色类别");
  expect(coreMessages["nav.multicolor"][0]).toBe("彩色类别");
});

// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import NewProductForm from "./form";
const mocks = vi.hoisted(() => ({ create: vi.fn(), push: vi.fn() }));
vi.mock("../../actions", () => ({ createCatalogDraft: mocks.create }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("next-intl", () => ({ useLocale: () => "ar" }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "dark" }));
vi.mock("../thumbnail", () => ({ default: () => null }));
vi.mock("@/components/admin/media-upload", () => ({ default: () => null }));
it("new product validates required category, supports 3 levels in RTL, and submits only selected leaf ID", async () => {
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
  const categories = [
    { id: 1, name: "Root", parentId: 0 },
    { id: 2, name: "Child", parentId: 1 },
    { id: 3, name: "Leaf", parentId: 2 },
  ];
  const item = (label: string) =>
    [...document.querySelectorAll<HTMLElement>(".ant-cascader-menu-item")].find(
      (el) => el.textContent?.trim() === label,
    )!;
  try {
    mocks.create.mockResolvedValue({ ok: true, data: 55 });
    await act(async () => root.render(<NewProductForm categories={categories} />));
    const form = host.querySelector("form")!;
    expect(form.querySelectorAll("[data-required-mark]")).toHaveLength(2);
    expect(
      form
        .querySelector('input[name="name"]')
        ?.closest("label")
        ?.querySelector("[data-required-mark]"),
    ).not.toBeNull();
    expect(
      form
        .querySelector('input[name="slug"]')
        ?.closest("label")
        ?.querySelector("[data-required-mark]"),
    ).toBeNull();
    expect(
      form
        .querySelector('input[name="pictureUrl"]')
        ?.closest("label")
        ?.querySelector("[data-required-mark]"),
    ).toBeNull();
    expect(form.textContent).not.toContain("(اختياري)");
    expect(form.querySelectorAll("[data-localized-text-input] .ant-select")).toHaveLength(1);
    expect(
      form
        .querySelector("[data-localized-page-language]")
        ?.closest("[data-localized-text-input]")
        ?.querySelector("input[name=name]"),
    ).not.toBeNull();
    const name = form.querySelector<HTMLInputElement>('input[name="name"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        name,
        "sample",
      );
      name.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => form.requestSubmit());
    expect(mocks.create).not.toHaveBeenCalled();
    expect(host.querySelector('[aria-invalid="true"]')).not.toBeNull();
    expect(host.querySelector(".ant-select-rtl")).not.toBeNull();
    await act(async () =>
      host
        .querySelector(".ant-cascader")!
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
    );
    await act(async () => item("Root").click());
    await act(async () => item("Child").click());
    await act(async () => item("Leaf").click());
    expect(new FormData(form).get("category")).toBe("3");
    expect(host.textContent).toContain("Root / Child / Leaf");
    await act(async () => form.requestSubmit());
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: 3, name: "sample" }),
    );
    expect(mocks.push).toHaveBeenCalledWith("/admin/products/55");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import DynamicTabsEditor from "./dynamic-tabs-editor";
import type { DynamicProductTab } from "@/types/product";
vi.mock("next-intl", () => ({ useLocale: () => "en" }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "dark" }));
vi.mock("../dynamic-details/page-select", () => ({
  default: ({ value }: { value: number }) => <span>{value}</span>,
}));
it("shows actual access paths, edits only a tab slug, and blocks invalid or repeated paths", async () => {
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
  const pageId = 314;
  const initial = [
    { slug: "overview", label: "同名概述", pageId },
    { slug: "specs", label: "同名概述", pageId },
    { slug: "section-old", label: "同名概述", pageId },
  ];
  const change = vi.fn();
  function Controlled() {
    const [tabs, set] = useState<DynamicProductTab[]>(initial);
    return (
      <form>
        <DynamicTabsEditor
          tabs={tabs}
          pages={[]}
          disabled={false}
          onChange={(next) => {
            change(next);
            set(next);
          }}
        />
      </form>
    );
  }
  const inputs = () =>
    Array.from(host.querySelectorAll<HTMLInputElement>("input[data-dynamic-tab-path]"));
  async function edit(index: number, value: string) {
    await act(async () => {
      const input = inputs()[index];
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  try {
    await act(async () => root.render(<Controlled />));
    expect(inputs().map((i) => i.value)).toEqual(["/", "/specs", "/section-old"]);
    expect(
      [...host.querySelectorAll("[data-dynamic-tab-row]")].every(
        (row) => row.querySelectorAll("[data-required-mark]").length === 3,
      ),
    ).toBe(true);
    expect(inputs().every((i) => i.checkValidity())).toBe(true);
    await edit(2, "/camera");
    expect(change).toHaveBeenLastCalledWith([
      initial[0],
      initial[1],
      { ...initial[2], slug: "camera" },
    ]);
    expect(inputs()[2].value).toBe("/camera");
    await edit(2, "/specs");
    expect(inputs()[1].checkValidity()).toBe(false);
    expect(inputs()[2].checkValidity()).toBe(false);
    expect(inputs()[2].getAttribute("aria-invalid")).toBe("true");
    await edit(2, "/buy");
    expect(inputs()[1].checkValidity()).toBe(true);
    expect(inputs()[2].checkValidity()).toBe(false);
    await edit(2, "/a/b");
    expect(inputs()[2].checkValidity()).toBe(false);
    await edit(2, "/camera-two");
    expect(inputs().every((i) => i.checkValidity())).toBe(true);
    expect(inputs()[2].value).toBe("/camera-two");
    expect(change.mock.lastCall?.[0][2].label).toBe("同名概述");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

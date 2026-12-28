// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { LayoutHeroCategoryItemType } from "@/enums/layout";
import CategoryBar from "./hero-category-bar";

vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/contexts/home-commerce-context", () => ({ useHomeCommerce: () => null }));

it("aligns categories without an arrow to the identical logical start padding while preserving interactivity", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <CategoryBar
          categories={[
            {
              id: 1,
              name: "手机",
              children: [
                {
                  id: 1,
                  associatedId: 1,
                  name: "商品",
                  pictureUrl: "/logo.png",
                  type: LayoutHeroCategoryItemType.PRODUCT,
                  categoryId: 1,
                  parentCategoryId: null,
                },
              ],
            },
            { id: 5, name: "出行 穿戴", children: [] },
          ]}
        />,
      ),
    );
    const button = host.querySelector("button")!;
    const inactive = host.querySelector("ul > li > span")!;
    expect(inactive.textContent).toBe("出行 穿戴");
    for (const className of ["px-[18px]", "w-full", "text-start", "h-[42px]", "text-sm"]) {
      expect(button.classList.contains(className)).toBe(true);
      expect(inactive.classList.contains(className)).toBe(true);
    }
    expect(inactive.querySelector("svg")).toBeNull();
    expect(button.querySelector("svg")).not.toBeNull();
    expect(inactive.hasAttribute("tabindex")).toBe(false);
    expect(host.querySelectorAll("ul")).toHaveLength(1);
    await act(async () => button.click());
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(host.querySelectorAll("ul")).toHaveLength(2);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

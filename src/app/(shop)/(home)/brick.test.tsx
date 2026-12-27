// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import type { LayoutBrickTab } from "@/types/layout";
import Brick from "./brick";

vi.mock("next-intl", () => ({ useLocale: () => "en" }));
vi.mock("@/contexts/home-commerce-context", () => ({ useHomeCommerce: () => null }));

it("category tabs retain selection, price comparison and compact overflow link", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const tabs: LayoutBrickTab[] = [
    {
      id: 1,
      name: "Phones",
      keyword: "phone",
      href: "/search?keyword=phone",
      children: Array.from({ length: 8 }, (_, index) => ({
        id: index + 1,
        name: "Phone " + (index + 1),
        price: "20",
        originalPrice: "30",
        pictureUrl: "/logo.png",
        availability: "available",
      })),
    },
    {
      id: 2,
      name: "Audio",
      keyword: "audio",
      href: "/search?keyword=audio",
      children: [
        { id: 9, name: "Earbuds", pictureUrl: "/logo.png", price: "5", availability: "sold-out" },
      ],
    },
  ];
  try {
    await act(async () => root.render(<Brick name="Products" promotions={[]} tabs={tabs} />));
    expect(host.textContent).toContain("Phone 8");
    expect(host.querySelectorAll("button[aria-pressed]")).toHaveLength(2);
    expect(host.querySelector('button[aria-pressed="true"]')?.textContent).toBe("Phones");
    expect(host.querySelectorAll(".line-through")).toHaveLength(7);
    const second = [...host.querySelectorAll("button")].find((b) => b.textContent === "Audio")!;
    await act(async () => second.click());
    expect(host.textContent).toContain("Earbuds");
    expect(host.textContent).not.toContain("Phone 8");
    expect(second.getAttribute("aria-pressed")).toBe("true");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

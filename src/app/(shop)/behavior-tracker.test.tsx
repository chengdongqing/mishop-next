// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";

const state = vi.hoisted(() => ({
  pathname: "/search",
  query: "15",
  optIn: true,
  userId: 1 as number | null,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => state.pathname,
  useSearchParams: () => new URLSearchParams({ q: state.query }),
}));
vi.mock("@/contexts/user-info-context", () => ({
  useUserInfo: () => (state.userId === null ? null : { id: state.userId }),
}));
import BehaviorTracker from "./behavior-tracker";

it("only the clicked keyword-result card creates a search-specific click; neither impressions nor nav/thumbnail clicks do", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const posts: { eventType: string; page?: string; eventKey: string }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url, input?: RequestInit) => {
      if (input?.method === "POST") posts.push(JSON.parse(String(input.body)));
      return { ok: true, json: async () => ({ enabled: state.optIn }) };
    }),
  );
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const click = (element: Element) => {
    const event = new MouseEvent("click", { bubbles: true, cancelable: true });
    event.preventDefault(); // avoid JSdom navigation (like a client-side router link)
    element.dispatchEvent(event);
  };
  try {
    await act(async () =>
      root.render(
        <>
          <BehaviorTracker />
          <a href="/products/15" data-keyword-search-result="true">
            <span>Fifteen</span>
          </a>
          <a href="/products/150" data-keyword-search-result="true">
            One fifty
          </a>
          <a href="/products/1">Navbar</a>
          <button type="button">Thumbnail</button>
        </>,
      ),
    );
    expect(posts.map((row) => row.eventType)).toEqual(["page_view", "search"]);
    click(host.querySelector("button")!);
    click(host.querySelector("a:not([data-keyword-search-result])")!);
    click(host.querySelector("a[data-keyword-search-result] span")!);
    expect(
      posts
        .filter((row) => row.eventType.endsWith("click"))
        .map(({ eventType, page }) => ({ eventType, page })),
    ).toEqual([
      { eventType: "product_click", page: "/products/1" },
      { eventType: "search_result_click", page: "/products/15" },
    ]);
    expect(JSON.stringify(posts)).not.toContain('"q"');
    expect(posts.every((r) => !r.page?.includes("?"))).toBe(true);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

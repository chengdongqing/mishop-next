// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { CollectionRows } from "./collection-loading";
import { RouteLoadingScope, useRouteLoading } from "@/components/ui/pagination/route-loading";

it("keeps the real table header and toolbar while route data is in flight", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  let finish!: () => void;
  const request = new Promise<void>((resolve) => {
    finish = resolve;
  });
  function List() {
    const loading = useRouteLoading()!;
    return (
      <>
        <button
          onClick={() =>
            loading.start(async () => {
              await request;
            })
          }
        >
          Next page
        </button>
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Price</th>
            </tr>
          </thead>
          <CollectionRows columns={2} count={2}>
            <tr>
              <td>Real product</td>
              <td>12</td>
            </tr>
          </CollectionRows>
        </table>
      </>
    );
  }
  try {
    await act(async () =>
      root.render(
        <RouteLoadingScope>
          <List />
        </RouteLoadingScope>,
      ),
    );
    const header = host.querySelector("thead");
    const toolbar = host.querySelector("button");
    await act(async () => toolbar!.click());
    expect(host.querySelector("thead")).toBe(header);
    expect(host.querySelector("button")).toBe(toolbar);
    expect(host.querySelector("tbody")?.getAttribute("aria-busy")).toBe("true");
    expect(host.textContent).not.toContain("Real product");
    await act(async () => finish());
    expect(host.querySelector("tbody")?.hasAttribute("aria-busy")).toBe(false);
    expect(host.textContent).toContain("Real product");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

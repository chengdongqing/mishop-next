// @vitest-environment jsdom
import { Activity, act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import ProductThumbnail, { ProductThumbnailLoading } from "./thumbnail";

vi.mock("next/image", () => ({
  default: ({ src }: { src: string }) => <img src={src} alt="" />,
}));

it("keeps the selected real thumbnail through the detail skeleton while retaining the list", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const view = (active: boolean) => (
    <>
      <Activity mode={active ? "hidden" : "visible"}>
        <ProductThumbnail
          src="/test-42.png"
          large
          transitionProductId={42}
          rememberTransitionSource
        />
        <ProductThumbnail src="/test-43.png" transitionProductId={43} rememberTransitionSource />
      </Activity>
      {active && (
        <div data-loading="">
          <ProductThumbnailLoading productId={42} fallback={<span data-empty="" />} />
        </div>
      )}
    </>
  );
  try {
    await act(async () => root.render(view(false)));
    await act(async () => root.render(view(true)));
    expect(host.querySelector("[data-loading] img")?.getAttribute("src")).toBe("/test-42.png");
    await act(async () =>
      root.render(<ProductThumbnailLoading productId={99} fallback={<span data-empty="" />} />),
    );
    expect(host.querySelector("[data-empty]")).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

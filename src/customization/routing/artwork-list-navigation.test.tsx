// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { ListDetailFlow } from "@/components/ui/list-detail-flow";
import { useNavigate, useParams } from "./navigation";

const route = vi.hoisted(() => ({
  pathname: "/admin/customization/artworks",
  slot: null as string | null,
  params: {} as Record<string, string>,
  router: { push: vi.fn(), replace: vi.fn(), back: vi.fn() },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => route.router,
  usePathname: () => route.pathname,
  useParams: () => route.params,
  useSearchParams: () => new URLSearchParams(),
  useSelectedLayoutSegment: () => route.slot,
}));

function Editor() {
  const navigate = useNavigate();
  const params = useParams();
  return (
    <>
      <p data-params>
        {params.artworkId}:{params.layerId}
      </p>
      <button onClick={() => navigate("76")}>Layer</button>
      <button onClick={() => navigate("/artworks", { replace: true })}>Close</button>
    </>
  );
}

it("normalizes intercepted artwork IDs and replaces layer history so close returns to the original library", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const render = () =>
    act(async () =>
      root.render(
        <ListDetailFlow detail={<Editor />}>
          <div>Library</div>
        </ListDetailFlow>,
      ),
    );
  try {
    await render();
    route.pathname = "/admin/customization/artworks/123";
    route.slot = "123";
    route.params = { artworkId: "(.)".repeat(330) + "123" };
    await render();
    expect(host.querySelector("[data-params]")?.textContent).toBe("123:");
    await act(async () => host.querySelector("button")!.click());
    expect(route.router.replace).toHaveBeenLastCalledWith("/admin/customization/artworks/123/76", {
      scroll: false,
    });
    expect(route.router.push).not.toHaveBeenCalled();

    route.pathname = "/admin/customization/artworks/123/76";
    route.params = { artworkId: "(.)".repeat(330) + "123", layerId: "(.)76" };
    await render();
    expect(host.querySelector("[data-params]")?.textContent).toBe("123:76");
    await act(async () => host.querySelectorAll("button")[1].click());
    expect(route.router.back).toHaveBeenCalledTimes(1);

    route.pathname = "/admin/customization/artworks";
    route.slot = null;
    route.params = {};
    await render();
    expect(host.querySelector("[data-params]")).toBeNull();
    expect(host.textContent).toBe("Library");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

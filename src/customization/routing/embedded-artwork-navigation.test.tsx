// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import {
  EmbeddedArtworkNavigationProvider,
  useLocation,
  useNavigate,
  useParams,
} from "./navigation";
const next = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => next,
  usePathname: () => "/admin/customization/customized-products/66",
  useParams: () => ({ id: "66" }),
  useSearchParams: () => new URLSearchParams(),
}));
it("routes existing shared editor hooks within the full-screen modal without changing the host detail URL", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const localNavigate = vi.fn();
  function Harness() {
    const params = useParams(),
      location = useLocation(),
      navigate = useNavigate();
    return (
      <button onClick={() => navigate("76")}>
        {params.artworkId}:{params.layerId}:{location.pathname}
      </button>
    );
  }
  try {
    await act(async () =>
      root.render(
        <EmbeddedArtworkNavigationProvider
          value={{
            params: { id: "66", artworkId: "123", layerId: "75" },
            pathname: "/campaigns/66/artworks/123/75",
            navigate: localNavigate,
          }}
        >
          <Harness />
        </EmbeddedArtworkNavigationProvider>,
      ),
    );
    expect(host.textContent).toBe("123:75:/campaigns/66/artworks/123/75");
    await act(async () => host.querySelector("button")!.click());
    expect(localNavigate).toHaveBeenCalledWith("76", undefined);
    expect(next.push).not.toHaveBeenCalled();
    expect(next.replace).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

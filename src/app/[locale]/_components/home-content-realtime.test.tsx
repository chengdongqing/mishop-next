// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import HomeContentRealtime from "./home-content-realtime";
import { useRealtimeInvalidation } from "@/hooks/use-realtime-invalidation";

const { router } = vi.hoisted(() => ({ router: { refresh: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/hooks/use-realtime-invalidation", () => ({ useRealtimeInvalidation: vi.fn() }));

it("keeps SSR content as the initial frame, refreshing only on storefront invalidation", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(<HomeContentRealtime />));
    const [topic, refresh, options] = vi.mocked(useRealtimeInvalidation).mock.lastCall!;
    expect(topic).toBe("storefront");
    expect(options?.initial).toBe(false);
    expect(router.refresh).not.toHaveBeenCalled();
    await act(async () => {
      // A second invalidation during the transition shares the same request.
      const first = refresh();
      expect(refresh()).toBe(first);
    });
    expect(router.refresh).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

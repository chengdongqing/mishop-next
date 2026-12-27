// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { useDraftArtworkDetails } from "./draft-artwork-details";
import type { PresentationArtwork } from "@/modules/customization/product-presentation-model";
const requests = vi.hoisted(() => vi.fn());
vi.mock("@/services/customization-bindings", () => ({
  readCustomizationDraftArtworkDetails: requests,
}));

const artwork = (id: number): PresentationArtwork => ({
  id,
  name: "Art " + id,
  width: 50,
  height: 80,
  templates: [{ id: 1, name: "Front" }],
});
it("loads unsaved draft details, ignores stale selections, and does not automatically save anything", async () => {
  const resolves = new Map<
    number,
    (value: { ok: true; artworks: PresentationArtwork[] }) => void
  >();
  requests.mockImplementation(
    (_productId: number, ids: number[]) =>
      new Promise((resolve) => resolves.set(ids.at(-1)!, resolve)),
  );
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  function Harness({ ids }: { ids: number[] }) {
    const details = useDraftArtworkDetails(20, ids, [], true);
    return (
      <span>
        {details.status}:{details.artworks.map((d) => d.name).join(",")}
      </span>
    );
  }
  try {
    await act(async () => root.render(<Harness ids={[7]} />));
    expect(host.textContent).toBe("loading:");
    await act(async () => root.render(<Harness ids={[8]} />));
    await act(async () => resolves.get(7)!({ ok: true, artworks: [artwork(7)] }));
    expect(host.textContent).toBe("loading:");
    await act(async () => resolves.get(8)!({ ok: true, artworks: [artwork(8)] }));
    expect(host.textContent).toBe("ready:Art 8");
    await act(async () => root.render(<Harness ids={[8, 9]} />));
    expect(host.textContent).toBe("loading:");
    await act(async () => resolves.get(9)!({ ok: true, artworks: [artwork(8), artwork(9)] }));
    expect(host.textContent).toBe("ready:Art 8,Art 9");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("after actual editor save refreshes just that design and retains the other selected artwork", async () => {
  requests.mockReset();
  requests.mockResolvedValue({
    ok: true,
    artworks: [{ ...artwork(7), name: "Saved design", width: 65 }],
  });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  function Harness() {
    const details = useDraftArtworkDetails(20, [7, 8], [artwork(7), artwork(8)], true);
    return (
      <button onClick={() => void details.refreshArtwork(7)}>
        {details.status}:{details.artworks.map((a) => a.name).join(",")}
      </button>
    );
  }
  try {
    await act(async () => root.render(<Harness />));
    expect(host.textContent).toBe("ready:Art 7,Art 8");
    await act(async () => host.querySelector("button")!.click());
    expect(requests).toHaveBeenCalledExactlyOnceWith(20, [7]);
    expect(host.textContent).toBe("ready:Saved design,Art 8");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

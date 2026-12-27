// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { useArtworks } from "./useArtworks";
import type { IArtwork } from "@pod/types/artwork";
import type { ICampaign, ICampaignProduct } from "@pod/types/campaign";
const normalize = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@pod/utils/artwork/normalizeArtwork", () => ({ default: normalize }));
vi.mock("@pod/services/artwork", () => ({ fetchArtwork: vi.fn() }));
it("preserves an unaffected actual renderer object on save and normalizes only changed artwork", async () => {
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const source = (id: number, name: string) => ({ id, name, templates: [] }) as unknown as IArtwork;
  const campaign = { id: 44 } as ICampaign;
  function product(name: string) {
    return {
      print: [{ template_config: source(1, name) }, { template_config: source(2, "Other") }],
    } as ICampaignProduct;
  }
  let rendered: IArtwork[] = [];
  function Harness({ item }: { item: ICampaignProduct }) {
    [rendered] = useArtworks(campaign, item, true, true);
    return null;
  }
  try {
    await act(async () => root.render(<Harness item={product("Old")} />));
    const first = rendered[0],
      second = rendered[1];
    expect(normalize).toHaveBeenCalledTimes(2);
    await act(async () => root.render(<Harness item={product("Saved")} />));
    expect(rendered[0]).not.toBe(first);
    expect(rendered[0].name).toBe("Saved");
    expect(rendered[1]).toBe(second);
    expect(normalize).toHaveBeenCalledTimes(3);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

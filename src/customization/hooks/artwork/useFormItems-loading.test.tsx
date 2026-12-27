// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vite-plus/test";
import useFormItems from "./useFormItems";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import type { LayerEmitValues } from "@pod/contexts/front/FormContext";
import type { EventEmitter } from "ahooks/lib/useEventEmitter";
import { LayerType } from "@pod/enums/layer";
it("marks only new scoped template data pending; same layer form changes retain readiness", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  const artwork = { id: 1, templates: [{}], clipart_categories: [] } as unknown as IArtwork;
  // Empty visible layer list produces a real completed empty form. A real form
  // session must distinguish this from the initial async not-yet-built state.
  const a = [] as IArtworkLayer[],
    b = [{ type: LayerType.TEXT, visible: false }] as IArtworkLayer[];
  const emitter = {} as EventEmitter<LayerEmitValues>;
  const seen: boolean[] = [];
  function Probe({ layers, edit }: { layers: IArtworkLayer[]; edit: string }) {
    const [{ ready }] = useFormItems(artwork, layers, false, "ltr", emitter, true);
    seen.push(ready);
    return <div data-ready={String(ready)}>{edit}</div>;
  }
  try {
    await act(async () => root.render(<Probe layers={a} edit="initial" />));
    expect(seen[0]).toBe(false);
    expect(host.firstElementChild?.getAttribute("data-ready")).toBe("true");
    seen.length = 0;
    await act(async () => root.render(<Probe layers={a} edit="changed input" />));
    expect(seen.every(Boolean)).toBe(true);
    seen.length = 0;
    await act(async () => root.render(<Probe layers={b} edit="new template" />));
    expect(seen[0]).toBe(false);
    expect(host.firstElementChild?.getAttribute("data-ready")).toBe("true");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

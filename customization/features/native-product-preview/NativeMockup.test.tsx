// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import NativeMockup from "./NativeMockup";
import type { NativeMockupComposition } from "@/modules/customization/native-mockup";

it("large and thumbnail render one artwork SVG source via use, each mask has its own id, and one observer is cleaned up", async () => {
  const observe = vi.fn(),
    disconnect = vi.fn();
  const observerConstructor = vi.fn();
  class Observer {
    constructor() {
      observerConstructor();
    }
    observe = observe;
    disconnect = disconnect;
  }
  class ValidImage {
    complete = true;
    naturalWidth = 100;
    naturalHeight = 100;
    onload = null;
    onerror = null;
    src = "";
    async decode() {}
  }
  vi.stubGlobal("MutationObserver", Observer);
  vi.stubGlobal("Image", ValidImage);
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const source = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  source.id = "artwork_51";
  source.setAttribute("viewBox", "0 0 100 100");
  Object.defineProperty(source, "viewBox", { value: { baseVal: { width: 100, height: 100 } } });
  const host = document.createElement("div");
  document.body.append(source, host);
  const root = createRoot(host);
  const composition: NativeMockupComposition = {
    id: 1,
    name: "front",
    width: 100,
    height: 100,
    imageUrl: "/base.png",
    skuIds: [7],
    layers: [
      {
        id: 1,
        artworkId: 51,
        left: 0,
        top: 0,
        width: 40,
        height: 50,
        angle: 0,
        opacity: 1,
        originX: "left",
        originY: "top",
        mask: { left: 2, top: 2, width: 30, height: 40 },
      },
    ],
  };
  try {
    await act(() =>
      root.render(
        <>
          <NativeMockup composition={composition} skuId={7} />
          <NativeMockup composition={composition} skuId={7} thumbnail />
        </>,
      ),
    );
    expect([...host.querySelectorAll("use")].map((n) => n.getAttribute("href"))).toEqual([
      "#artwork_51",
      "#artwork_51",
    ]);
    expect(document.querySelectorAll("#artwork_51")).toHaveLength(1);
    const masks = [...host.querySelectorAll("clipPath")].map((n) => n.id);
    expect(new Set(masks).size).toBe(2);
    expect(observerConstructor).toHaveBeenCalledOnce();
    expect(observe).toHaveBeenCalledOnce();
  } finally {
    await act(() => root.unmount());
    host.remove();
    source.remove();
    vi.unstubAllGlobals();
  }
  expect(disconnect).toHaveBeenCalledOnce();
});

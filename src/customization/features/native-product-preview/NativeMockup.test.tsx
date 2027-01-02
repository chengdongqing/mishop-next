// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import NativeMockup from "./NativeMockup";
import { ArtworkEngineContext } from "@/contexts/artwork-engine";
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
  const draftSource = source.cloneNode(true) as SVGSVGElement;
  draftSource.id = "artwork_51_live";
  Object.defineProperty(draftSource, "viewBox", {
    value: { baseVal: { width: 100, height: 100 } },
  });
  const host = document.createElement("div");
  document.body.append(source, draftSource, host);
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
    await act(async () =>
      root.render(
        <ArtworkEngineContext.Provider value="svg">
          <NativeMockup composition={composition} skuId={7} />
          <NativeMockup composition={composition} skuId={7} thumbnail />
          <NativeMockup composition={composition} skuId={7} draftArtworkId={51} />
        </ArtworkEngineContext.Provider>,
      ),
    );
    expect([...host.querySelectorAll("use")].map((n) => n.getAttribute("href"))).toEqual([
      "#artwork_51",
      "#artwork_51",
      "#artwork_51_live",
    ]);
    expect(document.querySelectorAll("#artwork_51")).toHaveLength(1);
    // RenderLattice adds an explicit layer-boundary clip as well as the
    // authored local mask, both uniquely scoped to each live SVG surface.
    const clips = [...host.querySelectorAll("clipPath")];
    const masks = clips.filter((n) =>
      n.querySelector('rect[x="2"][y="2"][width="30"][height="40"]'),
    );
    expect(masks).toHaveLength(3);
    expect(new Set(clips.map((n) => n.id)).size).toBe(clips.length);
    expect(clips).toHaveLength(6);
    expect(observerConstructor).toHaveBeenCalledOnce();
    expect(observe).toHaveBeenCalledOnce();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    source.remove();
    draftSource.remove();
    vi.unstubAllGlobals();
  }
  expect(disconnect).toHaveBeenCalledOnce();
});

it("pending mockup and thumbnail are skeletons at the real aspect, never waiting messages, and invalid asset is a real alert", async () => {
  const instances: PendingImage[] = [];
  class PendingImage {
    complete = false;
    naturalWidth = 0;
    naturalHeight = 0;
    src = "";
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor() {
      instances.push(this);
    }
    async decode() {}
  }
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("Image", PendingImage);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  const composition: NativeMockupComposition = {
    id: 9,
    name: "Proof",
    imageUrl: "/actual.png",
    width: 120,
    height: 80,
    skuIds: [7],
    layers: [
      {
        id: 1,
        artworkId: 9,
        left: 0,
        top: 0,
        width: 20,
        height: 20,
        originX: "left",
        originY: "top",
        angle: 0,
        opacity: 1,
      },
    ],
  };
  try {
    await act(async () =>
      root.render(
        <>
          <NativeMockup composition={composition} skuId={7} />
          <NativeMockup composition={composition} skuId={7} thumbnail />
        </>,
      ),
    );
    const skeletons = host.querySelectorAll<HTMLElement>("[data-native-mockup-skeleton]");
    expect(skeletons).toHaveLength(2);
    expect(host.querySelectorAll("[data-preview-loading-shimmer]")).toHaveLength(2);
    expect(skeletons[0].getAttribute("aria-busy")).toBe("true");
    expect(skeletons[0].getAttribute("aria-label")).toBeTruthy();
    expect(skeletons[0].textContent).toBe("");
    expect(skeletons[0].parentElement?.style.aspectRatio).toBe("120 / 80");
    expect(host.textContent).not.toContain("等待");
    await act(async () => {
      for (const image of instances) {
        image.naturalWidth = 120;
        image.naturalHeight = 80;
        image.onload?.();
      }
    });
    expect(
      host.querySelector('[data-mockup-readiness="artwork-loading"] [data-native-mockup-skeleton]'),
    ).not.toBeNull();
    expect(host.textContent).not.toContain("等待实时设计");
    await act(async () =>
      root.render(
        <NativeMockup composition={{ ...composition, imageUrl: "/missing.png" }} skuId={7} />,
      ),
    );
    await act(async () => instances[instances.length - 1].onerror?.());
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("模型图片不可用");
    expect(host.querySelector("[data-native-mockup-skeleton]")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

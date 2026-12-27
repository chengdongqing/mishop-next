// @vitest-environment jsdom
import { expect, it, vi } from "vite-plus/test";
import { observeGalleryVisibility } from "./gallery-visibility";
it("uses one observer for visible compositions, and releases it when the strip unmounts", () => {
  const construct = vi.fn(),
    observe = vi.fn(),
    unobserve = vi.fn(),
    disconnect = vi.fn();
  let notify!: (entries: { target: Element; isIntersecting: boolean }[]) => void;
  class Observer {
    constructor(callback: typeof notify) {
      construct();
      notify = callback;
    }
    observe = observe;
    unobserve = unobserve;
    disconnect = disconnect;
  }
  vi.stubGlobal("IntersectionObserver", Observer);
  const first = document.createElement("button"),
    second = document.createElement("button");
  const a = vi.fn(),
    b = vi.fn();
  const closeA = observeGalleryVisibility(first, a),
    closeB = observeGalleryVisibility(second, b);
  try {
    expect(construct).toHaveBeenCalledOnce();
    expect(observe).toHaveBeenCalledTimes(2);
    notify([
      { target: first, isIntersecting: true },
      { target: second, isIntersecting: false },
    ]);
    expect(a).toHaveBeenCalledWith(true);
    expect(b).toHaveBeenCalledWith(false);
  } finally {
    closeA();
    closeB();
    vi.unstubAllGlobals();
  }
  expect(unobserve).toHaveBeenCalledTimes(2);
  expect(disconnect).toHaveBeenCalledOnce();
});

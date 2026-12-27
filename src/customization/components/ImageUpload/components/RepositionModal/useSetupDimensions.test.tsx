// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import type { IArtworkLayer } from "@pod/types/artwork";
import { useLoadedImage, useSetupDimensions } from "./useSetupDimensions";
const requests = vi.hoisted(
  () =>
    new Map<
      string,
      {
        resolve: (image: HTMLImageElement) => void;
        reject: (reason: Error) => void;
      }
    >(),
);
vi.mock("@pod/utils/file", () => ({
  loadImage: (url: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      requests.set(url, { resolve, reject });
    }),
}));
const fixture = (url: string) =>
  ({
    __uploaded_url: url,
    tools: { width: 100, height: 100, left: 0, top: 0, angle: 0 },
  }) as IArtworkLayer;
function image(width: number, height: number) {
  const img = document.createElement("img");
  img.width = width;
  img.height = height;
  return img;
}
it("ignores an older image after the layer changes, and initializes the current geometry once", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div");
  const root = createRoot(host);
  const old = fixture("old");
  const fresh = fixture("fresh");
  const changed = vi.fn();
  function Harness({ layer }: { layer: IArtworkLayer }) {
    useSetupDimensions(layer, true, changed);
    return null;
  }
  try {
    await act(async () => root.render(<Harness layer={old} />));
    await act(async () => root.render(<Harness layer={fresh} />));
    await act(async () => requests.get("old")!.resolve(image(200, 100)));
    expect(old.tools.__width).toBeUndefined();
    await act(async () => requests.get("fresh")!.resolve(image(100, 200)));
    expect(fresh.tools).toMatchObject({ __width: 100, __height: 200, __left: 0, __top: -50 });
    expect(changed).toHaveBeenCalledOnce();
  } finally {
    await act(async () => root.unmount());
  }
});

it("does not keep a previous preview visible when a new source fails", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div");
  const root = createRoot(host);
  function Harness({ url }: { url: string }) {
    const loaded = useLoadedImage(url);
    return <span>{loaded?.width ?? "pending"}</span>;
  }
  try {
    await act(async () => root.render(<Harness url="first" />));
    await act(async () => requests.get("first")!.resolve(image(8, 4)));
    expect(host.textContent).toBe("8");
    await act(async () => root.render(<Harness url="second" />));
    expect(host.textContent).toBe("pending");
    await act(async () => requests.get("second")!.reject(Error("fixture decode failure")));
    expect(host.textContent).toBe("pending");
  } finally {
    await act(async () => root.unmount());
  }
});

"use client";

import { useEffect, useRef, useState } from "react";
import { captureParticlePreview } from "./preview-capture";
import { sampleSource as raster, sampleDimensions, startParticles } from "particle-lattice";

async function loadSample(image: HTMLImageElement, signal: AbortSignal) {
  const direct = raster(image);
  if (direct) return direct;
  // Only use the existing catalog image and Next's existing optimized image
  // endpoint. No additional arbitrary-URL proxy or image upload is introduced.
  const source = new URL(image.currentSrc || image.src, location.href);
  if (!/^https?:$/.test(source.protocol) || source.origin === location.origin) return null;
  const safe = new Image();
  safe.crossOrigin = "anonymous";
  safe.src = source.href;
  try {
    await safe.decode();
    if (!signal.aborted) {
      const data = raster(safe);
      if (data) return data;
    }
  } catch {
    /* CDN can reject anonymous access */
  }
  if (signal.aborted) return null;
  const optimized = new Image();
  optimized.src = `/_next/image?url=${encodeURIComponent(source.href)}&w=640&q=75`;
  try {
    await optimized.decode();
    return signal.aborted ? null : raster(optimized);
  } catch {
    return null;
  }
}

/** Read only the fully composed purchase gallery. No incomplete mockup or
 * provisional catalog image is ever sampled or revealed. */
function finalMedia(section: HTMLElement) {
  const gallery = section.querySelector<HTMLElement>(
    "[data-gallery-main]:not([data-gallery-loading])",
  );
  if (!gallery) return null;
  const slide = gallery.querySelector<HTMLElement>('li[aria-hidden="false"]') ?? gallery;
  const mockup = slide.querySelector<HTMLElement>("[data-native-mockup]");
  if (mockup) {
    const status = mockup.dataset.mockupReadiness;
    if (status === "asset-invalid" || status === "perspective-unsupported") return { sample: null };
    if (status !== "ready") return null;
    const base = mockup.querySelector("img"),
      overlay = mockup.querySelector("canvas");
    if (!base?.complete || !base.naturalWidth) return null;
    if (!overlay?.width || !overlay.height)
      return {
        sample: async (signal: AbortSignal) => {
          const result = captureParticlePreview(Number(mockup.dataset.nativeMockup));
          if (!result || signal.aborted) return null;
          const bitmap = await createImageBitmap(await result);
          try {
            if (signal.aborted) return null;
            return raster(bitmap);
          } finally {
            bitmap.close();
          }
        },
      };
    return {
      sample: (signal: AbortSignal) => {
        if (signal.aborted) return Promise.resolve(null);
        const size = sampleDimensions(base.naturalWidth, base.naturalHeight);
        if (!size) return Promise.resolve(null);
        const canvas = document.createElement("canvas");
        canvas.width = size.width;
        canvas.height = size.height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return Promise.resolve(null);
        try {
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, size.width, size.height);
          ctx.drawImage(base, 0, 0, size.width, size.height);
          ctx.drawImage(overlay, 0, 0, size.width, size.height);
          return Promise.resolve(raster(canvas));
        } catch {
          return Promise.resolve(null);
        } finally {
          canvas.width = canvas.height = 0;
        }
      },
    };
  }
  const image = slide.querySelector<HTMLImageElement>("[data-shop-media-surface] img");
  if (image)
    return image.complete && image.naturalWidth
      ? { sample: (signal: AbortSignal) => loadSample(image, signal) }
      : null;
  if (slide.querySelector("[data-gallery-unavailable]")) return { sample: null };
  // Artwork-only/SVG diagrams do not have a catalog bitmap, but still go
  // through the same continuous loading and complete reveal.
  const artwork = slide.querySelector<HTMLCanvasElement>(
    "[data-live-gallery-surface] canvas, [data-live-product-gallery] canvas",
  );
  if (artwork?.width && artwork.height) return artwork;
  if (slide.querySelector("[data-live-gallery-surface] svg[role=img], svg[aria-label]"))
    return { sample: null };
  return null;
}

/** One persistent loading surface covers the gallery across offer fetches,
 * variant data and the first complete native paint. It never replays for
 * ordinary field changes. Only after the whole final timeline is the product
 * revealed; no static/particle/partial-layer exposure in between. */
export default function ParticleIntro({ onDone }: { onDone: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const root = host.current,
      stickyHost = root?.parentElement,
      section = stickyHost?.parentElement;
    if (!root || !stickyHost || !section) return;
    // Match the actual gallery, including its thumbnail row, so the sticky
    // bottom boundary is identical as well as the top offset.
    let observedGallery: HTMLElement | null = null;
    const syncGeometry = () => {
      const frame = section.querySelector<HTMLElement>("[data-gallery-main]");
      if (!frame) return;
      const layout = frame.closest<HTMLElement>("[data-live-product-gallery]") ?? frame;
      if (layout !== observedGallery) {
        if (observedGallery) resize?.unobserve(observedGallery);
        observedGallery = layout;
        resize?.observe(layout);
      }
      const box = frame.getBoundingClientRect();
      const layoutBox = layout.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) {
        root.style.width = box.width + "px";
        root.style.height = box.height + "px";
        stickyHost.style.height = Math.max(box.height, layoutBox.height) + "px";
      }
    };
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(syncGeometry);
    resize?.observe(section);
    const mutations = new MutationObserver(syncGeometry);
    mutations.observe(section, { childList: true, subtree: true });
    syncGeometry();
    const intro = startParticles(root, {
      poll: () => finalMedia(section) ?? undefined,
      onDone() {
        setDone(true);
        onDone();
      },
    });
    return () => {
      intro.dispose();
      resize?.disconnect();
      mutations.disconnect();
    };
  }, [onDone]);
  if (done) return null;
  return (
    <div className="relative z-10 col-start-1 row-start-1 w-full max-w-[560px] self-start pointer-events-none lg:sticky lg:top-[81px] [@media(max-height:739px)]:static">
      <div
        ref={host}
        data-particle-intro=""
        role="status"
        aria-label="Loading product"
        aria-busy="true"
        className="relative aspect-square w-full overflow-hidden rounded-[var(--shop-card-radius)] bg-white pointer-events-auto"
      />
    </div>
  );
}

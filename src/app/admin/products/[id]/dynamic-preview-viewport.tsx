"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

export const dynamicPreviewSize = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
} as const;

/** Scale the entire opaque browser viewport, not its contents. CSS media
 * queries, vw/vh and IntersectionObserver see the chosen device dimensions. */
export function fitPreviewViewport(
  mode: keyof typeof dynamicPreviewSize,
  panelWidth: number,
  panelHeight: number,
) {
  if (mode === "desktop") {
    // Fill both dimensions; keep at least a real desktop layout width when
    // the admin's split pane is narrow, and expand natively on large screens.
    const width = Math.max(dynamicPreviewSize.desktop.width, panelWidth);
    const scale = Math.max(0, panelWidth) / width;
    const height = scale > 0 ? Math.max(0, panelHeight) / scale : dynamicPreviewSize.desktop.height;
    return {
      width,
      height,
      scale,
      fittedWidth: Math.max(0, panelWidth),
      fittedHeight: Math.max(0, panelHeight),
    };
  }
  const { width, height } = dynamicPreviewSize.mobile;
  const scale = Math.min(1, Math.max(0, panelWidth) / width, Math.max(0, panelHeight) / height);
  return { width, height, scale, fittedWidth: width * scale, fittedHeight: height * scale };
}

export default function DynamicPreviewViewport({
  mobile,
  frame,
  title,
  onLoad,
  fillHeight = false,
  canvasTheme,
  onScale,
}: {
  mobile: boolean;
  frame: RefObject<HTMLIFrameElement | null>;
  title: string;
  onLoad: () => void;
  fillHeight?: boolean;
  canvasTheme?: "light" | "dark";
  onScale?: (scale: number) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  // The server and first client render keep one stable iframe; the dimensions
  // are adjusted after measuring its containing panel, never by reloading it.
  const [panel, setPanel] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const update = () => {
      const { width, height } = element.getBoundingClientRect();
      setPanel((last) =>
        last.width === width && last.height === height ? last : { width, height },
      );
    };
    update();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(update);
      observer.observe(element);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  const normal = fitPreviewViewport(mobile ? "mobile" : "desktop", panel.width, panel.height);
  // The full-screen product preview preserves the phone's logical width but
  // fills the available vertical viewport, unlike the editor's device mockup.
  const mobileScale = Math.min(1, panel.width / dynamicPreviewSize.mobile.width);
  const fitted =
    mobile && fillHeight && mobileScale > 0
      ? {
          width: dynamicPreviewSize.mobile.width,
          height: panel.height / mobileScale,
          scale: mobileScale,
          fittedWidth: dynamicPreviewSize.mobile.width * mobileScale,
          fittedHeight: panel.height,
        }
      : normal;
  useEffect(() => onScale?.(fitted.scale), [onScale, fitted.scale]);
  return (
    <div
      ref={viewport}
      className="flex min-h-0 w-full min-w-0 flex-1 items-center justify-center overflow-hidden"
    >
      <div
        data-preview-viewport={mobile ? "mobile" : "desktop"}
        data-preview-width={fitted.width}
        data-preview-height={fitted.height}
        className={
          "relative shrink-0 overflow-hidden" +
          (fillHeight ? " bg-transparent" : " bg-white") +
          (mobile && !fillHeight ? " rounded-lg outline outline-[var(--admin-border)]" : "")
        }
        style={{ width: fitted.fittedWidth, height: fitted.fittedHeight }}
      >
        <iframe
          data-dynamic-preview=""
          title={title}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          ref={frame}
          src="/api/admin/dynamic-page/preview"
          onLoad={onLoad}
          className={
            "absolute left-0 top-0 block max-w-none border-0" +
            (fillHeight ? " bg-transparent" : " bg-white")
          }
          style={{
            width: fitted.width,
            height: fitted.height,
            transform: `scale(${fitted.scale})`,
            transformOrigin: "top left",
            ...(fillHeight && canvasTheme ? { colorScheme: canvasTheme } : {}),
          }}
        />
      </div>
    </div>
  );
}

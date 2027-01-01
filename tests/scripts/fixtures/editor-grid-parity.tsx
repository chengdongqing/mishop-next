import { createRoot } from "react-dom/client";
import { useLayoutEffect, useRef } from "react";
import { EditorGrid } from "@pod/components/EditorWorkspace/EditorGridGuides";
import { paintEditorGrid } from "@pod/components/EditorWorkspace/editor-grid-paint";

function Pair({ zoom, dark }: { zoom: number; dark: boolean }) {
  const width = 200;
  const size = width * zoom;
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current!;
    canvas.width = canvas.height = Math.round(size * devicePixelRatio);
    const ctx = canvas.getContext("2d")!;
    const scale = canvas.width / width;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    paintEditorGrid(ctx, width, width, zoom);
    canvas.dataset.ready = "true";
  }, [size, zoom]);
  return (
    <div
      data-grid-pair
      style={
        {
          display: "flex",
          width: 2 * size,
          height: size,
          background: dark ? "#202329" : "#fff",
          color: "#a4adbc",
          "--editor-grid-color": dark ? "#a4adbc" : "#7a8594",
        } as React.CSSProperties
      }
    >
      <svg width={size} height={size} viewBox={`0 0 ${width} ${width}`}>
        <EditorGrid size={{ width, height: width }} zoom={zoom} />
      </svg>
      <canvas ref={ref} style={{ display: "block", width: size, height: size }} />
    </div>
  );
}
function CappedPair({ zoom }: { zoom: number }) {
  const width = 1440,
    height = 1000;
  const w = width * zoom,
    h = height * zoom;
  const before = useRef<HTMLCanvasElement>(null),
    after = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ratio = Math.min(
      devicePixelRatio,
      4096 / Math.max(w, h),
      Math.sqrt(12_000_000 / (w * h)),
    );
    for (const [index, ref] of [before, after].entries()) {
      const canvas = ref.current!;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      const ctx = canvas.getContext("2d")!;
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      // Reproduce the old no-compensation path without adding any test-only
      // production argument. Restore the actual screen density immediately.
      if (index === 0) {
        const descriptor = Object.getOwnPropertyDescriptor(window, "devicePixelRatio");
        const backing = Math.min(canvas.width / w, canvas.height / h);
        Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: backing });
        try {
          paintEditorGrid(ctx, width, height, zoom);
        } finally {
          if (descriptor) Object.defineProperty(window, "devicePixelRatio", descriptor);
          else Reflect.deleteProperty(window, "devicePixelRatio");
        }
      } else paintEditorGrid(ctx, width, height, zoom);
      canvas.dataset.cappedReady = "true";
    }
  }, [height, h, w, width, zoom]);
  const viewport = { width: 175, height: 175, overflow: "hidden", flexShrink: 0 };
  const full = { display: "block", width: w, height: h, maxWidth: "none" };
  return (
    <div
      data-capped-grid={zoom}
      style={
        {
          display: "flex",
          width: 525,
          height: 175,
          background: "#202329",
          "--editor-grid-color": "#a4adbc",
        } as React.CSSProperties
      }
    >
      <div style={viewport}>
        <svg width={w} height={h} viewBox={`0 0 ${width} ${height}`} style={full}>
          <EditorGrid size={{ width, height }} zoom={zoom} />
        </svg>
      </div>
      <div style={viewport}>
        <canvas ref={before} style={full} />
      </div>
      <div style={viewport}>
        <canvas ref={after} style={full} />
      </div>
    </div>
  );
}
createRoot(document.querySelector("#app")!).render(
  <>
    {[0.75, 1, 1.2, 2].flatMap((zoom) =>
      [false, true].map((dark) => <Pair key={`${zoom}:${dark}`} zoom={zoom} dark={dark} />),
    )}
    {[3, 5].map((zoom) => (
      <CappedPair key={zoom} zoom={zoom} />
    ))}
  </>,
);

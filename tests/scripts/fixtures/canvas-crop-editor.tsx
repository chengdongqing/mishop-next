import { createRoot } from "react-dom/client";
import { useState } from "react";
import CanvasCropEditor, { type CanvasCropSelection } from "@/components/ui/canvas-crop-editor";
const source = document.createElement("canvas");
source.width = 1000;
source.height = 600;
const sctx = source.getContext("2d")!;
sctx.fillStyle = "#fff";
sctx.fillRect(0, 0, 1000, 600);
const src = source.toDataURL();
const stencil = document.createElement("canvas");
stencil.width = stencil.height = 100;
const m = stencil.getContext("2d")!;
m.fillStyle = "black";
m.beginPath();
m.arc(50, 50, 50, 0, Math.PI * 2);
m.fill();
const shapeSrc = stencil.toDataURL();
const stats = { originalDraws: 0, updates: 0 };
Object.assign(window, { cropStats: stats });
const orig = CanvasRenderingContext2D.prototype.drawImage;
CanvasRenderingContext2D.prototype.drawImage = function (
  this: CanvasRenderingContext2D,
  ...args: unknown[]
) {
  if (args[0] instanceof HTMLImageElement && args[0].naturalWidth === 1000) stats.originalDraws++;
  return Reflect.apply(orig, this, args);
} as typeof orig;
function Fixture() {
  const [selection, setSelection] = useState<CanvasCropSelection | null>(null),
    [w, setW] = useState(400),
    [shape, setShape] = useState(false),
    [disabled, setDisabled] = useState(false);
  return (
    <>
      <button onClick={() => setW(290)}>Narrow</button>
      <button onClick={() => setShape(true)}>Shape</button>
      <button onClick={() => setDisabled(true)}>Disable</button>
      <div id="wrap" style={{ width: w }}>
        <CanvasCropEditor
          src={src}
          aspectRatio={1.5}
          shapeSrc={shape ? shapeSrc : undefined}
          label="Crop photo"
          disabled={disabled}
          onChange={(value) => {
            stats.updates++;
            setSelection(value);
          }}
        />
      </div>
      <output id="rect">{JSON.stringify(selection?.rect)}</output>
    </>
  );
}
createRoot(document.querySelector("#app")!).render(<Fixture />);

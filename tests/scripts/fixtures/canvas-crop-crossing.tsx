import { createRoot } from "react-dom/client";
import { useState } from "react";
import CanvasCropEditor, { type CanvasCropSelection } from "@/components/ui/canvas-crop-editor";
const source = document.createElement("canvas");
source.width = 1000;
source.height = 600;
const ctx = source.getContext("2d")!;
ctx.fillStyle = "white";
ctx.fillRect(0, 0, source.width, source.height);
const src = source.toDataURL();
function Fixture() {
  const [aspect, setAspect] = useState<number | undefined>(1);
  const [selection, setSelection] = useState<CanvasCropSelection | null>(null);
  return (
    <>
      <button onClick={() => setAspect(undefined)}>Free aspect</button>
      <section id="crop" style={{ width: 500 }}>
        <CanvasCropEditor
          src={src}
          aspectRatio={aspect}
          minWidth={40}
          minHeight={40}
          label="Crossing crop"
          onChange={setSelection}
        />
      </section>
      <output id="selection">{JSON.stringify(selection?.rect)}</output>
    </>
  );
}
createRoot(document.getElementById("app")!).render(<Fixture />);

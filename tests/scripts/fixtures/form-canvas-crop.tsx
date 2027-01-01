import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import type { ContextType } from "react";
import { Context } from "@pod/contexts/front/FormContext";
import { CropModal } from "@pod/components/ImageUpload/components/CropModal/CropModal";

type Scenario = "host" | "host-too-small" | "local" | "local-too-small" | "effects";
type Result = {
  crop?: { left: number; top: number; width: number; height: number };
  file?: {
    width: number;
    height: number;
    type: string;
    name: string;
    left: number[];
    right: number[];
  };
  effectCalls: number;
};
const source = document.createElement("canvas");
source.width = 2000;
source.height = 1000;
const sourceCtx = source.getContext("2d")!;
sourceCtx.fillStyle = "#ff0000";
sourceCtx.fillRect(0, 0, 1000, 1000);
sourceCtx.fillStyle = "#0000ff";
sourceCtx.fillRect(1000, 0, 1000, 1000);
const mask = document.createElement("canvas");
mask.width = mask.height = 80;
const maskCtx = mask.getContext("2d")!;
maskCtx.fillStyle = "white";
maskCtx.beginPath();
maskCtx.arc(40, 40, 40, 0, 2 * Math.PI);
maskCtx.fill();
const file = new Promise<File>((resolve) =>
  source.toBlob(
    (blob) => resolve(new File([blob!], "source.png", { type: "image/png" })),
    "image/png",
  ),
);
const node = document.body.appendChild(document.createElement("div"));
const root = createRoot(node);
let result: Result = { effectCalls: 0 };
let key = 0;
async function mountCrop(scenario: Scenario) {
  result = { effectCalls: 0 };
  const host = scenario.startsWith("host");
  const selectedFile = await file;
  flushSync(() =>
    root.render(
      <Context.Provider value={{} as NonNullable<ContextType<typeof Context>>}>
        <CropModal
          key={++key}
          open
          file={selectedFile}
          aspectRatio={host ? 2 : 1}
          shapeImage={host ? undefined : mask.toDataURL()}
          minimumSize={
            scenario === "host-too-small"
              ? { enabled: true, minWidth: 1900 }
              : scenario === "local-too-small"
                ? { enabled: true, minWidth: 801, minHeight: 801 }
                : undefined
          }
          onCancel={() => {}}
          onCropSelection={
            host
              ? (crop) => {
                  result.crop = crop;
                }
              : undefined
          }
          onChange={async (croppedFile) => {
            const bitmap = await createImageBitmap(croppedFile);
            const canvas = document.createElement("canvas");
            canvas.width = bitmap.width;
            canvas.height = bitmap.height;
            const ctx = canvas.getContext("2d")!;
            ctx.drawImage(bitmap, 0, 0);
            result.file = {
              width: bitmap.width,
              height: bitmap.height,
              type: croppedFile.type,
              name: croppedFile.name,
              left: Array.from(ctx.getImageData(40, 40, 1, 1).data),
              right: Array.from(ctx.getImageData(bitmap.width - 40, 40, 1, 1).data),
            };
            bitmap.close();
          }}
          hasImageEffects={async () => {
            result.effectCalls++;
            return scenario === "effects";
          }}
          upload_error="效果处理错误"
        />
      </Context.Provider>,
    ),
  );
}
declare global {
  interface Window {
    mountCrop: typeof mountCrop;
    cropResult: () => Result;
  }
}
window.mountCrop = mountCrop;
window.cropResult = () => result;

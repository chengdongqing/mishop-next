import { createRoot } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { ArtworkEngineContext } from "@/contexts/artwork-engine";
import { ArtworkMockup } from "@pod/components/ArtworkMockup/ArtworkMockup";
import type { IArtwork } from "@pod/types/artwork";

const art = Reflect.get(window, "walletCoverDesign") as IArtwork;
const glyphs: string[] = [];
const original = CanvasRenderingContext2D.prototype.fillText;
CanvasRenderingContext2D.prototype.fillText = function (...args: Parameters<typeof original>) {
  glyphs.push(args[0]);
  return Reflect.apply(original, this, args);
};
let materials = 0;
if (typeof GPUQueue !== "undefined") {
  const submit = GPUQueue.prototype.submit;
  GPUQueue.prototype.submit = function (...args: Parameters<typeof submit>) {
    materials++;
    return Reflect.apply(submit, this, args);
  };
}
Object.assign(window, { walletCoverStats: () => ({ glyphs, materials }) });
createRoot(document.querySelector("#app")!).render(
  <NextIntlClientProvider locale="zh-CN" messages={{}}>
    <ArtworkEngineContext.Provider value="canvas">
      {art.templates.map((template, index) => (
        <div key={index} data-wallet-cover={index} style={{ width: art.width }}>
          <ArtworkMockup
            artwork={art}
            layers={template.layers}
            formGroups={[]}
            idSuffix={`_cover${index}`}
          />
        </div>
      ))}
    </ArtworkEngineContext.Provider>
  </NextIntlClientProvider>,
);

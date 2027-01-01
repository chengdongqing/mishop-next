import { createRoot } from "react-dom/client";
import { useRef, useState } from "react";
import { NextIntlClientProvider } from "next-intl";
import {
  EngineControl,
  EditorEngineProvider,
} from "@pod/features/(admin)/artwork-editor/engine-control";
import {
  ArtworkEditorContext,
  useEditor,
  useEditorActions,
  selectArtworkSize,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { useShallow } from "zustand/react/shallow";
import ArtworkCanvas from "@pod/features/(admin)/artwork-editor/artwork-canvas";
import MockupCanvas from "../../../src/app/admin/customization/customized-products/[id]/pod-model-editor/mockup-canvas";
import { NativeModelSource } from "../../../src/app/admin/customization/customized-products/[id]/pod-model-editor/campaign-source";
import {
  MockupEditorContext,
  useMockupEditorContext,
} from "@pod/contexts/campaign/MockupEditorContext";
import { MockupComputedContext } from "@pod/contexts/campaign/MockupComputedContext";
import { ZoomControl } from "@pod/components/Controls/ZoomControl/ZoomControl";
import { useEditorViewportSize } from "@pod/hooks/artwork/useEditorViewportSize";
import type { IArtwork } from "@pod/types/artwork";
const portrait = new URLSearchParams(location.search).has("portrait");
const huge = new URLSearchParams(location.search).has("huge");
const imageSize = huge
  ? { width: 16000, height: 10000 }
  : portrait
    ? { width: 500, height: 2400 }
    : { width: 1440, height: 1000 };
const artwork: IArtwork = {
  id: 42,
  width: imageSize.width,
  high: imageSize.height,
  templates: [],
  name: "Zoom test",
  preview_image: "",
  status: null,
  publish: false,
  type: "image",
  update: false,
  style: "PNG-RGB",
  clipart_categories: [],
  plan_config: { type: 0, title: "", placeholder: "" },
};
const background = document.createElement("canvas");
background.width = 1440;
background.height = 1000;
const image = background.toDataURL();
function Design() {
  const zoom = useEditor((s) => s.zoom),
    size = useEditor(useShallow(selectArtworkSize));
  const { setZoom } = useEditorActions();
  const container = useEditor((s) => s.containerSize);
  return (
    <div className="zoom-workspace">
      <ZoomControl zoom={zoom} artworkSize={size} containerSize={container} onChange={setZoom} />
      <ArtworkCanvas />
    </div>
  );
}
function Model() {
  "use no memo";
  const model = useMockupEditorContext().value;
  const ref = useRef<HTMLDivElement>(null),
    container = useEditorViewportSize(ref);
  return (
    <div ref={ref} className="zoom-workspace">
      <ZoomControl
        zoom={model.zoom}
        artworkSize={imageSize}
        containerSize={container}
        onChange={(v) => {
          model.zoom = v;
        }}
      />
      <MockupCanvas />
    </div>
  );
}
function Fixture() {
  const [small, setSmall] = useState(false);
  return (
    <>
      <EngineControl />
      <button onClick={() => setSmall(!small)}>Resize viewport</button>
      <section id="host" style={{ width: small ? 540 : 680, height: small ? 390 : 500 }}>
        {new URLSearchParams(location.search).has("model") ? (
          <NativeModelSource value={{ imageSize, image: { image_url: image }, artworks: [] }}>
            <MockupEditorContext layers={[]}>
              <MockupComputedContext>
                <Model />
              </MockupComputedContext>
            </MockupEditorContext>
          </NativeModelSource>
        ) : (
          <ArtworkEditorContext artwork={artwork}>
            <Design />
          </ArtworkEditorContext>
        )}
      </section>
    </>
  );
}
createRoot(document.getElementById("app")!).render(
  <NextIntlClientProvider locale="en" messages={{}}>
    <EditorEngineProvider>
      <Fixture />
    </EditorEngineProvider>
  </NextIntlClientProvider>,
);

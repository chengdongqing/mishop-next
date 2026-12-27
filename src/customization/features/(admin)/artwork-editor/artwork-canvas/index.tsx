import { EditorCanvasViewport } from "@pod/components/EditorWorkspace/EditorCanvasViewport";
import { useShallow } from "zustand/react/shallow";
import {
  selectArtworkSize,
  useEditor,
  selectCurrentLayer,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { useCanvasBoundingRect, useInitialZoom } from "@pod/hooks/artwork";
import { useEditorViewportSize } from "@pod/hooks/artwork/useEditorViewportSize";
import { useRef } from "react";
import LayerControl from "./controls/layer-control";
import ArtworkLayers from "./layers/artwork-layers";
import { SmartGuideOverlay } from "./smart-guides";
import { EditorGrid } from "@pod/components/EditorWorkspace/EditorGridGuides";

export default function ArtworkCanvas() {
  const zoom = useEditor((state) => state.zoom);
  const artworkSize = useEditor(useShallow(selectArtworkSize));

  const containerRef = useRef<HTMLDivElement | null>(null);
  const containerSize = useEditorViewportSize(containerRef);
  const { size, margin } = useCanvasBoundingRect(containerSize, artworkSize, zoom);

  const showGrid = useEditor((state) => state.settings.showGrid);
  useInitialZoom();

  return (
    <EditorCanvasViewport
      containerRef={containerRef}
      size={size}
      margin={margin}
      controls={<SelectionControls layout={{ ...margin, ...size }} />}
    >
      {artworkSize && (
        <svg
          className="block overflow-hidden"
          data-artwork-canvas=""
          xmlns="http://www.w3.org/2000/svg"
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${artworkSize.width} ${artworkSize.height}`}
        >
          <ArtworkLayers />
          {showGrid && <EditorGrid size={artworkSize} zoom={zoom} />}
          <SmartGuideOverlay />
        </svg>
      )}
    </EditorCanvasViewport>
  );
}

/** Selection visibility belongs to the controls only, not the SVG canvas shell. */
function SelectionControls({ layout }: { layout: import("react").CSSProperties }) {
  const show = useEditor(
    (state) => !!state.temporaryLayerGroup.length || !!selectCurrentLayer(state)?.visible,
  );
  if (!show) return null;
  return (
    <div style={{ position: "absolute", ...layout }}>
      <LayerControl />
    </div>
  );
}

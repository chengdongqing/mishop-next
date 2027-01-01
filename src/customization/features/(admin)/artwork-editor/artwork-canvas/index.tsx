import { useHTMLControls } from "../engine-control";
import { useRenderer, useEngineAdapter } from "@pod/rendering/engines";
import { defineEngineAdapters } from "@pod/rendering/engine-contract";
import { SceneGuides } from "@pod/components/ArtworkCanvas/NativeCanvasSurface";
import type { Size } from "@pod/types/common";
import type { AlignmentGuide } from "@pod/components/EditorWorkspace/smart-guide-geometry";
import type { ComponentType } from "react";
import { useGuideCleanup } from "@pod/components/EditorWorkspace/EditorGridGuides";
import { useClearSmartGuides } from "./smart-guides";
import { EditorCanvasViewport } from "@pod/components/EditorWorkspace/EditorCanvasViewport";
import { useShallow } from "zustand/react/shallow";
import {
  selectArtworkSize,
  useEditor,
  useEditorActions,
  selectCurrentLayer,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { useCanvasBoundingRect } from "@pod/hooks/artwork/useCanvasBoundingRect";
import { useClearLayerSelection } from "@pod/hooks/artwork/useLayerManager";
import { useInitialZoom } from "@pod/hooks/artwork/useInitialZoom";
import { useEditorViewportSize } from "@pod/hooks/artwork/useEditorViewportSize";
import { useLayoutEffect, useRef } from "react";
import LayerControl from "./controls/layer-control";
import ArtworkLayers from "./layers/artwork-layers";

import { EditorGrid, SmartGuideLines } from "@pod/components/EditorWorkspace/EditorGridGuides";

type GuidesProps = { size: Size; zoom: number; grid: boolean; guides: readonly AlignmentGuide[] };
const guideAdapters = defineEngineAdapters<ComponentType<GuidesProps>>({
  svg: ({ size, zoom, grid, guides }) => (
    <>
      {grid && <EditorGrid size={size} zoom={zoom} />}
      <SmartGuideLines guides={[...guides]} enabled />
    </>
  ),
  canvas: ({ grid, guides }) => <SceneGuides grid={grid} guides={guides} />,
});
export default function ArtworkCanvas() {
  const renderer = useRenderer();
  const { Surface } = renderer;
  const surfaceControls = renderer.controls === "surface";
  const overlayControls = useHTMLControls() || !surfaceControls;
  const Guides = useEngineAdapter(guideAdapters);
  const zoom = useEditor((state) => state.zoom);
  const artworkId = useEditor((state) => state.artwork?.id);
  const artworkSize = useEditor(useShallow(selectArtworkSize));

  const containerRef = useRef<HTMLDivElement | null>(null);
  const containerSize = useEditorViewportSize(containerRef);
  const { setContainerSize } = useEditorActions();
  useLayoutEffect(() => setContainerSize(containerSize), [containerSize, setContainerSize]);
  const { size, margin } = useCanvasBoundingRect(containerSize, artworkSize, zoom);

  const showGrid = useEditor((state) => state.settings.showGrid);
  const guides = useEditor((state) => state.guides);
  const smartGuides = useEditor((state) => state.settings.smartGuides !== false);
  const clearGuides = useClearSmartGuides();
  useGuideCleanup(clearGuides, smartGuides);
  useInitialZoom();
  const clearSelection = useClearLayerSelection();

  return (
    <EditorCanvasViewport
      containerRef={containerRef}
      zoom={zoom}
      artboardKey={artworkId}
      engineKey={renderer.id}
      engineReady={(viewport) => {
        const board = viewport.querySelector("[data-editor-canvas-surface]");
        if (!board) return false;
        if (renderer.id === "canvas")
          return !!board.querySelector("canvas[data-artwork-canvas][data-ready]");
        const svg = board.querySelector("svg[data-artwork-canvas]");
        if (!svg) return false;
        return [
          ...svg.querySelectorAll("[data-renderlattice-layer],[data-renderlattice-auxiliary]"),
        ].every(
          (layer) =>
            layer.hasAttribute("data-renderlattice-ready") ||
            layer.hasAttribute("data-renderlattice-error"),
        );
      }}
      size={size}
      margin={margin}
      onEmptyWorkspaceClick={clearSelection}
      layerContainerClassName={surfaceControls ? "overflow-visible!" : undefined}
      controls={overlayControls && <SelectionControls layout={{ ...margin, ...size }} />}
    >
      {artworkSize && (
        <Surface
          width={artworkSize.width}
          height={artworkSize.height}
          displayWidth={size.width}
          displayHeight={size.height}
          className="block overflow-hidden"
          interactive
          controls={!overlayControls ? <SelectionControls /> : undefined}
        >
          <ArtworkLayers />
          <Guides
            size={artworkSize}
            zoom={zoom}
            grid={!!showGrid}
            guides={smartGuides ? guides : []}
          />
        </Surface>
      )}
    </EditorCanvasViewport>
  );
}

/** Selection visibility belongs to the controls only, not the SVG canvas shell. */
function SelectionControls({ layout }: { layout?: import("react").CSSProperties }) {
  const show = useEditor(
    (state) => !!state.temporaryLayerGroup.length || !!selectCurrentLayer(state)?.visible,
  );
  if (!show) return null;
  if (!layout) return <LayerControl />;
  return (
    <div
      data-editor-controls-overlay
      style={{ position: "absolute", pointerEvents: "none", ...layout }}
    >
      <LayerControl />
    </div>
  );
}

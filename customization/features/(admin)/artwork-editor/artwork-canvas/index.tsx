import { useShallow } from "zustand/react/shallow";
import {
  selectArtworkSize,
  useEditor,
  selectCurrentLayer,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { useCanvasBoundingRect, useInitialZoom } from "@pod/hooks/artwork";
import { useSize } from "ahooks";
import { useRef } from "react";
import LayerControl from "./controls/layer-control";
import ArtworkLayers from "./layers/artwork-layers";
import styles from "./styles.module.css";
import { ArtworkGrid, SmartGuideOverlay } from "./smart-guides";

export default function ArtworkCanvas() {
  const zoom = useEditor((state) => state.zoom);
  const artworkSize = useEditor(useShallow(selectArtworkSize));

  const containerRef = useRef<HTMLDivElement | null>(null);
  const containerSize = useSize(containerRef);
  const { size, margin } = useCanvasBoundingRect(containerSize, artworkSize, zoom);

  const showGrid = useEditor((state) => state.settings.showGrid);
  useInitialZoom();

  return (
    <div dir="ltr" className={styles.ArtworkCanvas} ref={containerRef}>
      {/* 占位元素，撑开父元素 */}
      <div style={size} />

      {/* 核心容器 */}
      <div
        className={styles.layerContainer}
        style={{
          position: "absolute",
          ...margin,
          ...size,
        }}
      >
        {artworkSize && (
          <svg
            className={styles.rootSvg}
            data-artwork-canvas=""
            xmlns="http://www.w3.org/2000/svg"
            width={size.width}
            height={size.height}
            viewBox={`0 0 ${artworkSize.width} ${artworkSize.height}`}
          >
            <ArtworkLayers />
            {showGrid && <ArtworkGrid size={artworkSize} zoom={zoom} />}
            <SmartGuideOverlay />
          </svg>
        )}
      </div>

      {/* 控件容器，单独拧出来是为了overflow的时候不被hidden */}
      <SelectionControls layout={{ ...margin, ...size }} />
    </div>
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

"use no memo";
import { EditorCanvasViewport } from "@pod/components/EditorWorkspace/EditorCanvasViewport";
import { ModelGridGuides } from "../model-smart-guides";
import { useCampaignComputedContext } from "../campaign-source";
import { useMockupComputedContext } from "@pod/contexts/campaign/MockupComputedContext";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { useCanvasBoundingRect } from "@pod/hooks/artwork/useCanvasBoundingRect";
import { useInitialZoom } from "../useInitialZoom";
import { useCachedLayerStore } from "@pod/stores/campaign/cachedLayer";
import { useSize } from "ahooks";
import { useRef } from "react";
import { useShallow } from "zustand/react/shallow";
import CampaignLayer from "../campaign-layer";
import LayerControl from "../layer-control";

export default function MockupCanvas() {
  const { image, imageSize } = useCampaignComputedContext();
  const context = useMockupEditorContext().value;
  const { layers, zoom, currentLayerId } = context;
  const { currentLayer } = useMockupComputedContext();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const containerSize = useSize(containerRef);

  const { size, margin } = useCanvasBoundingRect(containerSize, imageSize, zoom);

  const { cachedRect, cachedMask, cachedPerspective } = useCachedLayerStore(
    useShallow((s) => ({
      cachedRect: s.cachedRect,
      cachedMask: s.cachedMask,
      cachedPerspective: s.cachedPerspective,
    })),
  );
  useInitialZoom(containerSize, imageSize);

  return (
    <EditorCanvasViewport
      containerRef={containerRef}
      size={size}
      margin={margin}
      controls={
        currentLayer?.visible && (
          <div style={{ position: "absolute", ...margin, ...size }}>
            <LayerControl layer={currentLayer} zoom={zoom} />
          </div>
        )
      }
    >
      {/* 网格 */}
      {/* 背景图片 */}
      <img
        alt="Background layer"
        src={image?.image_url}
        style={{
          width: "100%",
          height: "100%",
          backgroundColor: context.backgroundColor,
        }}
        draggable={false}
      />
      {/* 图层 */}
      <div style={{ position: "absolute", top: 0, left: 0 }}>
        {layers.map((layer, index, arr) => {
          const isActive = currentLayerId === layer.id && layer.visible;

          return (
            <CampaignLayer
              key={layer.id}
              layer={layer}
              cachedRect={isActive ? cachedRect : null}
              cachedMask={isActive ? cachedMask : null}
              cachedPerspective={isActive ? cachedPerspective : null}
              zIndex={layer.id === currentLayerId ? 996 : arr.length - index}
            />
          );
        })}
      </div>
      <ModelGridGuides />
    </EditorCanvasViewport>
  );
}

import { useEditor, selectLayers } from "@pod/contexts/artwork/ArtworkEditorContext";
import { CalendarSceneSvg } from "@pod/components/ArtworkCanvas/CalendarSceneSvg";
import { describeCalendarScene } from "@pod/components/ArtworkCanvas/calendar-scene";
import { IArtworkLayer } from "@pod/types/artwork";
import { BoundingRect } from "@pod/types/common";
import { findSharedLayer } from "@pod/utils/artwork/imageLayerUtils";
import { useArtworkFontReady } from "@pod/hooks/artwork/useArtworkFontReady";
import React, { memo } from "react";
import { LayerPlaceholder } from "../controls/layer-placeholder";
import { calculateTranslate } from "../utils";

interface CalendarLayerProps {
  layer: IArtworkLayer;
  zoom?: number;
  cachedRect?: BoundingRect | null;
  isActive: boolean;
  onClick: (layer: IArtworkLayer, e: React.MouseEvent<SVGRectElement>) => void;
}

const CalendarLayer = memo(function CalendarLayer({
  layer,
  zoom = 1,
  cachedRect = null,
  isActive,
  onClick,
}: CalendarLayerProps) {
  const { tools } = layer;
  const sharedLayer = useEditor((state) => findSharedLayer(selectLayers(state), layer.property));
  const linkedCalendar = useEditor((state) => {
    const id = (sharedLayer ?? layer).property.anotherLayer?.layer;
    if (!id) return undefined;
    return selectLayers(state).find(
      (item) => (item.id === id || item.layer_id === id) && item.type === "calendar",
    );
  });
  const light = useEditor((state) =>
    tools.shadowFollowLight ? state.artwork?.plan_config?.materialLight : undefined,
  );
  useArtworkFontReady(tools.fontFamily, tools.fontUrl);
  const { translateX, translateY } = calculateTranslate(layer, cachedRect, zoom);
  const scene = describeCalendarScene(layer, {
    mode: "editor",
    property: (sharedLayer ?? layer).property,
    linkedCalendar,
    rect: cachedRect,
    zoom,
    left: translateX,
    top: translateY,
    angle: cachedRect?.angle ?? tools.angle,
    light,
  });
  return (
    <>
      <CalendarSceneSvg scene={scene} editor />
      <LayerPlaceholder
        layer={layer}
        isActive={isActive}
        width={scene.width * zoom}
        height={scene.height * zoom}
        zoom={zoom}
        cachedRect={cachedRect}
        onClick={(e) => onClick(layer, e)}
      />
    </>
  );
});
export default CalendarLayer;

import { useArtworkMockupContext } from "@pod/contexts/artwork/ArtworkMockupContext";
import { CalendarSceneSvg } from "@pod/components/ArtworkCanvas/CalendarSceneSvg";
import { describeCalendarScene } from "@pod/components/ArtworkCanvas/calendar-scene";
import { useArtworkFontReady } from "@pod/hooks/artwork/useArtworkFontReady";
import type { IArtworkLayer } from "@pod/types/artwork";

/** Calendar SVG publication shares the authored layout with the native painter. */
export function CalendarLayer({
  layer,
  left,
  top,
  angle,
}: {
  layer: IArtworkLayer;
  left?: number;
  top?: number;
  angle?: number;
}) {
  const { builtin, materialLight: light } = useArtworkMockupContext();
  useArtworkFontReady(layer.tools.fontFamily, layer.tools.fontUrl, builtin);
  return (
    <CalendarSceneSvg
      scene={describeCalendarScene(layer, { mode: "preview", left, top, angle, light })}
      builtin={builtin}
    />
  );
}

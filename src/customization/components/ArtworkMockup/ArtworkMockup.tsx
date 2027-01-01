import { ArtworkMockupProvider } from "@pod/contexts/artwork/ArtworkMockupContext";
import { ImageLayerOption } from "@pod/enums/layer";
import { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { IFormGroup } from "@pod/types/preview";
import filterLayers from "@pod/utils/artwork/filterLayers";
import clsx from "clsx";
import { memo } from "react";
import type { PreviewSession } from "@pod/stores/preview/preview-session";
import { usePreviewSnapshot } from "@pod/hooks/artwork/usePreviewSession";
import styles from "./ArtworkMockup.module.css";
import {
  CalendarLayer,
  ColorLayer,
  ImageLayer,
  NeonLayer,
  SharedImageLayer,
  TextLayer,
} from "./components";

interface ArtworkMockupProps {
  artwork: IArtwork;
  layers: IArtworkLayer[];
  formGroups: IFormGroup[];
  builtin?: boolean;
  borderedLayerId?: number;
  idSuffix?: string;
  isApplyRenderToCanvas?: boolean;
  session?: PreviewSession;
}

/**
 * 设计的动态模型
 * 整体是一个svg元素
 */
export function ArtworkMockup(props: ArtworkMockupProps) {
  return props.session ? (
    <LiveArtworkMockup {...props} session={props.session} />
  ) : (
    <StaticArtworkMockup {...props} />
  );
}

/** The SVG shell subscribes only to layer membership. Each live layer reads
 * its own cached snapshot; static export keeps the synchronous renderer. */
const LiveArtworkMockup = memo(function LiveArtworkMockup({
  artwork,
  layers,
  builtin = false,
  borderedLayerId,
  idSuffix,
  isApplyRenderToCanvas,
  session,
}: ArtworkMockupProps & { session: PreviewSession }) {
  const visibleLayers = usePreviewSnapshot(session, session.getVisibleLayers);
  return (
    <svg
      id={`artwork_${artwork.id}${idSuffix ?? (borderedLayerId ? "_live" : "")}`}
      xmlns="http://www.w3.org/2000/svg"
      width={builtin ? artwork.width : undefined}
      height={builtin ? artwork.high : undefined}
      viewBox={`0 0 ${artwork.width} ${artwork.high}`}
      className={clsx(styles.ArtworkMockup, "podSvg")}
    >
      <ArtworkMockupProvider
        materialLight={artwork.plan_config?.materialLight}
        layers={layers}
        builtin={builtin}
        borderedLayerId={borderedLayerId}
      >
        {visibleLayers.map((layer) => (
          <LiveLayer
            key={layer.id}
            id={layer.id}
            session={session}
            isApplyRenderToCanvas={isApplyRenderToCanvas}
          />
        ))}
      </ArtworkMockupProvider>
    </svg>
  );
});

const LiveLayer = memo(function LiveLayer({
  id,
  session,
  isApplyRenderToCanvas,
}: {
  id: number;
  session: PreviewSession;
  isApplyRenderToCanvas?: boolean;
}) {
  const layer = usePreviewSnapshot(session, () => session.getLayerSnapshot(id));
  return layer ? (
    <g
      data-layer={layer.id + "-" + layer.title}
      opacity={layer.type === "image" ? layer.tools.opacity : undefined}
    >
      {renderLayer(layer, isApplyRenderToCanvas)}
    </g>
  ) : null;
});

function StaticArtworkMockup({
  artwork,
  layers,
  formGroups,
  builtin = false,
  borderedLayerId,
  idSuffix,
  isApplyRenderToCanvas,
}: ArtworkMockupProps) {
  /**
   * 排序
   */
  const sortedLayers = Array.from(layers).sort((a, b) => a.index_layer - b.index_layer);

  // Preserve all groups; the condition evaluator resolves the main group and dependent fields.
  const filteredLayers = filterLayers(sortedLayers, formGroups);

  return (
    <svg
      id={`artwork_${artwork.id}${idSuffix ?? (borderedLayerId ? "_live" : "")}`}
      xmlns="http://www.w3.org/2000/svg"
      width={builtin ? artwork.width : undefined}
      height={builtin ? artwork.high : undefined}
      viewBox={`0 0 ${artwork.width} ${artwork.high}`}
      className={clsx(styles.ArtworkMockup, "podSvg")} // 用于判断是否是pod的svg
    >
      <ArtworkMockupProvider
        materialLight={artwork.plan_config?.materialLight}
        {...{
          layers,
          builtin,
          borderedLayerId,
        }}
      >
        {filteredLayers.map((layer) => (
          <g
            key={layer.id}
            data-layer={layer.id + "-" + layer.title}
            opacity={layer.type === "image" ? layer.tools.opacity : undefined}
          >
            {renderLayer(layer, isApplyRenderToCanvas)}
          </g>
        ))}
      </ArtworkMockupProvider>
    </svg>
  );
}

/**
 * 渲染图层
 */
function renderLayer(layer: IArtworkLayer, isApplyRenderToCanvas?: boolean) {
  const { tools, property } = layer;

  switch (layer.type) {
    case "image":
      if (isApplyRenderToCanvas && property.individuation_image?.renderToCanvas === false) {
        return null;
      }

      if (
        property.individuation_image?.option === ImageLayerOption.SHARE_LAYER &&
        property.anotherLayer?.layer
      ) {
        return <SharedImageLayer layer={layer} />;
      }
      return (
        <ImageLayer
          layer={layer}
          url={
            property.individuation_image?.option === ImageLayerOption.MAP
              ? property.map?.snapshot
              : layer.url
          }
          reposition={tools.__reposition}
          width={tools.__width}
          height={tools.__height}
          left={tools.__left}
          top={tools.__top}
          angle={tools.__angle}
          markerPixelPos={property.map?.__place?.markerPixelPos}
          char_urls={property.imageText?.__char_urls}
        />
      );
    case "paragraph":
    case "text":
      return <TextLayer layer={layer} />;
    case "color":
      return <ColorLayer layer={layer} />;
    case "calendar":
      return (
        <CalendarLayer
          layer={layer}
          left={layer.tools.left}
          top={layer.tools.top}
          angle={layer.tools.angle}
        />
      );
    case "neon":
      return <NeonLayer layer={layer} />;
    default:
      return null;
  }
}

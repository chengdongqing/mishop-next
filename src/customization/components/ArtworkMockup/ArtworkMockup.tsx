import { useRenderer, getRenderer } from "@pod/rendering/engines";
import { defineEngineAdapters, resolveEngineAdapter } from "@pod/rendering/engine-contract";
import { SceneOrder } from "../ArtworkCanvas/NativeCanvasSurface";
import { NativeArtworkLayer } from "../ArtworkCanvas/NativeArtworkLayer";
import {
  ArtworkMockupProvider,
  useArtworkMockupContext,
} from "@pod/contexts/artwork/ArtworkMockupContext";
import { ImageLayerOption } from "@pod/enums/layer";
import { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { IFormGroup } from "@pod/types/preview";
import filterLayers from "@pod/utils/artwork/filterLayers";
import clsx from "clsx";
import { memo, type ComponentType, type ReactNode } from "react";
import type { ArtworkEngine } from "@/contexts/artwork-engine";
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
  /** Optional native canvas controls supplied by interactive dialogs. */
  controls?: ReactNode;
}

interface MockupLayerProps {
  layer: IArtworkLayer;
  isApplyRenderToCanvas?: boolean;
}
interface MockupLayerAdapter {
  Layer: ComponentType<MockupLayerProps>;
  Order: ComponentType<{ ids: readonly number[] }>;
}
const mockupLayers = defineEngineAdapters<MockupLayerAdapter>({
  svg: { Layer: SvgMockupLayer, Order: () => null },
  canvas: { Layer: CanvasMockupLayer, Order: SceneOrder },
});
function SvgMockupLayer({ layer, isApplyRenderToCanvas }: MockupLayerProps) {
  const { builtin } = useArtworkMockupContext();
  return (
    <g
      data-font-url={!builtin ? layer.tools.fontUrl || undefined : undefined}
      data-font-family={layer.tools.fontUrl ? layer.tools.fontFamily : undefined}
      data-layer={layer.id + "-" + layer.title}
      opacity={layer.type === "image" ? layer.tools.opacity : undefined}
    >
      {renderLayer(layer, isApplyRenderToCanvas)}
    </g>
  );
}
function CanvasMockupLayer({ layer, isApplyRenderToCanvas }: MockupLayerProps) {
  const context = useArtworkMockupContext();
  return (
    <NativeArtworkLayer
      layer={layer}
      layers={context.layers}
      light={context.materialLight}
      borderedLayerId={context.borderedLayerId}
      isApplyRenderToCanvas={isApplyRenderToCanvas}
    />
  );
}
/** Render the same authored layer membership through the selected plugin. */
export function ArtworkMockup(props: ArtworkMockupProps) {
  const selected = useRenderer();
  // Explicit vector export is independent of the interactive engine.
  const renderer = props.builtin ? getRenderer("svg") : selected;
  const suffix = props.idSuffix ?? (props.borderedLayerId ? "_live" : "");
  const id = "artwork_" + props.artwork.id + suffix;
  const { Surface } = renderer;
  return (
    <Surface
      width={props.artwork.width}
      height={props.artwork.high}
      id={id}
      sourceId={suffix === "_editor" || suffix === "_effect" ? undefined : id}
      displayWidth={props.builtin ? props.artwork.width : undefined}
      displayHeight={props.builtin ? props.artwork.high : undefined}
      className={clsx(styles.ArtworkMockup, "podSvg")}
      controls={props.controls}
    >
      <ArtworkMockupProvider
        materialLight={props.artwork.plan_config?.materialLight}
        layers={props.layers}
        builtin={!!props.builtin}
        borderedLayerId={props.borderedLayerId}
      >
        {props.session ? (
          <LiveArtworkMockup {...props} session={props.session} engine={renderer.id} />
        ) : (
          <StaticArtworkMockup {...props} engine={renderer.id} />
        )}
      </ArtworkMockupProvider>
    </Surface>
  );
}
/** Live children subscribe to their own snapshots, keeping unchanged paints cached. */
const LiveArtworkMockup = memo(function LiveArtworkMockup({
  session,
  engine,
  isApplyRenderToCanvas,
}: ArtworkMockupProps & { session: PreviewSession; engine: ArtworkEngine }) {
  const visibleLayers = usePreviewSnapshot(session, session.getVisibleLayers);
  const { Layer, Order } = resolveEngineAdapter(mockupLayers, engine);
  return (
    <>
      <Order ids={visibleLayers.map((layer) => layer.id)} />
      {visibleLayers.map((layer) => (
        <LiveLayer
          key={layer.id}
          id={layer.id}
          session={session}
          Layer={Layer}
          isApplyRenderToCanvas={isApplyRenderToCanvas}
        />
      ))}
    </>
  );
});
const LiveLayer = memo(function LiveLayer({
  id,
  session,
  Layer,
  isApplyRenderToCanvas,
}: {
  id: number;
  session: PreviewSession;
  Layer: ComponentType<MockupLayerProps>;
  isApplyRenderToCanvas?: boolean;
}) {
  const layer = usePreviewSnapshot(session, () => session.getLayerSnapshot(id));
  return layer ? <Layer layer={layer} isApplyRenderToCanvas={isApplyRenderToCanvas} /> : null;
});
function StaticArtworkMockup({
  layers,
  formGroups,
  engine,
  isApplyRenderToCanvas,
}: ArtworkMockupProps & { engine: ArtworkEngine }) {
  const visible = filterLayers(
    [...layers].sort((a, b) => a.index_layer - b.index_layer),
    formGroups,
  );
  const { Layer, Order } = resolveEngineAdapter(mockupLayers, engine);
  return (
    <>
      <Order ids={visible.map((layer) => layer.id)} />
      {visible.map((layer) => (
        <Layer key={layer.id} layer={layer} isApplyRenderToCanvas={isApplyRenderToCanvas} />
      ))}
    </>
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

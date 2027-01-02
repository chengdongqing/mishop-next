"use no memo";
import { useEngineAdapter } from "@pod/rendering/engines";
import { defineEngineAdapters } from "@pod/rendering/engine-contract";
import type { ComponentType } from "react";
import { modelArtworkSourceId, useCampaignComputedContext } from "../campaign-source";
import { mockupSampleCrop } from "@/modules/customization/mockup-sample";
import { SvgCompositeSurface } from "@/modules/customization/SvgCompositeSurface";
import { identityMockupPerspective } from "render-lattice/core";
import type { SvgCompositeLayer } from "render-lattice/svg";
import { modelLayerPresentation } from "../model-layer-presentation";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { ICampaignLayer, IPerspectiveTransform } from "@pod/types/campaign";
import { BoundingRect, Position } from "@pod/types/common";
import { createPerspectiveMatrix3D } from "@pod/utils/geometry";
import clsx from "clsx";
import { useMemo } from "react";
import styles from "./styles.module.css";

export default function CampaignLayer({
  layer,
  cachedRect,
  cachedMask,
  cachedPerspective,
  zIndex,
}: {
  layer: ICampaignLayer;
  cachedRect: BoundingRect | null;
  cachedMask: Position | null;
  cachedPerspective: IPerspectiveTransform | null;
  zIndex: number;
}) {
  const context = useMockupEditorContext().value;
  const { zoom, currentLayerId } = context;
  const Content = useEngineAdapter(layerAdapters);

  const presentation = modelLayerPresentation(
    layer,
    { rect: cachedRect, mask: cachedMask, perspective: cachedPerspective },
    context.previewArtwork,
    zoom,
    context.artworkUnavailableIds,
  );
  const { rect, perspective: perspectiveTransform } = presentation;

  // Native SVG uses the same projective geometry for its projected hit box.
  const matrix3d = useMemo(() => {
    if (!layer.perspective_enabled || !perspectiveTransform) {
      return "";
    }
    return createPerspectiveMatrix3D(
      rect.width * zoom,
      rect.height * zoom,
      perspectiveTransform,
      zoom,
    );
  }, [layer.perspective_enabled, perspectiveTransform, rect.width, rect.height, zoom]);

  const left = (cachedRect?.left ?? rect.left) * zoom,
    top = (cachedRect?.top ?? rect.top) * zoom,
    width = rect.width * zoom,
    height = rect.height * zoom,
    angle = rect.angle;

  return (
    <div
      data-id={layer.id}
      data-title={layer.title}
      style={{
        position: "absolute",
        visibility: layer.visible ? "visible" : "hidden",
        opacity: layer.opacity,
        zIndex,
      }}
    >
      <div
        className={clsx(
          "absolute! top-0 left-0 cursor-pointer",
          styles.layerItem,
          layer.id === currentLayerId && styles.active,
        )}
        style={{
          width,
          height,
          transform: `translate(${left}px, ${top}px) rotate(${angle}deg) ${matrix3d}`,
          willChange: layer.id === currentLayerId ? "transform" : undefined,
        }}
        role="button"
        tabIndex={0}
        aria-label={layer.title}
        aria-pressed={layer.id === currentLayerId}
        onClick={() => {
          if (layer.id !== currentLayerId) context.currentLayerId = layer.id;
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          context.currentLayerId = layer.id;
        }}
      >
        <Content presentation={presentation} />
      </div>
    </div>
  );
}

interface ModelLayerContentProps {
  presentation: ReturnType<typeof modelLayerPresentation>;
}
// Native Canvas content and selection hit tests live in the whole-model surface.
function CanvasModelLayer() {
  return null;
}
function SvgModelLayer({ presentation }: ModelLayerContentProps) {
  const { rect, source: frame, overlay, mask, perspective, sampleRegion, artworkId } = presentation;
  const art = useCampaignComputedContext().artworks.find((a) => a.id === artworkId);
  const size = sampleRegion && art ? { width: art.width, height: art.high } : undefined;
  const crop = mockupSampleCrop(sampleRegion, size);
  const source: SvgCompositeLayer["source"] =
    frame?.kind === "artwork"
      ? { kind: "reference", href: `#${modelArtworkSourceId(frame.id)}` }
      : frame?.kind === "image"
        ? { kind: "image", href: frame.url }
        : undefined;
  const selectedSource =
    sampleRegion && !crop ? undefined : source && size ? { ...source, ...size } : source;
  const content: SvgCompositeLayer = {
    x: 0,
    y: 0,
    width: rect.width,
    height: rect.height,
    fit: "contain",
    source: selectedSource,
    crop,
    mask,
    overlay,
    perspective: perspective?.curvature
      ? {
          ...identityMockupPerspective(rect.width, rect.height),
          curvature: perspective.curvature,
          bendTop: perspective.bendTop,
          bendBottom: perspective.bendBottom,
        }
      : undefined,
  };
  // Outer CSS hit geometry stays exactly aligned with existing editable
  // projected DOM handles; the library paints the local SVG composition.
  return (
    <SvgCompositeSurface
      width={rect.width}
      height={rect.height}
      layers={[content]}
      style={{
        display: "block",
        pointerEvents: "none",
        overflow: perspective?.curvature ? "visible" : undefined,
      }}
    />
  );
}
const layerAdapters = defineEngineAdapters<ComponentType<ModelLayerContentProps>>({
  svg: SvgModelLayer,
  canvas: CanvasModelLayer,
});

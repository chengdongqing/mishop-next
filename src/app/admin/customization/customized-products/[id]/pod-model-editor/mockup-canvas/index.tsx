"use no memo";
import { useRenderer, useEngineAdapter } from "@pod/rendering/engines";
import { defineEngineAdapters } from "@pod/rendering/engine-contract";
import type { ComponentType } from "react";
import { ModelCompositionCanvas, type ModelCompositionProps } from "../model-composition-canvas";
import { EditorCanvasViewport } from "@pod/components/EditorWorkspace/EditorCanvasViewport";
import { ModelGridGuides } from "../model-smart-guides";
import { useCampaignComputedContext } from "../campaign-source";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { useCanvasBoundingRect } from "@pod/hooks/artwork/useCanvasBoundingRect";
import { useInitialZoom } from "../useInitialZoom";
import { useMockupCanvasContext } from "@pod/contexts/campaign/MockupCanvasContext";
import { useCachedLayerStore } from "@pod/stores/campaign/cachedLayer";
import { useMemoizedFn } from "ahooks";
import { useEditorViewportSize } from "@pod/hooks/artwork/useEditorViewportSize";
import { useGuideCleanup } from "@pod/components/EditorWorkspace/EditorGridGuides";
import { useRef } from "react";
import { useShallow } from "zustand/react/shallow";
import CampaignLayer from "../campaign-layer";
import LayerControl from "../layer-control";

const svgImages = new Map<string, boolean>();
function svgImageReady(href: string) {
  if (!href || href.startsWith("#")) return true;
  if (svgImages.has(href)) return svgImages.get(href)!;
  if (svgImages.size >= 128) svgImages.delete(svgImages.keys().next().value!);
  svgImages.set(href, false);
  const img = new Image();
  const done = () => svgImages.set(href, true);
  img.onload = () => {
    void img
      .decode()
      .catch(() => {})
      .finally(done);
  };
  img.onerror = done;
  img.src = href;
  return false;
}
function svgModelReady(viewport: HTMLElement) {
  const surface = viewport.querySelector("[data-editor-canvas-surface]");
  if (!surface) return false;
  if (![...surface.querySelectorAll<HTMLImageElement>("img")].every((img) => img.complete))
    return false;
  const refs = [...surface.querySelectorAll("svg use[href]")];
  const sources: Element[] = [];
  for (const ref of refs) {
    const href = ref.getAttribute("href");
    if (!href?.startsWith("#")) continue;
    const source = document.getElementById(href.slice(1));
    if (!(source instanceof SVGSVGElement)) return false;
    if (
      ![
        ...source.querySelectorAll("[data-renderlattice-layer],[data-renderlattice-auxiliary]"),
      ].every(
        (layer) =>
          layer.hasAttribute("data-renderlattice-ready") ||
          layer.hasAttribute("data-renderlattice-error"),
      )
    )
      return false;
    sources.push(source);
  }
  return [surface, ...sources].every((source) =>
    [...source.querySelectorAll("svg image[href], image[href]")].every((image) =>
      svgImageReady(image.getAttribute("href") ?? ""),
    ),
  );
}

export default function MockupCanvas() {
  const renderer = useRenderer();
  const Composition = useEngineAdapter(compositionAdapters);
  const { image, imageSize } = useCampaignComputedContext();
  const context = useMockupEditorContext().value;
  const { layers, zoom, currentLayerId } = context;
  // Derive the editing controls from the exact same selection as the artwork
  // composition, rather than a separately computed mutable proxy.
  const currentLayer = layers.find((layer) => layer.id === currentLayerId);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const containerSize = useEditorViewportSize(containerRef);

  const { size, margin } = useCanvasBoundingRect(containerSize, imageSize, zoom);

  const { cachedRect, cachedMask, cachedPerspective, guides } = useCachedLayerStore(
    useShallow((s) => ({
      cachedRect: s.cachedRect,
      cachedMask: s.cachedMask,
      cachedPerspective: s.cachedPerspective,
      guides: s.guides,
    })),
  );
  const { containerSize: fitContainerSize, productImageSize } = useMockupCanvasContext();
  useInitialZoom(fitContainerSize, productImageSize);
  const clear = useMemoizedFn(() => useCachedLayerStore.getState().setGuides([]));
  useGuideCleanup(clear, context.smartGuides);

  const clearSelection = useMemoizedFn(() => {
    const selected = context.layers.find((layer) => layer.id === context.currentLayerId);
    if (!selected) return;
    // Transient selection/geometry only; retain the authored mask and
    // perspective settings and never add an undo entry for deselection.
    selected.mask_editing = false;
    selected.perspective_editing = false;
    const store = useCachedLayerStore.getState();
    store.setCachedRect(null);
    store.setCachedMask(null);
    store.setCachedPerspective(null);
    store.setGuides([]);
    context.currentLayerId = null;
  });

  const canvas = renderer.controls === "surface";
  const controls = currentLayer?.visible ? (
    <LayerControl key={currentLayer.id} layer={currentLayer} zoom={zoom} />
  ) : null;
  const composition: ModelCompositionProps = {
    imageUrl: image?.image_url,
    imageSize,
    backgroundColor: context.backgroundColor,
    layers,
    unavailableArtworkIds: context.artworkUnavailableIds,
    currentLayerId,
    zoom,
    previewArtwork: context.previewArtwork,
    cachedRect,
    cachedMask,
    cachedPerspective,
    showGrid: context.showGrid,
    smartGuides: context.smartGuides,
    guides,
    onSelect: (id) => {
      context.currentLayerId = id;
    },
  };
  return (
    <EditorCanvasViewport
      containerRef={containerRef}
      engineKey={renderer.id}
      engineReady={(viewport) =>
        canvas
          ? !!viewport.querySelector("canvas[data-model-composition-canvas][data-ready]")
          : svgModelReady(viewport)
      }
      zoom={zoom}
      artboardKey={image?.image_url}
      size={size}
      margin={margin}
      onEmptyWorkspaceClick={clearSelection}
      controls={
        canvas ? (
          <div style={{ position: "absolute", ...margin, ...size, zIndex: 2 }}>
            <Composition {...composition} />
          </div>
        ) : (
          controls && <div style={{ position: "absolute", ...margin, ...size }}>{controls}</div>
        )
      }
    >
      {!canvas && (
        <>
          <Composition {...composition} />
          <ModelLayerHitBoxes
            layers={layers}
            currentLayerId={currentLayerId}
            cachedRect={cachedRect}
            cachedMask={cachedMask}
            cachedPerspective={cachedPerspective}
          />
          <ModelGridGuides />
        </>
      )}
    </EditorCanvasViewport>
  );
}

function ModelLayerHitBoxes({
  layers,
  currentLayerId,
  cachedRect,
  cachedMask,
  cachedPerspective,
}: Pick<
  ModelCompositionProps,
  "layers" | "currentLayerId" | "cachedRect" | "cachedMask" | "cachedPerspective"
>) {
  "use no memo";
  return (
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
  );
}
const compositionAdapters = defineEngineAdapters<ComponentType<ModelCompositionProps>>({
  svg: ({ imageUrl, backgroundColor }) => (
    <img
      alt="Background layer"
      src={imageUrl}
      style={{ width: "100%", height: "100%", backgroundColor }}
      draggable={false}
    />
  ),
  canvas: ModelCompositionCanvas,
});

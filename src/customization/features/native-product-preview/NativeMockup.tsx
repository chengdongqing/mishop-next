"use client";
import { useEngineAdapter, useRenderer } from "@pod/rendering/engines";
import { defineEngineAdapters } from "@pod/rendering/engine-contract";
import type { ComponentType } from "react";
import { CanvasMockup } from "./CanvasMockup";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { SvgCompositeSurface } from "@/modules/customization/SvgCompositeSurface";
import {
  nativeMockupFrameId,
  nativeMockupSvgCompositeLayer,
} from "@/modules/customization/native-mockup-composite";
import {
  nativeMockupPlacement,
  type NativeMockupComposition,
  type NativeMockupLayer,
} from "@/modules/customization/native-mockup";
import { mockupPerspectiveCss } from "render-lattice/core";
import {
  mockupReadiness,
  positiveMockupScale,
  verifyMockupImage,
} from "@/modules/customization/native-mockup-readiness";
import { observeNativeArtworkReadiness } from "./native-artwork-readiness";
import { NativeMockupSkeleton } from "./NativePersonalizationSkeleton";

type OverlayProps = {
  layers: NativeMockupLayer[];
  width: number;
  height: number;
  local?: boolean;
  draftArtworkId?: number;
  onPaintReady?: () => void;
};
function SvgMockupOverlay({ layers, width, height, local, draftArtworkId }: OverlayProps) {
  return (
    <SvgCompositeSurface
      width={width}
      height={height}
      layers={layers.map((layer) => nativeMockupSvgCompositeLayer(layer, local, draftArtworkId))}
      className={
        local ? undefined : "pointer-events-none absolute! inset-0 h-full w-full object-contain"
      }
      style={local ? { display: "block", overflow: "visible" } : undefined}
    />
  );
}
const overlayAdapters = defineEngineAdapters<ComponentType<OverlayProps>>({
  svg: SvgMockupOverlay,
  canvas: CanvasMockup,
});
/** Composes the existing live native artwork SVG, not a second rendering session.
 * Native Canvas uses one composited surface even for perspective layers.
 * SVG keeps vector references and the library's native homography transform. */
export default function NativeMockup({
  composition,
  skuId,
  labels,
  showCaption = true,
  thumbnail = false,
  draftArtworkId,
}: {
  composition: NativeMockupComposition;
  skuId: number;
  showCaption?: boolean;
  thumbnail?: boolean;
  draftArtworkId?: number;
  labels?: {
    assetInvalid: string;
    perspectiveUnsupported: string;
    artworkLoading: string;
    layoutLoading: string;
    imageLoading: string;
    caption: string;
  };
}) {
  const Overlay = useEngineAdapter(overlayAdapters);
  const nativeCanvas = useRenderer().id === "canvas";
  const canvasRef = useRef<HTMLDivElement>(null);
  const artworkIds = useMemo(
    () => [
      ...new Set(
        composition.layers.flatMap((l) =>
          l.type === "image" ? [] : [nativeMockupFrameId(l.artworkId, draftArtworkId)],
        ),
      ),
    ],
    [composition.layers, draftArtworkId],
  );
  const hasPerspective = composition.layers.some((l) => !!l.perspective);
  const [ready, setReady] = useState(false),
    [scale, setScale] = useState(0),
    [perspectiveSupported, setPerspectiveSupported] = useState(true);
  const [image, setImage] = useState<{ key: string; valid: boolean } | null>(null),
    [overlays, setOverlays] = useState<{ key: string; valid: boolean } | null>(null);
  const [paintedKey, setPaintedKey] = useState("");
  const baseKey = `${composition.imageUrl}:${composition.width}:${composition.height}`;
  const overlaySources = useMemo(
    () =>
      composition.layers.flatMap((l) =>
        l.type === "image" ? [{ url: l.imageUrl, width: l.imageWidth, height: l.imageHeight }] : [],
      ),
    [composition.layers],
  );
  const overlayKey = JSON.stringify(overlaySources);
  const paintKey = baseKey + overlayKey + artworkIds.join(",");
  const onPaintReady = useCallback(() => setPaintedKey(paintKey), [paintKey]);
  const baseStatus = image?.key === baseKey ? (image.valid ? "ready" : "invalid") : "loading";
  const overlayStatus = !overlaySources.length
    ? "ready"
    : overlays?.key === overlayKey
      ? overlays.valid
        ? "ready"
        : "invalid"
      : "loading";
  const applies = !composition.skuIds.length || composition.skuIds.includes(skuId);
  useEffect(() => {
    let cancelled = false;
    void verifyMockupImage({
      url: composition.imageUrl,
      width: composition.width,
      height: composition.height,
    }).then(
      () => {
        if (!cancelled) setImage({ key: baseKey, valid: true });
      },
      () => {
        if (!cancelled) setImage({ key: baseKey, valid: false });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [baseKey, composition.imageUrl, composition.width, composition.height]);
  useEffect(() => observeNativeArtworkReadiness(artworkIds, setReady), [artworkIds]);
  useEffect(() => {
    let cancelled = false;
    void Promise.all(overlaySources.map((source) => verifyMockupImage(source))).then(
      () => {
        if (!cancelled) setOverlays({ key: overlayKey, valid: true });
      },
      () => {
        if (!cancelled) setOverlays({ key: overlayKey, valid: false });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [overlaySources, overlayKey]);
  useLayoutEffect(() => {
    if (!hasPerspective || !applies) return;
    const node = canvasRef.current;
    if (!node) return;
    const update = () => {
      setPerspectiveSupported(
        nativeCanvas || CSS.supports("transform", "matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)"),
      );
      setScale(positiveMockupScale(node.getBoundingClientRect().width, composition.width));
    };
    update();
    const frame = requestAnimationFrame(update);
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [hasPerspective, composition.width, skuId, applies, nativeCanvas]);
  if (!applies) return null;
  const readiness = mockupReadiness({
    artworkReady: ready,
    baseStatus,
    overlayStatus,
    perspective: hasPerspective,
    perspectiveSupported,
    scale,
  });
  const show = readiness === "ready";
  const complete = show && (!nativeCanvas || paintedKey === paintKey);
  const failed = readiness === "asset-invalid" || readiness === "perspective-unsupported";
  const Container = thumbnail ? "div" : "figure";
  return (
    <Container
      className="m-0 w-full"
      aria-label={thumbnail ? undefined : composition.name}
      aria-hidden={thumbnail || undefined}
      data-native-mockup={composition.id}
      data-mockup-readiness={show && !complete ? "raster-loading" : readiness}
      data-mockup-mode={hasPerspective ? "perspective" : "flat"}
    >
      <div
        ref={canvasRef}
        className="relative isolate w-full overflow-hidden bg-white"
        style={{
          aspectRatio: `${composition.width} / ${composition.height}`,
          ...(composition.backgroundColor ? { backgroundColor: composition.backgroundColor } : {}),
        }}
      >
        <div className="absolute inset-0" style={{ visibility: complete ? "visible" : "hidden" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={baseKey}
            className="absolute! inset-0 h-full w-full object-contain"
            src={composition.imageUrl}
            alt=""
          />
          {show && (!hasPerspective || nativeCanvas) && (
            <Overlay
              layers={composition.layers}
              width={composition.width}
              height={composition.height}
              draftArtworkId={draftArtworkId}
              onPaintReady={nativeCanvas ? onPaintReady : undefined}
            />
          )}
          {show && hasPerspective && !nativeCanvas && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute! top-0 left-0 origin-top-left"
              style={{
                width: composition.width,
                height: composition.height,
                transform: `scale(${scale})`,
              }}
            >
              {composition.layers.map((layer) => {
                const p = nativeMockupPlacement(layer);
                return (
                  <div
                    key={layer.id}
                    className="pointer-events-none absolute! origin-center"
                    data-mockup-layer={layer.id}
                    style={{
                      left: p.left,
                      top: p.top,
                      width: layer.width,
                      height: layer.height,
                      opacity: layer.visible === false ? 0 : layer.opacity,
                      transform: `rotate(${layer.angle}deg)`,
                    }}
                  >
                    <div
                      data-mockup-warp=""
                      style={{
                        width: layer.width,
                        height: layer.height,
                        transformOrigin: "0 0",
                        transform: layer.perspective
                          ? mockupPerspectiveCss(layer.width, layer.height, layer.perspective)
                          : undefined,
                      }}
                    >
                      <Overlay
                        layers={[layer]}
                        width={layer.width}
                        height={layer.height}
                        local
                        draftArtworkId={draftArtworkId}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {!complete && !failed && (
          <NativeMockupSkeleton
            label={
              readiness === "artwork-loading"
                ? (labels?.artworkLoading ?? "加载定制设计")
                : readiness === "layout-loading"
                  ? (labels?.layoutLoading ?? "加载模型布局")
                  : (labels?.imageLoading ?? "加载模型图片")
            }
          />
        )}
        {failed && !thumbnail && (
          <div
            role="alert"
            className="absolute! inset-x-0 bottom-0 bg-white/90 p-2 text-center text-[12px] text-[#262626]"
          >
            {readiness === "asset-invalid"
              ? (labels?.assetInvalid ?? "模型图片不可用或尺寸不匹配")
              : (labels?.perspectiveUnsupported ?? "此设备不支持透视预览")}
          </div>
        )}
      </div>
      {showCaption && !thumbnail && (
        <figcaption className="py-1.5 text-[12px] text-inherit">
          {composition.name} · {labels?.caption ?? "商品效果示意，非印刷文件"}
        </figcaption>
      )}
    </Container>
  );
}

"use client";
import { useEngineAdapter } from "@pod/rendering/engines";
import { defineEngineAdapters } from "@pod/rendering/engine-contract";
import type { ComponentType } from "react";
import { CanvasMockup } from "./CanvasMockup";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  nativeMockupPlacement,
  type NativeMockupComposition,
  type NativeMockupLayer,
} from "@/modules/customization/native-mockup";
import { mockupPerspectiveCss } from "@/modules/customization/native-mockup-perspective";
import {
  mockupReadiness,
  positiveMockupScale,
  verifyMockupImage,
} from "@/modules/customization/native-mockup-readiness";
import { observeNativeArtworkReadiness } from "./native-artwork-readiness";
import { NativeMockupSkeleton } from "./NativePersonalizationSkeleton";

function Mask({ layer, id }: { layer: NativeMockupLayer; id: string }) {
  return layer.mask ? (
    <clipPath id={id} clipPathUnits="userSpaceOnUse">
      <rect
        x={layer.mask.left}
        y={layer.mask.top}
        width={layer.mask.width}
        height={layer.mask.height}
      />
    </clipPath>
  ) : null;
}
function Content({ layer }: { layer: NativeMockupLayer }) {
  return layer.type === "image" ? (
    <image
      href={layer.imageUrl}
      x={0}
      y={0}
      width={layer.width}
      height={layer.height}
      preserveAspectRatio="none"
    />
  ) : (
    <use
      href={`#artwork_${layer.artworkId}`}
      x={0}
      y={0}
      width={layer.width}
      height={layer.height}
    />
  );
}
type OverlayProps = { layers: NativeMockupLayer[]; width: number; height: number; local?: boolean };
function SvgMockupOverlay({ layers, width, height, local }: OverlayProps) {
  const instance = useId();
  return (
    <svg
      aria-hidden="true"
      className={
        local ? undefined : "pointer-events-none absolute! inset-0 h-full w-full object-contain"
      }
      width={local ? width : undefined}
      height={local ? height : undefined}
      viewBox={`0 0 ${width} ${height}`}
      style={local ? { display: "block" } : undefined}
    >
      <defs>
        {layers.map((layer) => (
          <Mask key={layer.id} layer={layer} id={`${instance}-mask-${layer.id}`} />
        ))}
      </defs>
      {layers.map((layer) => (
        <g
          key={layer.id}
          transform={local ? undefined : nativeMockupPlacement(layer).transform}
          opacity={local ? undefined : layer.visible === false ? 0 : layer.opacity}
          clipPath={layer.mask ? `url(#${instance}-mask-${layer.id})` : undefined}
        >
          <Content layer={layer} />
        </g>
      ))}
    </svg>
  );
}
const overlayAdapters = defineEngineAdapters<ComponentType<OverlayProps>>({
  svg: SvgMockupOverlay,
  canvas: CanvasMockup,
});
/** Composes the existing live native artwork SVG, not a second rendering session.
 * Flat compositions share a single SVG; projective layers use the exact
 * homography in a scaled pixel stage, with the same local mask/rotation. */
export default function NativeMockup({
  composition,
  skuId,
  labels,
  showCaption = true,
  thumbnail = false,
}: {
  composition: NativeMockupComposition;
  skuId: number;
  showCaption?: boolean;
  thumbnail?: boolean;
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
  const canvasRef = useRef<HTMLDivElement>(null);
  const artworkIds = useMemo(
    () => [
      ...new Set(composition.layers.flatMap((l) => (l.type === "image" ? [] : [l.artworkId]))),
    ],
    [composition.layers],
  );
  const hasPerspective = composition.layers.some((l) => !!l.perspective);
  const [ready, setReady] = useState(false),
    [scale, setScale] = useState(0),
    [perspectiveSupported, setPerspectiveSupported] = useState(true);
  const [image, setImage] = useState<{ key: string; valid: boolean } | null>(null),
    [overlays, setOverlays] = useState<{ key: string; valid: boolean } | null>(null);
  const baseKey = `${composition.imageUrl}:${composition.width}:${composition.height}`;
  const overlaySources = useMemo(
    () =>
      composition.layers.flatMap((l) =>
        l.type === "image" ? [{ url: l.imageUrl, width: l.imageWidth, height: l.imageHeight }] : [],
      ),
    [composition.layers],
  );
  const overlayKey = JSON.stringify(overlaySources);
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
        CSS.supports("transform", "matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)"),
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
  }, [hasPerspective, composition.width, skuId, applies]);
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
  const failed = readiness === "asset-invalid" || readiness === "perspective-unsupported";
  const Container = thumbnail ? "div" : "figure";
  return (
    <Container
      className="m-0 w-full"
      aria-label={thumbnail ? undefined : composition.name}
      aria-hidden={thumbnail || undefined}
      data-native-mockup={composition.id}
      data-mockup-readiness={readiness}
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
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={baseKey}
          className="absolute! inset-0 h-full w-full object-contain"
          src={composition.imageUrl}
          alt=""
        />
        {show && !hasPerspective && (
          <Overlay
            layers={composition.layers}
            width={composition.width}
            height={composition.height}
          />
        )}
        {show && hasPerspective && (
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
                    <Overlay layers={[layer]} width={layer.width} height={layer.height} local />
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {!show && !failed && (
          <NativeMockupSkeleton
            label={
              readiness === "artwork-loading"
                ? (labels?.artworkLoading ?? "加载定制设计")
                : readiness === "layout-loading"
                  ? (labels?.layoutLoading ?? "加载样机布局")
                  : (labels?.imageLoading ?? "加载样机图片")
            }
          />
        )}
        {failed && !thumbnail && (
          <div
            role="alert"
            className="absolute! inset-x-0 bottom-0 bg-white/90 p-2 text-center text-[12px] text-[#262626]"
          >
            {readiness === "asset-invalid"
              ? (labels?.assetInvalid ?? "样机图片不可用或尺寸不匹配")
              : (labels?.perspectiveUnsupported ?? "此设备不支持透视样机")}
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

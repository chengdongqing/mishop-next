"use client";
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
import styles from "./NativeMockup.module.css";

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
/** Composes the existing live native artwork SVG, not a second rendering session.
 * Flat compositions share a single SVG; projective layers use the exact
 * homography in a scaled pixel stage, with the same local mask/rotation. */
export default function NativeMockup({
  composition,
  skuId,
}: {
  composition: NativeMockupComposition;
  skuId: number;
}) {
  const instance = useId();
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
  useEffect(() => {
    let handle: number | undefined;
    const check = () => {
      handle = undefined;
      setReady(
        artworkIds.every((id) => {
          const nodes = document.querySelectorAll(`svg[id="artwork_${id}"]`);
          return (
            nodes.length === 1 &&
            nodes[0] instanceof SVGSVGElement &&
            nodes[0].viewBox.baseVal.width > 0 &&
            nodes[0].viewBox.baseVal.height > 0
          );
        }),
      );
    };
    check();
    const observer = new MutationObserver(() => {
      if (handle === undefined) handle = requestAnimationFrame(check);
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["id", "viewBox", "width", "height"],
    });
    return () => {
      observer.disconnect();
      if (handle !== undefined) cancelAnimationFrame(handle);
    };
  }, [artworkIds]);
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
  return (
    <figure
      className={styles.figure}
      aria-label={composition.name}
      data-native-mockup={composition.id}
      data-mockup-readiness={readiness}
      data-mockup-mode={hasPerspective ? "perspective" : "flat"}
    >
      <div
        ref={canvasRef}
        className={styles.canvas}
        style={{ aspectRatio: `${composition.width} / ${composition.height}` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={baseKey} className={styles.base} src={composition.imageUrl} alt="" />
        {show && !hasPerspective && (
          <svg
            aria-hidden="true"
            className={styles.overlay}
            viewBox={`0 0 ${composition.width} ${composition.height}`}
          >
            <defs>
              {composition.layers.map((layer) => (
                <Mask key={layer.id} layer={layer} id={`${instance}-mask-${layer.id}`} />
              ))}
            </defs>
            {composition.layers.map((layer) => (
              <g
                key={layer.id}
                transform={nativeMockupPlacement(layer).transform}
                opacity={layer.opacity}
                clipPath={layer.mask ? `url(#${instance}-mask-${layer.id})` : undefined}
              >
                <Content layer={layer} />
              </g>
            ))}
          </svg>
        )}
        {show && hasPerspective && (
          <div
            aria-hidden="true"
            className={styles.pixelStage}
            style={{
              width: composition.width,
              height: composition.height,
              transform: `scale(${scale})`,
            }}
          >
            {composition.layers.map((layer) => {
              const p = nativeMockupPlacement(layer),
                maskId = `${instance}-mask-${layer.id}`;
              return (
                <div
                  key={layer.id}
                  className={styles.pixelLayer}
                  data-mockup-layer={layer.id}
                  style={{
                    left: p.left,
                    top: p.top,
                    width: layer.width,
                    height: layer.height,
                    opacity: layer.opacity,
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
                    <svg
                      width={layer.width}
                      height={layer.height}
                      viewBox={`0 0 ${layer.width} ${layer.height}`}
                      style={{ display: "block" }}
                    >
                      <defs>
                        <Mask layer={layer} id={maskId} />
                      </defs>
                      <g clipPath={layer.mask ? `url(#${maskId})` : undefined}>
                        <Content layer={layer} />
                      </g>
                    </svg>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {!show && (
          <div role="status" className={styles.status}>
            {readiness === "asset-invalid"
              ? "样机图片不可用或尺寸不匹配"
              : readiness === "perspective-unsupported"
                ? "此设备不支持透视样机"
                : readiness === "artwork-loading"
                  ? "等待实时设计…"
                  : readiness === "layout-loading"
                    ? "等待样机布局…"
                    : "等待样机图片加载…"}
          </div>
        )}
      </div>
      <figcaption className={styles.caption}>
        {composition.name} · 商品效果示意，非印刷文件
      </figcaption>
    </figure>
  );
}

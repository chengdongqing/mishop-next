"use no memo";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { ICampaignLayer, IPerspectiveTransform } from "@pod/types/campaign";
import { BoundingRect, Position } from "@pod/types/common";
import { createPerspectiveMatrix3D } from "@pod/utils/geometry";
import classNames from "classnames";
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

  // 位置和遮罩信息
  const rect = layer.rect;
  const mask = layer.mask_position;

  const maskLeft = cachedMask?.left ?? mask?.left,
    maskTop = cachedMask?.top ?? mask?.top,
    maskWidth = cachedMask?.width ?? mask?.width,
    maskHeight = cachedMask?.height ?? mask?.height;
  // 遮罩位置
  const maskPosition =
    layer.mask_enabled && maskLeft !== undefined && maskTop !== undefined
      ? `${maskLeft * zoom}px ${maskTop * zoom}px`
      : undefined;
  // 遮罩大小
  const maskSize =
    layer.mask_enabled && maskWidth !== undefined && maskHeight !== undefined
      ? `${maskWidth * zoom}px ${maskHeight * zoom}px`
      : undefined;

  // 透视3D矩阵
  const perspectiveTransform = cachedPerspective ?? layer.perspective_transform;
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
    width = (cachedRect?.width ?? rect.width) * zoom,
    height = (cachedRect?.height ?? rect.height) * zoom,
    angle = cachedRect?.angle ?? rect.angle;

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
        className={classNames(
          "absolute! top-0 left-0 cursor-pointer",
          styles.layerItem,
          layer.id === currentLayerId && styles.active,
        )}
        style={{
          width,
          height,
          transform: `translate(${left}px, ${top}px) rotate(${angle}deg) ${matrix3d}`,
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
        {layer.type !== "print" || context.previewArtwork ? (
          layer.type === "print" && !layer.url && layer.artwork_id ? (
            <svg
              width="100%"
              height="100%"
              viewBox={`0 0 ${rect.width} ${rect.height}`}
              style={{
                backgroundColor: layer.mask_enabled ? "rgba(76, 194, 73, 0.5)" : undefined,
                maskPosition,
                maskSize,
                maskImage: "linear-gradient(black,black)",
                maskRepeat: "no-repeat",
              }}
            >
              <use href={`#artwork_${layer.artwork_id}`} width={rect.width} height={rect.height} />
            </svg>
          ) : (
            <img
              src={layer.url}
              alt={layer.title}
              style={{
                objectFit: "contain",
                backgroundColor: layer.mask_enabled ? "rgba(76, 194, 73, 0.5)" : undefined,
                maskPosition,
                maskSize,
              }}
              draggable={false}
            />
          )
        ) : (
          <div
            className={classNames(styles.overlayWrapper, "flex items-center justify-center")}
            style={{
              backgroundColor: layer.mask_enabled
                ? "rgba(76, 194, 73, 0.5)"
                : "rgba(13, 38, 143, .5)",
              maskPosition,
              maskSize,
            }}
          >
            <div
              className="text-white text-[40px] font-medium"
              style={{
                fontSize: Math.max((cachedRect?.width ?? rect.width) * zoom * 0.08, 12),
              }}
            >
              {layer.title}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

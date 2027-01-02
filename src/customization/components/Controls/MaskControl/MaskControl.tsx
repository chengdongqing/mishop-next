import { BoundingRect, Position } from "@pod/types/common";
import { setMouseEventListener } from "@pod/utils/document";
import type { IPerspectiveTransform } from "@pod/types/campaign";
import {
  normalizeMask,
  updateMaskGeometry,
  createLayerPointerMapper,
  projectCylinderX,
  projectSurfaceLocal,
  hasMockupBend,
  mockupBoundary,
} from "render-lattice/core";
import React from "react";
import styles from "./MaskControl.module.css";
import {
  projectionDirections,
  rectCorners,
  controlTokens,
  projectionCursor,
} from "render-lattice/editor";

interface MaskControlProps {
  // 缩放系数
  zoom: number;
  // 3d矩阵参数
  matrix3d?: string | null;
  highlight?: boolean;
  perspective?: IPerspectiveTransform;
  // 遮罩位置和大小
  position: Position;
  // 容器位置和大小
  containerRect: BoundingRect;

  // 鼠标按下回调
  onMouseDown?(): void;

  // 鼠标松开回调
  onMouseUp?(): void;

  // 数据更新回调
  onChange(position: Position): void;
}

/**
 * 遮罩编辑控件
 */
export function MaskControl({
  zoom,
  matrix3d,
  highlight = false,
  perspective,
  position,
  containerRect,
  onMouseDown,
  onMouseUp,
  onChange,
}: MaskControlProps) {
  const mask = normalizeMask(position, containerRect);
  // The outer CSS homography remains planar; project the mask's horizontal
  // edges in cylinder space before positioning its handles inside that parent.
  const curve = perspective?.curvature ?? 0;
  const mapX = (x: number) =>
    projectCylinderX(x / containerRect.width, curve) * containerRect.width;
  const projectedLeft = curve ? mapX(mask.left) : mask.left;
  const projectedRight = curve ? mapX(mask.left + mask.width) : mask.left + mask.width;
  const projectedWidth = projectedRight - projectedLeft;
  const corners = rectCorners({ left: 0, top: 0, width: projectedWidth, height: mask.height });

  function handleGesture(e: React.MouseEvent<HTMLElement | SVGElement>, direction?: string) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const wrapper = e.currentTarget.closest<HTMLElement>("[data-editor-mask-control]");
    const parent = wrapper?.parentElement;
    if (!parent || !Number.isFinite(zoom) || zoom <= 0) return;
    const container = parent.getBoundingClientRect();
    const toLocal = createLayerPointerMapper(
      containerRect,
      zoom,
      { x: container.left, y: container.top },
      perspective,
    );
    const initial = { ...mask };
    const start = toLocal({ x: e.clientX, y: e.clientY });
    onMouseDown?.();
    setMouseEventListener((event) => {
      const point = toLocal({ x: event.clientX, y: event.clientY });
      onChange(
        updateMaskGeometry(
          initial,
          containerRect,
          {
            x: point.x - start.x,
            y: point.y - start.y,
          },
          direction,
        ),
      );
    }, onMouseUp);
  }

  const bent = !!perspective && hasMockupBend(perspective);
  const project = (p: { x: number; y: number }) =>
    perspective
      ? projectSurfaceLocal(p, containerRect.width, containerRect.height, perspective)
      : p;
  const outline = (region: Position) =>
    mockupBoundary(region.width, region.height)
      .map((p) => project({ x: p.x + region.left, y: p.y + region.top }))
      .map((p) => `${p.x * zoom},${p.y * zoom}`)
      .join(" ");
  return (
    <div
      data-editor-mask-control=""
      className={styles.mask_control_wrapper}
      style={{
        top: containerRect.top * zoom,
        left: containerRect.left * zoom,
        width: containerRect.width * zoom,
        height: containerRect.height * zoom,
        transform: `rotate(${containerRect.angle}deg) ${matrix3d || ""}`,
        boxShadow: bent ? "none" : undefined,
      }}
    >
      {bent ? (
        <>
          <svg
            width="100%"
            height="100%"
            className="absolute inset-0 overflow-visible"
            style={{ pointerEvents: "none" }}
            aria-hidden="true"
          >
            <polygon
              points={outline({
                left: 0,
                top: 0,
                width: containerRect.width,
                height: containerRect.height,
              })}
              fill="none"
              stroke="var(--editor-selection,#00c4cc)"
              strokeWidth="1"
            />
            <polygon
              points={outline(mask)}
              fill={highlight ? "rgba(76,194,73,.34)" : "transparent"}
              stroke="#4cc249"
              strokeWidth="2"
              style={{ pointerEvents: "all", cursor: "move" }}
              onMouseDown={(e) => handleGesture(e)}
            />
          </svg>
          {rectCorners(mask).map((point, index) => {
            const direction = projectionDirections[index],
              p = project(point);
            return (
              <span
                key={direction}
                data-editor-mask-resize={direction}
                className={styles.point_item}
                style={{
                  position: "absolute",
                  left: p.x * zoom,
                  top: p.y * zoom,
                  width: controlTokens.corner * 2,
                  height: controlTokens.corner * 2,
                  borderRadius: "50%",
                  background: "var(--editor-handle-surface,#fff)",
                  boxShadow: "var(--editor-handle-shadow,0 2px 6px rgba(0,0,0,.24))",
                  transform: "translate(-50%,-50%)",
                  cursor: projectionCursor("mask", direction),
                }}
                onMouseDown={(e) => handleGesture(e, direction)}
              />
            );
          })}
        </>
      ) : (
        <div
          className={styles.mask_control}
          style={{
            top: mask.top * zoom,
            left: projectedLeft * zoom,
            width: projectedWidth * zoom,
            height: mask.height * zoom,
            backgroundColor: highlight ? "rgba(76,194,73,.34)" : undefined,
          }}
          onMouseDown={(e) => handleGesture(e)}
        >
          <div className={styles.points}>
            {projectionDirections.map((direction, index) => (
              <span
                key={direction}
                data-editor-mask-resize={direction}
                className={styles.point_item}
                style={{
                  left: corners[index].x * zoom - controlTokens.border,
                  top: corners[index].y * zoom - controlTokens.border,
                  width: controlTokens.corner * 2,
                  height: controlTokens.corner * 2,
                  transform: "translate(-50%, -50%)",
                  cursor: projectionCursor("mask", direction),
                }}
                onMouseDown={(e) => {
                  handleGesture(e, direction);
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

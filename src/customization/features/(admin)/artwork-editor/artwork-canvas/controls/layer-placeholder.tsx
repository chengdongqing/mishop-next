import type { IArtworkLayer } from "@pod/types/artwork";
import type { BoundingRect } from "@pod/types/common";
import clsx from "clsx";
import type React from "react";
import styles from "../styles.module.css";
import { calculateTranslate } from "../utils";

/**
 * 占位框
 */
export function LayerPlaceholder({
  layer,
  isActive,
  width,
  height,
  zoom,
  cachedRect = null,
  onClick,
}: {
  layer: IArtworkLayer;
  isActive: boolean;
  width: number;
  height: number;
  zoom: number;
  cachedRect?: BoundingRect | null;
  onClick(e: React.MouseEvent<SVGRectElement>): void;
}) {
  const { tools } = layer;
  const { translateX, translateY } = calculateTranslate(layer, cachedRect, zoom);
  const pivotX =
    layer.type === "text" && tools.textAlign === "left"
      ? 0
      : layer.type === "text" && tools.textAlign === "right"
        ? width
        : width / 2;

  return (
    <rect
      data-hit-area=""
      className={clsx(styles.layerItem, isActive && styles.active)}
      width={width}
      height={height}
      fill="transparent"
      vectorEffect="non-scaling-stroke"
      pointerEvents="all"
      transform={`translate(${translateX} ${translateY}) rotate(${cachedRect?.angle ?? tools.angle} ${pivotX} ${height / 2})`}
      onClick={(e) => {
        e.stopPropagation();
        onClick(e);
      }}
    />
  );
}

import { IArtworkLayer } from "@pod/types/artwork";
import { BoundingRect } from "@pod/types/common";
import classNames from "classnames";
import React, { memo } from "react";
import styles from "../styles.module.css";
import { calculateTranslate } from "../utils";

const ColorLayer = memo(function ColorLayer({
  layer,
  zoom,
  cachedRect,
  isActive,
  onClick,
}: {
  layer: IArtworkLayer;
  zoom: number;
  cachedRect: BoundingRect | null;
  isActive: boolean;
  onClick(layer: IArtworkLayer, e: React.MouseEvent<SVGRectElement>): void;

  /* 性能优化专用 */
  left: number;
  top: number;
  width: number;
  height: number;
  angle: number;
  fill?: string;
}) {
  const { tools } = layer;
  const { translateX, translateY } = calculateTranslate(layer, cachedRect, zoom);

  const width = (cachedRect?.width ?? tools.width) * zoom;
  const height = (cachedRect?.height ?? tools.height) * zoom;
  return (
    <rect
      className={classNames(styles.layerItem, isActive && styles.active)}
      fill={tools.fill || "transparent"}
      width={width}
      height={height}
      transform={`translate(${translateX} ${translateY}) rotate(${cachedRect?.angle ?? tools.angle} ${width / 2} ${height / 2})`}
      pointerEvents="all"
      vectorEffect="non-scaling-stroke"
      onClick={(e) => {
        e.stopPropagation();
        onClick(layer, e);
      }}
    />
  );
});

export default ColorLayer;

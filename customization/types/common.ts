import { RefObject } from "react";

/**
 * 坐标点模型
 */
export type Point = {
  x: number;
  y: number;
};

/**
 * 大小模型
 */
export type Size = {
  width: number;
  height: number;
};

/**
 * 位置模型
 */
export interface Position extends Size {
  top: number;
  left: number;
}

// X轴的原点类型
export type OriginX = "left" | "center" | "right";
// Y轴的原点类型
export type OriginY = "top" | "center" | "bottom";

/**
 * 边界模型
 */
export interface BoundingRect extends Position {
  angle: number;
  originX?: OriginX;
  originY?: OriginY;
  scaleX?: number;
  scaleY?: number;
}

/**
 * 选择器选项模型
 */
export interface ISelectOption {
  id: number;
  name: string;
}

export type NullableRef<T> = RefObject<T | null>;

export interface Point {
  x: number;
  y: number;
}
export interface Size {
  width: number;
  height: number;
}
export interface Position extends Size {
  top: number;
  left: number;
}
export type OriginX = "left" | "center" | "right";
export type OriginY = "top" | "center" | "bottom";
export interface BoundingRect extends Position {
  angle: number;
  originX?: OriginX;
  originY?: OriginY;
  scaleX?: number;
  scaleY?: number;
}
